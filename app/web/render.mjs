export const defaults=()=>({
 left:[.421,.367],right:[.599,.365],mouth:[.514,.483],neck:[.513,.579],
 lip:6,eye:10,height:4,blink:true,amount:60,sense:50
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
const clamp=n=>Math.max(0,Math.min(1,n))
const smooth=n=>clamp(n)**2*(3-2*clamp(n))
export function influence(row,neck,unit){
 return smooth((neck+unit*.63-row)/(unit*1.28))
}

// Sample a small area once per calibration. Avoid dragging lashes or bangs
// across the eyelid by keeping the original image fixed under the cover.
function cover(ctx,point,w,h,eye){
 const x=point[0]*1080,y=point[1]*1080
 const W=Math.ceil(w*1.52),H=Math.ceil(h*1.66)
 const data=ctx.getImageData(Math.round(x)-W,Math.round(y)-H,2*W+1,2*H+1)
 const rgb=(i,j)=>{
  const k=4*((Math.round(j)+H)*data.width+Math.round(i)+W)
  return Array.from(data.data.subarray(k,k+4))
 }
 const light=c=>.3*c[0]+.59*c[1]+.11*c[2]
 function sample(a,b){
  const values=[]
  for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++){
   const c=rgb((a+i*.058)*w,(b+j*.06)*h)
   if(c[3]>190)values.push(c)
  }
  values.sort((a,b)=>light(a)-light(b))
  return values[Math.floor(values.length*.55)]
 }
 const base=sample(0,1.3)||sample(0,-1.3)
 if(!base)return null
 const canvas=document.createElement('canvas')
 canvas.width=data.width;canvas.height=data.height
 const paint=canvas.getContext('2d')
 const filter=c=>c&&Math.abs(light(c)-light(base))<38?c:base
 const bottom=filter(sample(0,1.31)),top=filter(sample(0,-1.3))
 const left=filter(sample(-.6,1.25)),right=filter(sample(.6,1.25))
 for(let i=-W;i<=W;i++){
  const u=i/w
  let hair=eye
  for(let j=-H;j<=H;j++){
   const v=j/h,k=4*((j+H)*data.width+i+W)
   const pixel=data.data.subarray(k,k+4)
   if(light(pixel)>light(base)*.63||v>-.58&&Math.abs(u)<.76)hair=false
   const r=eye?Math.hypot(u,v+.09):Math.hypot(u,v)
   const opacity=eye?smooth((1.38-r)/.31):smooth((1.51-r)/.25)
   pixel[3]*=hair?smooth((v+.86)/.32)*opacity*(1-smooth((Math.abs(u)-.77)/.22)):opacity
   for(let ch=0;ch<3;ch++){
    const f=clamp(.5+.44*v)
    pixel[ch]=top[ch]*(1-f)+bottom[ch]*f+(right[ch]-left[ch])*u*.48
   }
  }
 }
 paint.putImageData(data,0,0)
 return {canvas,x,y,W,H,w,h}
}
export function painter(canvas){
 const W=1080
 canvas.width=canvas.height=W
 const out=canvas.getContext('2d')
 const layer=document.createElement('canvas');layer.width=layer.height=W
 const g=layer.getContext('2d')
 let source,geometry,eyes,mouth
 function lid(p,b){
  if(!p||b<.025)return
  const {x,y,W,H,w,h}=p
  g.save();g.translate(x,y)
  g.globalAlpha=smooth(b*1.7)
  g.drawImage(p.canvas,-W,-H)
  g.globalAlpha=1
  const shift=h*(b*1.33-1.12)
  if(b<.97){
   g.save();g.beginPath();g.moveTo(-w,.08*h)
   g.quadraticCurveTo(0,shift*1.85,w,.08*h)
   g.quadraticCurveTo(0,h*1.86,-w,.08*h);g.clip()
   g.drawImage(source,-x,-y)
   g.restore()
  }
  g.globalAlpha=smooth(b*2)
  g.beginPath();g.moveTo(-w,.02*h)
  g.quadraticCurveTo(0,shift*1.85,w,.02*h)
  g.quadraticCurveTo(0,shift*1.85+.39*h,-w,.02*h)
  g.fillStyle='#33222c';g.fill()
  g.restore()
 }
 return (img,c,p)=>{
  g.clearRect(0,0,W,W);g.drawImage(img,0,0,W,W)
  const key=[c.left,c.right,c.mouth,c.eye,c.height,c.lip].join(',')
  if(img!==source||geometry!==key){
   source=img;geometry=key
   eyes=[c.left,c.right].map(pos=>cover(g,pos,c.eye*5.4,c.height*5.4,true))
   mouth=c.lip?cover(g,c.mouth,c.lip*5.4,c.lip*2.05,false):null
  }
  for(const eye of eyes)lid(eye,p.b)
  const x=c.mouth[0]*W,y=c.mouth[1]*W,w=c.lip*5.4
  if(p.m>.035&&w>0){
   const h=w*.57*p.m
   g.save();g.translate(x,y)
   if(mouth){
    g.globalAlpha=smooth((p.m-.035)/.10)
    g.drawImage(mouth.canvas,-mouth.W,-mouth.H);g.globalAlpha=1
   }
   g.rotate(Math.max(-.32,Math.min(.32,Math.atan2(c.right[1]-c.left[1],Math.abs(c.right[0]-c.left[0])+.001))))
   g.beginPath();g.moveTo(-w,-.05*w)
   g.bezierCurveTo(-.6*w,.10*w-h*.56,.6*w,.10*w-h*.56,w,-.05*w)
   g.bezierCurveTo(.63*w,.10*w+1.26*h,-.63*w,.10*w+1.26*h,-w,-.05*w)
   g.fillStyle='#562837';g.fill();g.clip()
   g.fillStyle='#dd8591';g.beginPath();g.ellipse(0,h+.06*w,w*.68,h*.52,0,0,7);g.fill()
   if(p.m>.31){g.fillStyle='#fff0ee';g.fillRect(-w,-h,w*2,h*.89)}
   g.restore()
  }
  out.clearRect(0,0,W,W)
  const nx=c.neck[0]*W,ny=c.neck[1]*W
  const unit=Math.max(24,Math.abs(ny-y))
  if(!p.x&&!p.y){out.drawImage(layer,0,0);return}
  // Rigid head, short transition at the collar, untouched body and feet.
  const top=Math.max(0,Math.floor(ny-unit*.65))
  const end=Math.min(W,Math.ceil(ny+unit*.63))
  out.drawImage(layer,0,end,W,W-end,0,end,W,W-end)
  function band(row,height,k){
   out.save();out.beginPath();out.rect(0,row,W,height);out.clip()
   out.translate(nx+p.x*unit*.094*k,ny+p.y*unit*.078*k)
   out.rotate(.045*p.x*k);out.drawImage(layer,-nx,-ny);out.restore()
  }
  if(top)band(0,top,1)
  for(let i=top;i<end;i+=2)band(i,Math.min(2,end-i),influence(i,ny,unit))
 }
}
