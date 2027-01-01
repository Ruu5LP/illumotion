import {painter} from './render.mjs'
const draw=painter(document.querySelector('canvas'))
const stream=new EventSource('/events'+location.search)
let serial=-1,image,state
stream.onopen=()=>{serial=-1}
stream.onmessage=async e=>{
 const data=JSON.parse(e.data)
 state=data.state
 if(!state)return
 if(serial!==data.serial){
  serial=data.serial;image=null
  const next=new Image()
  next.src='/image'+location.search+'&v='+serial
  try{await next.decode()}catch{serial=-1;return}
  if(serial!==data.serial)return
  image=next
 }
 if(image)draw(image,state.config,state.pose)
}
stream.onerror=()=>document.querySelector('canvas').width=1080
