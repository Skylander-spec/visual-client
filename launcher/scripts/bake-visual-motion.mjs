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
const parts=[Buffer.from('VFX1'),Buffer.from([25])]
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
// 18–25 extend VFX1 without reassigning the original motion IDs. All points
// are in the camera-facing 3D reference frame, including the ribbon depth.
const violet=0x9b6aff, cyan=0x35e8ff, amber=0xff7029, magenta=0xff49bb
function strip(start,end,r1,r2,c,k) {
  const x=end[0]-start[0],y=end[1]-start[1],d=Math.hypot(x,y)||1
  const side=(p,r)=>[p[0]-r*y/d,p[1]+r*x/d,p[2]]
  quad(side(start,r1),side(start,-r1),side(end,-r2),side(end,r2),c,k)
}
function ribbon(n,point,half,color,alpha) {
  // Adjacent segments share edge vertices to avoid triangular cracks on turns.
  let pair
  for(let i=0;i<=n;i++){
    const u=i/n,p=point(u),a=point(u-.002),b=point(u+.002),dx=b[0]-a[0],dy=b[1]-a[1]
    const w=half(u)/(Math.hypot(dx,dy)||1)
    const next=[[p[0]-dy*w,p[1]+dx*w,p[2]],[p[0]+dy*w,p[1]-dx*w,p[2]]]
    if(pair)quad(pair[0],pair[1],next[1],next[0],color(u),alpha(u))
    pair=next
  }
}
function wake(n,t,at,color,r=1) {
  for(let i=0;i<n;i++){
    const a=tau*(i+rnd(i))/n,d=r*(.22+.78*rnd(i+10))*ease(t),p=spin(at,a,d,0,.32*rnd(i+1))
    kite(p,a+tau/4,.023*(1-t),.13*(.24+rnd(i+2))*(1-t),i%4?color:white,(1-t*t))
  }
}
// 18. Two delayed crescent cuts, each with a soft outer blade and a white core.
clip(15,t=>{
  for(const s of [-1,1]){
    const v=clamp(1.2*t-(s===1?.2:0)),amp=Math.sin(Math.PI*v)**.52
    const arc=u=>spin([0,0,.18],s*.71,(u*2.15-1.07)*(.48+v)+s*(ease(v)-.68)*.59,s*(.23-.9*(u-.5)**2),.34*Math.sin(Math.PI*u))
    for(const [w,c,k] of [[.125,s===1?cyan:violet,.3],[.058,s===1?0:ice,.88],[.02,white,1]])
      ribbon(13,arc,u=>w*amp*Math.sin(Math.PI*u),()=>c,()=>k*amp)
  }
  wake(18,t,[0,0,.4],ice,1.3)
  star([0,0,.48],t, .3*(1-t)**3,white,1-t)
})
// 19. A glass iris opens in perspective, scattering crystal facets.
clip(17,t=>{
  const r=.14+.9*ease(t),a=t*1.7,f=1-t*t
  for(let i=0;i<14;i++){
    const phi=a+tau*i/14,v=r*(.68+.34*rnd(i))
    const p=[Math.cos(phi)*v,Math.sin(phi)*v-.27*t*t,.4+.39*Math.cos(phi*3)]
    shard(p,phi+1.55+t*(i%2?.8:-1.6),(.27-.18*t)*(.52+.74*rnd(2*i+6)),[0,cyan,magenta,ice][i%4],f)
    if(i%2===0)star([p[0]*1.17,p[1]*1.17,p[2]+.06],phi,.085*(1-t),white,f)
  }
  ring([0,0,.16],r*.72,.02*f,0,f,3*t,6,false)
  ring([0,0,.17],r*.65,.05*f,ice,.35*f,-2*t,4,false)
})
// 20. Rising ember plume, two twisting streams moving in and out of the plane.
clip(18,t=>{
  for(let s=0;s<2;s++){
    const path=u=>{const a=u*3.4+5*t+s*Math.PI,r=(.62-.31*u)*ease(t)
      return [cos(a)*r,-.43+(1.15+t*.3)*u+.27*t*t,.32+sin(a)*r*.58]}
    for(const [r,c] of [[.104,amber],[.052,sun],[.016,white]])
      ribbon(13,path,u=>r*Math.sin(Math.PI*u)*(1-t*.54),()=>c,u=>clamp(1.15-t)*clamp(1.3-u))
  }
  for(let j=0;j<12;j++)shard([(.6+rnd(j))*.54*sin(j*4+t),-.31+t*(.8+.91*rnd(j+1)),.27*rnd(j+2)],-.18+t*.5,.094*(1-t),j%2?coral:sun,1-t)
})
// 21. Eclipse. A dark center seals, then a broken corona ripples out.
clip(36,t=>{
  const f=clamp((1-t)*2.1),r=(.12+.62*ease(clamp(t*2.1)))*Math.sqrt(f)
  for(let i=0;i<28;i++){
    const a=tau*i/28,b=a+tau/28
    quad([0,0,0],[r*cos(a),r*sin(a),0],[r*cos(b),r*sin(b),0],[0,0,0],0x10082d,.92*f)
  }
  ring([0,0,.02],r*.95,.17*f,violet,.43*f,0,1,false)
  ring([0,0,.03],r,.036*f,white,f,0,1,false)
  ring([0,0,.05],.2+1.5*ease(t),.037*f,0,.85*f,-t*1.7,6,false)
  for(let j=0;j<10;j++){
    const a=j*tau/10+1.15*t,dr=r+(.19+.25*rnd(j))*(.36+.7*Math.sin(Math.PI*t))
    kite([dr*cos(a),dr*sin(a),.28+.22*cos(a*3)],a+tau/4,.043*f,(dr-r)*.88,j%2?0:ice,f)
    star([r*cos(a),r*sin(a),.26],a,.099*(.2+.65*rnd(j))*f,j%2?white:ice,f)
  }
  star([r*cos(t*5),r*sin(t*5),.44],t,.28*f,sun,f)
})
// 22. Phoenix. Three tiers of individual feathers follow an articulated wing beat.
clip(38,t=>{
  const u=ease(clamp(t*3)),v=clamp((t-.52)/.48),f=1-v*v,flap=.55*Math.sin(t*7.5-.5)
  for(const s of [-1,1]){
    for(let i=0;i<15;i++){
      const layer=Math.floor(i/5),k=(i%5)/4,reach=u*(1.55-.33*layer-.44*k)
      const shoulder=[s*(.12+u*(.21+.07*layer)),.12+.24*u+.27*v-.08*layer,.23+.06*layer]
      const tip=[s*(.05+reach+v*.49),(.13+1.18*u+flap-.99*k-.35*layer)*(.55+.45*u)+.56*v,.06+.57*k+.17*layer]
      const axis=tip.map((x,j)=>x-shoulder[j])
      const at=(d,h)=>[shoulder[0]+d*axis[0]-s*h*axis[1],shoulder[1]+d*axis[1]+h*s*axis[0],shoulder[2]+d*axis[2]]
      const w=(.08+.042*layer)*f
      quad(shoulder,at(.43,w),tip,at(.66,0),[coral,amber,sun][layer],f)
      quad(shoulder,at(.66,0),tip,at(.5,-w*.75),[amber,sun,white][layer],f)
      quad(at(.1,0),at(.48,w*.22),tip,at(.64,-w*.15),white,.76*f)
    }
    for(let i=0;i<6;i++)kite([s*(.06+i*.058)*u,-.28+i*.1+.5*v,.4],-s*.46,.058*f,(.67-i*.076)*f,i%2?amber:sun,f)
  }
  kite([0,.17+.5*v,.44],0,.2*f,.61*f,sun,f)
  star([0,.16+.5*v,.48],0,.22*f,white,f)
  wake(20,t,[0,.15,.23],sun,1.93)
})
// 23. Starfall sword, ground impact and a split ring of icy debris.
clip(34,t=>{
  const fall=clamp(t/.31),impact=clamp((t-.31)/.69),f=clamp((1-t)*3)
  const h=1.6*(1-fall*fall)-.77,tip=[0,h,.28]
  const at=(x,y)=>[x,h+y,.28]
  for(const s of [-1,1]){
    quad(tip,at(.19*s,.33),at(.115*s,1.48),at(0,1.56),s<0?cyan:0,f)
    strip(at(.152*s,.31),at(.118*s,1.48),.016,.031,white,f)
    strip(at(0,1.35),at(.49*s,1.58),.095,.019,sun,f)
    strip(at(.31*s,.14),at(.51*s,1.24),.03,.01,ice,(1-impact)*.65)
  }
  strip(tip,at(0,1.86),.018,.06,white,f)
  star(at(0,1.43),0,.18*f,0,f)
  const r=.14+1.48*ease(impact)
  ring([0,-.8,0],r,.12*f,0,impact>0?f:0)
  ring([0,-.79,0],r*.84,.055*f,ice,impact>0?f:0,t,3)
  for(let i=0;i<20;i++){
    const a=tau*i/20,up=Math.sin(impact*Math.PI),k=r*(.57+.56*rnd(i))
    const p=[cos(a)*k,-.8+up*(.44+1.47*rnd(i+31)),sin(a)*k*.65]
    shard(p,-cos(a)*.44-t*.25,up*.21,i%2?ice:0,up)
    star([p[0]*.91,p[1]+.33*up,p[2]],a,.069*up,white,up)
  }
})
// 24–25. Trails are intentionally much cheaper than the one-shot effects.
clip(16,t=>{
  for(let s of [-1,1]) {
    const a=t*3.5+s*1.57,p=[.18*sin(a),.04+t*.61,.18*cos(a)]
    kite(p,.54*s,.052*(1-t),.21*(1-t),s===1?0:ice,.94*(1-t*t))
    star(p,a,.045*(1-t),white,1-t)
  }
})
clip(14,t=>{
  for(let i=0;i<6;i++){
    const r=.12+.22*t,p=[r*cos(i),t*(.26+.54*rnd(i)),r*sin(i)]
    kite(p,sin(t*4+i)*.51,.045*(1-t),(.07+.07*rnd(i+1))*(1-t),i%3?[sun,amber][i%2]:coral,1-t*t)
  }
})
const data=Buffer.concat(parts)
if(process.argv.includes('--check'))assert(data.equals(readFileSync(path)),'Rebuild the shared motion library')
else writeFileSync(path,data)
console.log('25 original motion clips, '+data.length+' bytes')
