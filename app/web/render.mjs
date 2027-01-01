export const defaults=()=>({
 left:[.39,.45],right:[.61,.45],mouth:[.5,.52],neck:[.5,.654],
 lip:9,eye:10,height:12,blink:true,amount:60,sense:50
})
export function gesture(){
 let last=-Infinity,beat=-Infinity,phrase=-Infinity,dir=0,next=2450
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
 return (t,m,c)=>{
  if(m>.13){
   if(t-last>415&&t-phrase>1050){phrase=beat=t;dir=(Math.random()<.5?-1:1)*(.52+Math.random()*.48)}
   if(m>.62&&t-beat>1200)beat=t
   last=t
  }
  const h=c.amount/100,hold=smooth((t-phrase)/540)*(1-smooth((t-last-215)/795))
  const nod=smooth((t-beat)/202)*(1-smooth((t-beat-202)/430))
  const b=c.blink?Math.max(0,1-Math.abs(t-next)/117):0
  if(t>next+130)next=t+2300+3400*Math.random()
  return {x:dir*h*hold,y:h*nod,b,m}
 }
}
export function volume(rms,sense){
 const gate=.009*10**((50-sense)/46)
 return Math.min(1,Math.sqrt(Math.max(0,rms-gate)/(gate*6)))
}
export function painter(canvas){
 const W=1080
 canvas.width=canvas.height=W
 const out=canvas.getContext('2d')
 const layer=document.createElement('canvas');layer.width=layer.height=W
 const g=layer.getContext('2d')
 function pinch(img,point,w,h,closed){
  if(closed<.03)return
  const x=point[0]*W,y=point[1]*W
  g.save();g.translate(x,y)
  g.beginPath();g.ellipse(0,0,w,h,0,0,Math.PI*2);g.clip()
  const slit=h*(1-.95*closed)
  g.clearRect(-w,-h,2*w,2*h)
  for(const side of [-1,1]){
   g.save();g.scale(1,side)
   g.drawImage(img,x-w,y+side*h-1,2*w,2,-w,slit-1,2*w,h-slit+2)
   g.restore()
  }
  g.drawImage(img,x-w,y-h,2*w,2*h,-w,-slit,2*w,2*slit)
  g.restore()
 }
 return (img,c,p)=>{
  g.clearRect(0,0,W,W);g.drawImage(img,0,0,W,W)
  for(const key of ['left','right'])pinch(img,c[key],c.eye*5.4,c.height*5.4,p.b)
  const x=c.mouth[0]*W,y=c.mouth[1]*W,w=c.lip*5.4
  if(p.m>.035&&w>0){
   const h=w*.64*p.m
   g.save();g.translate(x,y);g.beginPath();g.moveTo(-w,0)
   g.bezierCurveTo(-.6*w,-h*.5,.6*w,-h*.5,w,0)
   g.bezierCurveTo(.63*w,1.39*h,-.63*w,1.39*h,-w,0)
   g.fillStyle='#562837';g.fill();g.clip()
   g.fillStyle='#e38897';g.beginPath();g.ellipse(0,h,w*.68,h*.52,0,0,7);g.fill()
   if(p.m>.31){g.fillStyle='#fff0ee';g.fillRect(-w,-h,w*2,h*.89)}
   g.restore()
  }
  out.clearRect(0,0,W,W)
  const nx=c.neck[0]*W,ny=c.neck[1]*W
  out.save();out.translate(nx,ny);out.rotate(.055*p.x);out.translate(-nx,-ny)
  // A continuous displacement across the neck keeps a single drawing connected.
  const unit=Math.max(60,Math.abs(ny-y))
  if(!p.x&&!p.y){out.drawImage(layer,0,0);out.restore();return}
  for(let i=0;i<W;i+=3){
   const f=Math.max(0,Math.min(1,(ny-i+unit*.58)/(unit*1.32)))
   const k=f*f*(3-2*f)
   const dx=p.x*unit*.085*k
   const dy=p.y*unit*.078*k
   out.drawImage(layer,0,i,W,3,dx,i+dy,W,3.48)
  }
  out.restore()
 }
}
