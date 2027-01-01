import {painter,defaults,volume,gesture} from './render.mjs'
const $=id=>document.getElementById(id)
const draw=painter($('preview')),bridge=window.studio
const info=await bridge.info()
const still={x:0,y:0,m:0,b:0}
let config=defaults(),art,bytes,editing=false,mode='idle',stream,ctx,meter,buffer,voice=0,last=0,motion=gesture(),start=0,loading=false
const tell=text=>{$('message').textContent=text}
const db=await new Promise(resolve=>{
 const r=indexedDB.open('lite',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('avatar')
 r.onsuccess=()=>resolve(r.result)
 r.onerror=()=>resolve(null)
})
async function read(){
 if(!db)return
 return new Promise(resolve=>{
  const r=db.transaction('avatar').objectStore('avatar').get('current')
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null)
 })
}
let original=null
function save(){
 if(!db)return tell('この環境では設定を保存できません。')
 const tx=db.transaction('avatar','readwrite')
 tx.onabort=()=>tell('保存できませんでした。空き容量をご確認ください。')
 tx.objectStore('avatar').put({original,config,sampleVersion:2},'current')
}
const ranges=['eye','height','lip','amount','sense']
function sync(){
 for(const key of ranges){
  const el=$(key);el.value=config[key];el.nextElementSibling.textContent=el.value+'%'
 }
 $('blink').checked=config.blink
}
for(const key of ranges){
 $(key).oninput=e=>{config[key]=+e.target.value;sync();place()}
 $(key).onchange=save
}
$('blink').onchange=e=>{config.blink=e.target.checked;save()}
function place(){
 for(const el of $('handles').children){
  const [x,y]=config[el.dataset.point]
  const key=el.dataset.point
  if(key!=='neck'){
   el.style.setProperty('--w', (key==='mouth'?config.lip:config.eye)+'cqw')
   el.style.setProperty('--h', (key==='mouth'?config.lip*.48:config.height)+'cqh')
  }
  el.style.left=x*100+'%';el.style.top=y*100+'%'
 }
}
function edit(value){
 editing=value
 $('adjust').classList.toggle('active',value)
 $('adjust').textContent=value?'位置を確定':'目・口・首の位置を合わせる'
 $('options').hidden=!value
 $('hint').textContent=value?'丸をドラッグ　矢印キーで微調整':'画像をドロップして読み込み'
 $('handles').replaceChildren()
 if(!value)return
 for(const [key,label] of Object.entries({left:'左の目',right:'右の目',mouth:'口',neck:'首'})){
  const pin=document.createElement('button')
  pin.dataset.point=key;pin.className='pin';pin.setAttribute('aria-label',label)
  function move(x,y){
   config[key]=[x,y].map(n=>Math.max(.01,Math.min(.99,n)))
   place()
  }
  pin.onpointerdown=e=>pin.setPointerCapture(e.pointerId)
  pin.onpointermove=e=>{
   if(!pin.hasPointerCapture(e.pointerId))return
   const b=$('square').getBoundingClientRect()
   move((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
  }
  pin.onlostpointercapture=save
  pin.onkeydown=e=>{
   const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
   if(!dir)return
   e.preventDefault();move(...config[key].map((n,i)=>n+dir[i]/1000));save()
  }
  $('handles').append(pin)
 }
 place()
}
$('adjust').onclick=()=>{edit(!editing);save()}
async function load(file,stored){
 if(loading)return
 loading=true
 let url
 try{
  if(file&&(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>20*1024*1024))throw Error()
  const img=new Image()
  img.src=file?(url=URL.createObjectURL(file)):'/sample.png'
  await img.decode()
  if(img.naturalWidth*img.naturalHeight>48000000)throw Error()
  const c=document.createElement('canvas');c.width=c.height=1080
  const scale=1080/Math.max(img.naturalWidth,img.naturalHeight)
  const w=img.naturalWidth*scale,h=img.naturalHeight*scale
  c.getContext('2d').drawImage(img,(1080-w)/2,(1080-h)/2,w,h)
  const png=await new Promise(resolve=>c.toBlob(resolve))
  const pixels=new Uint8Array(await png.arrayBuffer())
  original=file;config=stored||defaults()
  if(file&&!stored){config.blink=false;config.lip=6}
  art=c;bytes=pixels
  $('title').textContent=file?.name||'サンプル　/　ミント'
  tell('');sync();edit(!!file&&!stored)
  if(!stored)save()
 }catch{
  tell('画像を開けません。20 MB・4800万画素以内のPNG、JPEG、WebPを選んでください。')
 }finally{if(url)URL.revokeObjectURL(url);loading=false}
}
$('load').onclick=()=>$('file').click()
$('file').onchange=e=>{if(e.target.files.length)load(e.target.files[0]);e.target.value=''}
$('reset').onclick=()=>load(null)
window.ondragover=e=>e.preventDefault()
window.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files.length)load(e.dataTransfer.files[0])}
function stop(){
 mode='idle';stream?.getTracks().forEach(t=>t.stop());stream=null
 ctx?.close();ctx=null;voice=0;motion=gesture()
 $('mic').textContent='マイクを開始';$('demo').textContent='▷ 動作テスト';$('status').textContent='待機中'
}
$('demo').onclick=()=>{
 const run=mode!=='demo';stop();edit(false)
 if(run){mode='demo';start=performance.now();$('demo').textContent='■ テスト停止';$('status').textContent='テスト中'}
}
$('mic').onclick=async()=>{
 const run=mode!=='mic';stop();edit(false);tell('')
 if(!run)return
 $('mic').disabled=$('demo').disabled=true
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:{noiseSuppression:true,echoCancellation:true},video:false})
  ctx=new AudioContext();await ctx.resume()
  meter=ctx.createAnalyser();meter.fftSize=1024
  ctx.createMediaStreamSource(stream).connect(meter)
  buffer=new Float32Array(meter.fftSize)
  stream.getAudioTracks()[0].onended=()=>{stop();tell('マイクの接続が切れました。')}
  mode='mic';start=performance.now();$('status').textContent='マイク使用中';$('mic').textContent='マイクを停止'
 }catch{stop();tell('マイクを開始できません。PCのマイク設定とアクセス許可をご確認ください。')}
 finally{$('mic').disabled=$('demo').disabled=false}
}
window.addEventListener('pagehide',stop)
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(info.url);tell('コピーしました。OBSの「ブラウザ」に貼り付けてください。')}
 catch{tell('コピーできません。もう一度お試しください。')}
}
$('release').onclick=()=>bridge.release()
bridge.clients(n=>{$('conn').textContent=n?'出力先に接続中':'接続待ち'})
function tick(t){
 requestAnimationFrame(tick)
 const dt=t-last
 if(dt<30||!art)return
 last=t
 const time=t-start
 let target=0
 if(mode==='mic'){
  meter.getFloatTimeDomainData(buffer)
  let energy=0;for(const v of buffer)energy+=v*v
  target=volume(Math.sqrt(energy/buffer.length),config.sense)
 }else if(mode==='demo'&&time%3600<2200)target=.19+.68*Math.sin(time/118)**2
 voice+=(target-voice)*(1-Math.exp(-dt/(target>voice?33:74)))
 $('level').value=voice
 const pose=editing||mode==='idle'?still:motion(time,voice,config)
 draw(art,config,pose);bridge.frame({config,pose},bytes);bytes=null
}
const stored=await read()
if(stored&&!stored.original&&stored.sampleVersion!==2){
 const {amount,sense,blink}=stored.config
 stored.config={...defaults(),amount,sense,blink}
}
await load(stored?.original||null,stored?.config)
if(!art)await load(null)
requestAnimationFrame(tick)

if(bridge.update){
 const button=$('upgrade'),status=$('updateState')
 const labels={check:'更新を確認',download:'ダウンロード',restart:'再起動して更新'}
 let task='status'
 bridge.progress(n=>{status.textContent=n===100?'検証・展開中…':n+'%'})
 async function runUpdate(){
  button.disabled=true
  status.textContent=task==='check'?'確認中…':task==='download'?'取得中…':''
  try{
   const result=await bridge.update(task)
   task=result.action||'check'
   status.textContent=result.text||'v'+info.version
  }catch{task='check';status.textContent='更新できませんでした'}
  button.textContent=labels[task]
  button.disabled=false
 }
 button.onclick=runUpdate
 runUpdate()
}
