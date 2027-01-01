import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import updates from '../app/updates.cjs'
const release=v=>({tag_name:'v'+v,assets:['Mac-arm64','Windows-x64'].map(os=>{
 const name='Ruu-Studio-Lite-'+os+'.zip'
 return {name,browser_download_url:'https://github.com/Ruu5LP/example/releases/download/v'+v+'/'+name,digest:'sha256:'+'a'.repeat(64),size:3}
})})
test('stable and beta order, drafts, platform',()=>{
 const list=[release('0.1.0-beta.2'),release('0.1.0-beta.10'),{...release('3.0.0'),draft:true}]
 for(const os of ['win32-x64','darwin-arm64']){
  const item=updates.select(list,'0.1.0-beta.9',os)
  assert.equal(item.v,'0.1.0-beta.10')
  assert(item.url.endsWith(os==='win32-x64'?'Windows-x64.zip':'Mac-arm64.zip'))
  assert.equal(updates.select(list,'0.1.0',os),null)
 }
 assert(updates.compare('0.1.0','0.1.0-beta.10')>0)
})
test('reject missing digest and unexpected host',()=>{
 const r=release('0.1.0')
 r.assets[0].digest=''
 r.assets[1].browser_download_url='https://example.org/file'
 for(const os of ['win32-x64','darwin-arm64'])assert.throws(()=>updates.select([r],'0.0.1',os))
})
test('corrupt download cannot become active',async()=>{
 const root=await fs.mkdtemp(join(tmpdir(),'studio-test-'))
 try{
  const item=updates.select([release('1.0.0')],'0.1.0','darwin-arm64')
  await assert.rejects(updates.install(item,root,()=>{},async()=>new Response('bad')),/digest/)
  assert.deepEqual(await fs.readdir(join(root,'versions')),[])
  assert.deepEqual(await fs.readdir(root),['versions'])
 }finally{await fs.rm(root,{recursive:true,force:true})}
})
