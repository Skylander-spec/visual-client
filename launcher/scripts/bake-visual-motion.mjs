// Original Visual Client geometry. All coordinates in blocks, X/Y in the facing plane,
// Z toward the camera. Ground and aura clips stay level. No particle, texture or entity ids.
import { writeFileSync,readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const tau=Math.PI*2, {sin,cos,pow}=Math
const white=0xfff9ec, coral=0xff5476, sun=0xffb039, ice=0x75edff, rose=0xffa4c8, lilac=0xb39aff
const clamp=v=>Math.min(1,Math.max(0,v))
const ease=t=>1-pow(1-t,3)
const rnd=n=>Math.abs(sin(n*73.9+41.123)*4512.541%1)
const path=fileURLToPath(new URL('../src/shared/art/visual-motion.bin',import.meta.url))
const parts=[Buffer.from('VFX1'),Buffer.from([17])]
let frame=[]
function quad(a,b,c,d,rgb,opacity=1){
  frame.push([a,b,c,d,(rgb|Math.round(255*clamp(opacity))<<24)>>>0])
}
function spin([x,y,z],r,dx,dy,dz=0){
  return [x+dx*cos(r)-dy*sin(r),y+dx*sin(r)+dy*cos(r),z+dz]
}
function kite(p,a,w,l,color,k){
  quad(spin(p,a,0,l),spin(p,a,-w,0),spin(p,a,0,-l),spin(p,a,w,0),color,k)
}
function star(p,a,r,c,k){
  kite(p,a,r*.32,r*1.6,c,k);kite(p,a+tau/4,r*.22,r,c,k)
  kite(p,a,r*.23,r*.59,white,k)
}
function shard(p,a,r,c,k){
  const u=spin(p,a,0,r), d=spin(p,a,0,-r*.92), l=spin(p,a,-.34*r,-r*.2), m=spin(p,a,.29*r,-r*.17)
  quad(u,l,d,p,c,k);quad(u,p,d,m,white,k*.92)
}
function petal(p,a,r,k){
  const d=spin(p,a,0,-r),m=spin(p,a,0,r*.58)
  quad(d,spin(p,a,-.64*r,r*.18),spin(p,a,-.31*r,r),m,rose,k)
  quad(d,m,spin(p,a,.45*r,r*.84),spin(p,a,.58*r,r*.14),0xffdae7,k)
}
function heart(p,r,k){
  for(const s of [-1,1]){
    const f=(x,y)=>spin(p,0,s*r*x,r*y)
    quad(f(0,-.96),f(0,.35),f(.94,.4),f(.95,-.03),coral,k)
    quad(f(0,.35),f(.31,.77),f(.7,.77),f(.94,.4),0xff7799,k)
  }
  kite(spin(p,0,-r*.51,r*.48),0,r*.15,r*.13,white,k)
}
function ring(p,rad,width,c,alpha,turn=0,arcs=1,horizontal=true){
  const n=arcs===1?32:24
  function at(i,r){
    const a=turn+tau*i/n
    return horizontal ? [p[0]+r*cos(a),p[1],p[2]+r*sin(a)] : [p[0]+r*cos(a),p[1]+r*sin(a),p[2]]
  }
  for(let i=0;i<n;i++){
    if(arcs>1 && i%(n/arcs)===0)continue
    quad(at(i,rad),at(i+1,rad),at(i+1,rad+width),at(i,rad+width),c,alpha)
  }
}
function clip(ticks,paint){
  let count=0
  for(let i=0;i<=ticks;i++){
    frame=[]
    paint(i/ticks)
    if(i===0){
      count=frame.length
      assert(count>0 && count<=180)
      parts.push(Buffer.from([ticks,count]))
    }
    assert.equal(frame.length,count)
    let bytes=Buffer.alloc(count*28), off=0
    for(const [a,b,c,d,tint] of frame){
      for(const xyz of [a,b,c,d])for(const v of xyz){
        assert(Number.isFinite(v) && Math.abs(v)<8)
        bytes.writeInt16BE(Math.round(v*4096),off)
        off+=2
      }
      bytes.writeUInt32BE(tint,off)
      off+=4
    }
    parts.push(bytes)
  }
}
// 1–3, impacts. Faceted split crystals, tapered streaks, floating hearts.
clip(11,t=>{
  for(let i=0;i<11;i++){
    const a=i*tau/11, r=.14+ease(t)*(.33+rnd(i)*.56)
    shard([cos(a)*r,sin(a)*r+(.9-t)*t*.55,rnd(i+3)*.52],a-tau*.25+t*1.8,(.08+rnd(i)*.11)*(1-t*.58),i%3?0:ice,1-t*t)
  }
})
clip(10,t=>{
  for(let i=0;i<17;i++){
    const a=tau*rnd(i),r=(.35+rnd(i+19)*.82)*ease(t)
    kite([r*cos(a),r*sin(a)-.62*t*t,rnd(i+22)*.42],a-tau*.25,.021*(1-t),.06+.18*(1-t),i%2?white:sun,1-t*t)
  }
})
clip(18,t=>{for(let i=0;i<4;i++)heart([(i-1.5)*.24+.12*sin(5*t+i),.08+i*.09+ease(t)*(.55+.6*rnd(i)),.12*rnd(i)],(.09+.063*rnd(i))*sin(.45+2.55*t),1-t*t)})
// 4–6, finishes. Shock front, two helices, a layered five-lobe flower shedding petals.
clip(21,t=>{
  const q=ease(t), alpha=1-t*t
  ring([0,.12,0],.09+q*1.28,.092*(1-t),0,alpha,0,1,false)
  ring([0,.12,.02],.08+q*1.03,.026,white,alpha,t,4,false)
  star([0,.12,.02],t*.72,.75*(1-t)**3,white,alpha)
  for(let i=0;i<18;i++){
    const a=tau*i/18+t*.23, r=q*(.6+rnd(i)*1.16)
    shard([r*cos(a),.12+r*sin(a)-.42*t*t,.52*sin(i)],a-tau/4,(.13+rnd(i+1)*.19)*(1-t*.75),i%3?0:sun,alpha)
  }
})
clip(30,t=>{
  for(let j=0;j<2;j++){
    const at=i=>{const f=clamp(t*1.37-i*.021),a=f*tau*1.41+j*Math.PI,r=.11+.86*(1-f)
      return [cos(a)*r,3*f-.87,sin(a)*r]}
    for(let i=0;i<23;i++){
      const a=at(i),b=at(i+1), w=.136*(1-i/24)*(1-t*.52)
      quad(a,b,[b[0],b[1]+w,b[2]],[a[0],a[1]+w,a[2]],j?lilac:0,(1-t**4)*(1-i/26))
    }
    star(at(0),j+t,.14,j?lilac:0,1-t**4)
  }
  ring([0,-.7,0],.3+ease(t)*.67,.04,0,(1-t)**2,2*t,4)
})
clip(35,t=>{
  for(let i=0;i<25;i++){
    const a=tau*i/5+Math.floor(i/5)*.16+1.12*t, b=ease(t)
    const r=(.43+.146*(i%4))*b+.82*t*rnd(i)
    const p=[r*cos(a),.38+r*sin(a)+t*(.68+1.5*rnd(i))-t*t*1.88,.63*sin(i)*b]
    petal(p,a-tau/4+t*rnd(i)*3,.18*(1-.66*t),1-t*t)
  }
  for(let i=0;i<6;i++)star([cos(i)*t*1.4,.33+sin(i)*t*1.4,.12],t*2,.09,white,1-t)
})
// 7–10, movement. One short instance per step, no frame-dependent spawns.
clip(14,t=>{for(let i=0;i<3;i++)star([.08*sin(4*t+i*2),.03+.36*t+.054*i,.11*i],t+i,.07*(1-t*.68),0,1-t*t)})
clip(12,t=>{
  for(let i=0;i<4;i++){
    let p=[.075*sin(t*7+i),.055+.42*t+.021*i,.06*cos(i*2)]
    kite(p,.32*sin(i+t*6),.059*(1-t*.6),.14*(1-t*.76),i%2?ice:0x398fff,1-t)
  }
})
clip(17,t=>petal([.14*sin(6*t),.09+.33*sin(t*3),.15*t],8*t,.088,1-t*t))
clip(9,t=>{for(let i=0;i<5;i++)kite([(.29*t)*cos(i*4.4),.065+.36*sin(t*3)*rnd(i),.18*t*sin(i)],i+2*t,.018,.062*(1-t),i%2?0:sun,1-t)})
// 11–13, loopable body auras.
clip(60,t=>{for(let j=0;j<2;j++)for(let i=0;i<9;i++){
  const a=t*tau+j*Math.PI-i*.12
  star([.74*cos(a),1.01+.41*sin(2*a+j),.74*sin(a)],a,.071*(1-i/10),j?white:0,1-i/10)
}})
clip(60,t=>{for(let i=0;i<4;i++){
  const a=t*tau+i*tau/4
  heart([.76*cos(a),1.18+.36*sin(a*2+i),.76*sin(a)],.102,1)
}})
clip(60,t=>{for(let i=0;i<12;i++){
  const a=t*tau+i*2.7
  star([.81*cos(a),1+.8*cos(a*2.0+i),.81*sin(a)],a,.056,sun,.59+.41*sin(3*a))
}})
// 14–17, ground decals. Two nested orbital paths and a lifted corona at takeoff.
clip(11,t=>ring([0,0,0],.09+.33*ease(t),.037*(1-t*.7),0,1-t))
clip(13,t=>{for(let i=0;i<6;i++)kite([.14*cos(i),.12+.31*t*rnd(i),.14*sin(i)],sin(i+t*7)*.23,.06*(1-t),.13*(1-t),i%2?sun:coral,1-t)})
clip(15,t=>{for(let i=0;i<6;i++)star([.26*cos(i+t),t*.26,.26*sin(i+t)],i+t*3,.062*(1-t),lilac,1-t*t)})
clip(19,t=>{
  const r=.24+1.24*ease(t)
  ring([0,0,0],r,.077*(1-t),0,1-t*t)
  ring([0,.012,0],r*.78,.031,white,1-t,t*2,4)
  for(let i=0;i<12;i++){
    const a=i*tau/12+t*.3
    star([r*cos(a),.06+.34*t,r*sin(a)],t,.062*(1-t*.71),i%2?0:white,1-t*t)
  }
})
const data=Buffer.concat(parts)
if(process.argv.includes('--check'))assert(data.equals(readFileSync(path)),'Rebuild the shared motion library')
else writeFileSync(path,data)
console.log('17 original motion clips, '+data.length+' bytes')
