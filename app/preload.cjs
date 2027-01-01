const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('studio',{
 info:()=>ipcRenderer.invoke('info'),release:()=>ipcRenderer.invoke('release'),
 frame:(pose,image)=>ipcRenderer.send('frame',pose,image),
 clients:fn=>ipcRenderer.on('clients',(_,count)=>fn(count))
})
