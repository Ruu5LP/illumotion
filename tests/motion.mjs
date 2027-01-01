import test from 'node:test'
import assert from 'node:assert/strict'
import {gesture,volume,defaults} from '../app/web/render.mjs'
test('noise gate, sensitivity and saturation',()=>{
 assert.equal(volume(.001,50),0)
 assert(volume(.02,70)>volume(.02,30))
 assert.equal(volume(.7,50),1)
})
test('pose holds between words, settles at rest and respects switches',()=>{
 const f=gesture(),c=defaults()
 f(0,.4,c)
 assert(f(200,.4,c).y>0)
 assert.equal(f(700,.4,c).x,f(1000,.4,c).x)
 assert.equal(Math.abs(f(2400,0,c).x),0)
 assert(f(2450,0,c).b>0)
 const p=f(2450,.6,{...c,amount:0,blink:false})
 assert(!p.b&&!p.x&&!p.y&&p.m===.6)
})
