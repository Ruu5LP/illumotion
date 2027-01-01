const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {pipeline}=require('node:stream/promises')
const run=require('node:util').promisify(require('node:child_process').execFile)
const feed='https://api.github.com/repositories/1520746414/releases?per_page=20'
const targets={
 'darwin-arm64':['Mac-arm64','IlluMotion-darwin-arm64/IlluMotion.app/Contents/MacOS/IlluMotion'],
 'win32-x64':['Windows-x64','IlluMotion-win32-x64/IlluMotion.exe']
}
const platform=process.platform+'-'+process.arch
function parts(value){
 const match=/^(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-beta\.(\d{1,6}))?$/.exec(value)
 return match&&match.slice(1).map(n=>Number(n??Infinity))
}
function compare(a,b){
 const x=parts(a),y=parts(b)
 if(!x||!y)throw Error('version')
 for(let i=0;i<4;i++)if(x[i]!==y[i])return x[i]-y[i]
 return 0
}
function select(list,current,target=platform){
 if(!targets[target])throw Error('platform')
 const candidates=list.filter(r=>!r.draft&&r.tag_name?.startsWith('v')&&parts(r.tag_name.slice(1)))
 if(!candidates.length)throw Error('empty')
 const version=r=>r.tag_name.slice(1)
 const latest=candidates.sort((a,b)=>compare(version(b),version(a)))[0]
 const v=version(latest)
 if(compare(v,current)<=0)return null
 const name='IlluMotion-'+targets[target][0]+'.zip'
 const asset=latest.assets.find(a=>a.name===name)
 if(!/^sha256:[0-9a-f]{64}$/.test(asset?.digest)||!Number.isSafeInteger(asset.size)||asset.size<1)throw Error('asset')
 const url=new URL(asset.browser_download_url)
 if(url.origin!=='https://github.com'||url.username||url.password||
    !/^\/Ruu5LP\/[\w.-]+\/releases\/download\//.test(url.pathname)||
    !url.pathname.endsWith('/v'+v+'/'+name))throw Error('url')
 return {v,url:url.href,size:asset.size,digest:asset.digest}
}
async function check(current,request=fetch){
 const response=await request(feed,{signal:AbortSignal.timeout(20000),headers:{'User-Agent':'IlluMotion','Cache-Control':'no-cache'}})
 if(!response.ok)throw Error('feed')
 return select(await response.json(),current)
}
async function install(item,root,progress,request=fetch){
 const dest=path.join(root,'versions')
 await fs.promises.mkdir(dest,{recursive:true})
 const folder=await fs.promises.mkdtemp(path.join(dest,item.v+'_'))
 try{
  const zip=path.join(folder,'release.zip')
  const response=await request(item.url,{signal:AbortSignal.timeout(900000)})
  if(!response.ok||!response.body)throw Error('download')
  const hash=createHash('sha256')
  let size=0,last=-1
  async function* verify(source){
   for await(const chunk of source){
    size+=chunk.length
    if(size>item.size)throw Error('size')
    hash.update(chunk)
    const value=Math.floor(size*100/item.size)
    if(value!==last){progress(value);last=value}
    yield chunk
   }
  }
  await pipeline(response.body,verify,fs.createWriteStream(zip,{flags:'wx'}))
  if(size!==item.size||'sha256:'+hash.digest('hex')!==item.digest)throw Error('digest')
  if(platform==='darwin-arm64')await run('/usr/bin/ditto',['-x','-k',zip,folder])
  else await run(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
   ['-NoProfile','-NonInteractive','-Command','Expand-Archive -LiteralPath $env:LITE_ARCHIVE -DestinationPath $env:LITE_DIR -ErrorAction Stop'],
   {windowsHide:true,env:{...process.env,LITE_ARCHIVE:zip,LITE_DIR:folder}})
  await fs.promises.access(path.join(folder,targets[platform][1]),fs.constants.X_OK)
  await fs.promises.unlink(zip)
  await fs.promises.writeFile(path.join(root,'pending'),path.basename(folder))
 }catch(error){
  await fs.promises.rm(folder,{recursive:true,force:true})
  throw error
 }
}
function saved(app,key){
 try{
  const root=app.getPath('userData')
  const id=fs.readFileSync(path.join(root,key),'utf8')
  const [v,nonce,...extra]=id.split('_')
  if(extra.length||!/^[a-zA-Z0-9]{6}$/.test(nonce)||compare(v,app.getVersion())<=0)return
  const exe=path.join(root,'versions',id,targets[platform][1])
  fs.accessSync(exe,fs.constants.X_OK)
  return {v,exe,id}
 }catch{return}
}
function redirect(app){
 if(!app.isPackaged||process.argv.includes('--original'))return false
 const next=saved(app,'active')||saved(app,'active-illumotion')
 if(!next)return false
 app.relaunch({execPath:next.exe,args:[]})
 return true
}
function setup(win,valid){
 const {app,ipcMain,dialog}=require('electron')
 let busy=false,item
 const root=app.getPath('userData')
 const ready=next=>({action:'restart',text:'v'+next.v+' 準備完了'})
 ipcMain.handle('update',async(e,action)=>{
  if(!valid(e)||busy)throw Error('not available')
  busy=true
  try{
   const next=saved(app,'pending')
   if(next){
    if(action==='restart'){
     const result=await dialog.showMessageBox(win,{message:'v'+next.v+' に更新しますか？',detail:'マイクとOBS出力が一時停止します。配信終了後に再起動してください。',buttons:['後で','再起動して更新'],defaultId:0,cancelId:0})
     if(result.response===1){
      // Do not overwrite the beta.3 pointer to the compatibility launcher.
      const key='active-illumotion'
      await fs.promises.writeFile(path.join(root,key),next.id)
      app.relaunch({execPath:next.exe,args:[]});app.quit()
     }
    }
    return ready(next)
   }
   if(action==='status')return {}
   if(action==='check'){
    item=null
    item=await check(app.getVersion())
    return item?{action:'download',text:'v'+item.v+' あり'}:{text:'最新版です'}
   }
   if(action==='download'&&item){
    await install(item,root,n=>{if(!win.isDestroyed())win.webContents.send('progress',n)})
    return ready(saved(app,'pending'))
   }
   return {}
  }catch(error){
   const text=error.message==='digest'||error.message==='size'?'ファイル検証に失敗しました':action==='check'?'更新を確認できません':'更新に失敗しました'
   return {text}
  }finally{busy=false}
 })
}
module.exports={compare,select,check,install,saved,redirect,setup}
