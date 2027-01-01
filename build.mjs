import {packager} from '@electron/packager'
import {execFileSync} from 'node:child_process'
import {copyFileSync} from 'node:fs'
for(const [platform,arch] of [['darwin','arm64'],['win32','x64']]){
 const [dir]=await packager({dir:'app',out:'dist',name:'Ruu Studio Lite',platform,arch,
  overwrite:true,prune:false,asar:true,electronVersion:'45.8.2',
  appBundleId:'studio.ruu.lite',extendInfo:{NSMicrophoneUsageDescription:'話し声の音量で立ち絵の口と体を動かします。'}})
 copyFileSync('README.md',dir+'/README.txt')
 if(platform==='darwin'&&process.platform==='darwin')execFileSync('codesign',['--force','--deep','--sign','-',dir+'/Ruu Studio Lite.app'])
}
