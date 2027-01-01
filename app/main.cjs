const {app,BrowserWindow,ipcMain,session,dialog,shell}=require('electron')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
// Keep the original storage partition so existing images and OBS URLs survive the rename.
app.setName('IlluMotion')
if(!app.commandLine.hasSwitch('user-data-dir')){
 const profile=path.join(app.getPath('appData'),'Ruu Studio Lite')
 fs.mkdirSync(profile,{recursive:true})
 app.setPath('userData',profile)
 app.setPath('sessionData',profile)
}
const port=18753,host='127.0.0.1:'+port,origin='http://'+host
const files={'/':'index.html','/obs':'obs.html','/style.css':'style.css','/sample.png':'sample.png','/app.mjs':'app.mjs','/render.mjs':'render.mjs','/obs.mjs':'obs.mjs'}
const mime={html:'text/html; charset=utf-8',css:'text/css',mjs:'text/javascript',png:'image/png'}
const updates=require('./updates.cjs')
if(updates.redirect(app)||!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(()=>{
 const folder=app.getPath('userData'),keyFile=path.join(folder,'obs-key')
 if(!fs.existsSync(keyFile))fs.writeFileSync(keyFile,crypto.randomBytes(24).toString('hex'),{mode:0o600})
 const token=fs.readFileSync(keyFile,'utf8')
 const clients=new Set()
 let win,image=null,serial=0,state=null,seen=0
 const send=(res)=>res.write('data: '+JSON.stringify({serial,state})+'\n\n')
 const server=http.createServer((req,res)=>{
  const url=new URL(origin+req.url)
  const fail=()=>{res.writeHead(403);res.end()}
  if(req.method!=='GET'||req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin)return fail()
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  const f=Object.hasOwn(files,url.pathname)&&files[url.pathname]
  if(f){
   res.setHeader('Content-Type',mime[path.extname(f).slice(1)])
   return res.end(fs.readFileSync(path.join(__dirname,'web',f)))
  }
  if(url.searchParams.get('key')!==token)return fail()
  if(url.pathname==='/events'){
   res.writeHead(200,{'Content-Type':'text/event-stream'})
   clients.add(res);send(res);res.on('close',()=>clients.delete(res));return
  }
  if(url.pathname==='/image'&&image){res.setHeader('Content-Type','image/png');return res.end(image)}
  fail()
 })
 server.on('error',()=>{dialog.showErrorBox('IlluMotion','ポート18753を使用できません。起動中のアプリを確認してください。');app.quit()})
 server.listen(port,'127.0.0.1',()=>{
  win=new BrowserWindow({width:1130,height:824,minWidth:880,minHeight:650,backgroundColor:'#11151e',autoHideMenuBar:true,
   webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
  const valid=e=>e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame&&e.senderFrame.url===origin+'/'
  updates.setup(win,valid)
  ipcMain.handle('info',e=>valid(e)?{url:origin+'/obs?key='+token,version:app.getVersion()}:null)
  ipcMain.handle('release',e=>{if(valid(e))return shell.openExternal('https://github.com/Ruu5LP/illumotion/releases')})
  ipcMain.on('frame',(e,pose,bytes)=>{
   if(!valid(e))return
   if(bytes){image=Buffer.from(bytes);serial++}
   state=pose;for(const c of clients)send(c)
   if(Date.now()-seen>700){seen=Date.now();win.webContents.send('clients',clients.size)}
  })
  session.defaultSession.setPermissionRequestHandler((wc,type,cb,d)=>cb(wc===win.webContents&&wc.getURL()===origin+'/'&&(type==='clipboard-sanitized-write'||type==='media'&&d.mediaTypes?.join()==='audio')))
  session.defaultSession.setPermissionCheckHandler((wc,type,site)=>wc===win.webContents&&site===origin&&type==='media')
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.setMenu(null);win.loadURL(origin+'/')
 })
 app.on('second-instance',()=>{win?.restore();win?.focus()})
 app.on('window-all-closed',()=>app.quit())
})
