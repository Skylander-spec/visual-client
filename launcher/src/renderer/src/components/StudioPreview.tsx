import { useEffect, useRef, useState } from 'react'
import { BoxGeometry, type BufferGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { studioPages, type GameTools } from '../../../shared/game-tools'
import { useLang } from '../lib/i18n'
import { useT } from '../lib/i18n'
import summit from '../assets/visual-summit.png'
import crystal from '../../../shared/art/sounds/crystal.ogg'
import bell from '../../../shared/art/sounds/bell.ogg'
import chime from '../../../shared/art/sounds/chime.ogg'
import click from '../../../shared/art/sounds/click.ogg'

type Motion = Awaited<ReturnType<typeof import('../lib/studio-motion').makeMotion>>
const sounds = ['', crystal, bell, chime, click]

const tones = [0x50fdca,0xffba3f,0xb589ff,0xff6890,0x6cd6ff]
const tau = Math.PI*2
const rad = Math.PI/180
type Test = 'jump'|'swing'|'hit'|'kill'

export default function StudioPreview({s,page}:{s:GameTools;page:number}) {
  const t=useT()
  const lang=useLang(), locale=lang==='de'?0:lang==='ru'?2:1
  const edgeLight=useRef<HTMLDivElement>(null)
  const ref=useRef<HTMLCanvasElement>(null)
  const [unavailable,setUnavailable]=useState(false)
  const [hint,setHint]=useState('')
  const audio=useRef<HTMLAudioElement>()
  const marker=useRef<HTMLDivElement>(null)
  const trigger=useRef({kind:'jump' as Test,time:-5000})
  const current=useRef(s)
  current.current=s
  const turn=useRef({start:0,last:0,drag:false,angle:0})
  function play(kind:Test){
    trigger.current={kind,time:performance.now()}
    if(page===7)return
    const sound=kind==='hit'?s.studioHitSound:kind==='kill'?s.studioKillSound:0
    const visual=kind==='hit'?s.studioHit:kind==='kill'?s.studioKill:1
    setHint(!visual && !sound && !s.studioMarker ? t('tools.noEffect') : '')
    audio.current?.pause()
    if(!sound || !s.studioVolume) return
    const sample=new Audio(sounds[sound])
    audio.current=sample
    sample.volume=s.studioVolume/100
    void sample.play().catch(()=>{
      if(audio.current===sample && sample.error)setHint(t('tools.sample'))
    })
  }
  useEffect(()=>()=>{audio.current?.pause(); audio.current=undefined},[])
  useEffect(()=>{
    const canvas=ref.current
    if(!canvas)return
    let renderer:WebGLRenderer
    try {renderer=new WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})}
    catch {setUnavailable(true);return}
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const scene=new Scene()
    const cam=new OrthographicCamera(-3,3,2,-2,.1,80)
    cam.position.set(0,.66,9);cam.lookAt(0,0,0)
    const ambient=new HemisphereLight(0xfffaf2,0x7199c9,1.35)
    const sun=new DirectionalLight(0xffe6d3,1.75)
    sun.position.set(-4,6,6)
    const rim=new DirectionalLight(0x9fffe9,1.55)
    rim.position.set(4,4,-3)
    const pivot=new Group()
    scene.add(ambient,sun,rim,pivot)
    const box=new BoxGeometry(1,1,1)
    const disc=new CylinderGeometry(.05,.98,.78,24,1)
    const band=new CylinderGeometry(1,1,.04,24)
    const materials=new Map<number,MeshStandardMaterial>()
    function paint(color:number){
      let mat=materials.get(color)
      if(!mat){
        mat=new MeshStandardMaterial({color,roughness:.56,metalness:.1})
        materials.set(color,mat)
      }
      return mat
    }
    function cube(group:Group,color:number,x:number,y:number,z:number,w:number,h:number,d:number,geo:BufferGeometry=box){
      const o=new Mesh(geo,paint(color))
      o.scale.set(w,h,d);o.position.set(x,y,z);group.add(o)
      return o
    }
    const model=new Group(),hat=new Group(),sword=new Group()
    pivot.add(model)
    model.visible=page!==7
    if(page===2){
      pivot.add(sword)
      const steel=0x143956,ice=0x62e2f5
      cube(sword,0x54283e,0,.03,0,.17,.77,.17)
      cube(sword,0xffb64c,0,-.35,0,.24,.13,.24)
      cube(sword,steel,0,.46,0,.94,.18,.21)
      cube(sword,0xffda69,0,.46,.115,.26,.23,.08)
      for(const side of [-1,1]){
        cube(sword,0xffaf35,.47*side,.59,0,.19,.22,.21)
        cube(sword,steel,.24*side,1.46,0,.09,1.85,.13)
      }
      cube(sword,ice,0,1.5,0,.43,1.87,.13)
      cube(sword,0xc3fff9,-.135,1.58,.08,.105,1.68,.04)
      cube(sword,0x2389c3,.14,1.53,.08,.12,1.8,.04)
      cube(sword,ice,0,2.5,0,.3,.2,.13)
      cube(sword,0xc3fff9,0,2.66,0,.13,.16,.13)
    }else{
      // Stylised fitting dummy, independent of login and skin downloads.
      cube(model,0x192039,0,.89,0,.94,.86,.92)
      cube(model,0x303956,0,.87,.465,.81,.41,.035)
      for(const sign of [-1,1]){
        cube(model,0x8fffea,sign*.205,.9,.492,.14,.12,.02)
        cube(model,0x42517d,sign*.56,-.02,0,.26,.91,.42)
        cube(model,0x222944,sign*.194,-.98,0,.36,.91,.4)
        cube(model,0x485982,sign*.194,-1.37,.04,.37,.22,.49)
      }
      cube(model,0x2d3e61,0,-.03,0,.79,.99,.46)
      cube(model,0x59e8c8,0,.4,0,.94,.15,.57)
      cube(model,0x28bca7,-.23,.15,.27,.15,.46,.07)
      model.add(hat)
    }
    const top=cube(hat,0xe9a94a,0,1.66,0,1,1,1,disc)
    const edge=cube(hat,0xffd989,0,1.27,0,.99,1,.99,band)
    const cord=cube(hat,0xc7232a,0,1.57,0,.64,1.5,.64,band)
    const tassel=cube(hat,0xc7232a,.81,.98,.19,.055,.62,.055)
    let motion:Motion|undefined,disposed=false
    if(page!==2){
      void import('../lib/studio-motion').then(m=>m.makeMotion()).then(m=>{
        if(disposed)m.dispose()
        else { motion=m; pivot.add(m.mesh) }
      }).catch(()=>{if(!disposed)setUnavailable(true)})
    }
    let last=-Infinity,frame=0,lastSettings:GameTools|undefined
    const resize=()=>{
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6))
      renderer.setSize(w,h,false)
      cam.left=-2*w/h;cam.right=2*w/h;cam.updateProjectionMatrix();last=-Infinity
    }
    const observer=new ResizeObserver(resize);observer.observe(canvas);resize()
    const tick=(now:number)=>{
      frame=requestAnimationFrame(tick)
      const v=current.current
      const {kind,time}=trigger.current
      const f=Math.max(0,Math.min(1,(now-time)*v.motionSpeed/85000))
      if(document.hidden || !canvas.clientWidth || (now-last<32 && v===lastSettings))return
      last=now;lastSettings=v
      const tm=reduced.matches||!v.motionMenu?0:now*v.motionSpeed/100000
      const sway=turn.current.drag?0:Math.sin(tm*.88)*.085
      pivot.rotation.y=turn.current.angle+sway
      model.rotation.y=-.32
      const jump=page===1 && f<1 ? Math.sin(Math.PI*f) : 0
      model.scale.setScalar(page===1?.84:.99)
      model.position.y=page===1?-.22+jump*.32:-.11
      hat.visible=v.studioHat!==0 && page===1
      top.material=paint([0,0xe9a94a,0x343063,0xffb1c8][v.studioHat])
      edge.material=paint(v.studioHat===2?0xa38ff7:0xffdf8d)
      tassel.material=cord.material=paint(v.studioHat===2?0x70f9e6:0xc7232a)
      tassel.rotation.x=Math.sin(tm*2)*.13
      const strike=page===2?Math.sin(f*Math.PI):0
      const spin=v.swordSwing===1?360*f:v.swordSwing===2?-52*strike:v.swordSwing===3?8*strike:-26*strike
      sword.position.set(.54+v.swordX*.028,-.81+v.swordY*.018,0)
      sword.scale.setScalar(v.swordSize/124)
      sword.rotation.set((v.swordTilt+(v.swordSwing===3?-30:v.swordSwing===2?12:0)*strike)*rad,
        -.24,(27+v.swordAngle+spin)*rad,'ZYX')
      if(v.swordSwing===3)sword.position.z-=strike
      const tint=tones[v.studioColor]
      const age=Math.max(0,(now-time)/50)*v.motionSpeed/100
      if(page===1 && motion){
        if(v.studioOrbit)motion.draw(v.studioOrbit+10,(tm*20)%60,tint,0,model.position.y-1.24,0,1.42)
        if(v.studioTrail){
          const id=v.studioTrail+(v.studioTrail>4?19:6)
          const count=3*v.studioTrailSize
          for(let i=0;i<count;i++){
            const t=((tm*20/motion.duration(id)+i/count)%1)
            motion.draw(id,t*motion.duration(id),tint,.21+2.35*t,-1.34+.42*t,.36*Math.sin(10*t),1.47)
          }
        }
        if(v.studioSteps){
          const id=v.studioSteps+13
          const at=v.studioSteps===4?age:(tm*20)%motion.duration(id)
          motion.draw(id,at,tint,0,-1.46,0,1.38)
        }
      }else if(page===3||page===7){
        const demo=page===7
        const auto=demo&&(age>45||kind==='jump')
        const kill=auto||kind==='kill'
        const fx=demo?(kill?5:4):(kill?v.studioKill:v.studioHit)
        const clip=fx+(fx>3?(kill?17:14):(kill?3:0))
        const sample=auto?(tm===0?10.4:tm*20%44.8):age
        if(fx && (demo||kind!=='jump'))motion?.draw(clip,sample,demo?tones[v.motionColor]:tint,0,kill?-.22:.05,.84,(fx>3&&kill?.79:1.04)*v.motionScale/100)
        if(edgeLight.current) {
          const u=sample/(kill?14:8.4)
          const strength=(v.motionEcho&(kill?2:1))&&u<1&&!reduced.matches?Math.sin(u*Math.PI)*Math.sqrt(1-u):0
          edgeLight.current.style.opacity=String(strength*v.motionGlow/100)
        }
        if(marker.current){
          const t=age/(kill?9.6:5.4)
          marker.current.style.opacity=String(Math.max(0,1-t))
          if(t<1){
            marker.current.style.color='#'+(kill?0xffb647:tint).toString(16).padStart(6,'0')
            marker.current.style.transform='translate(-50%,-50%) scale('+(1+Math.sqrt(t)*(kill?1.8:1))+')'
          }
        }
      }
      motion?.finish()
      if(page===2){
        // Keep the entire projected weapon visible at extreme angles, including the pommel.
        sword.updateMatrix()
        const e=sword.matrix.elements
        const base=e[13]-.48*e[5], tip=e[13]+2.78*e[5]
        const extent=Math.max(Math.abs(base),Math.abs(tip))+.28
        const view=Math.max(2,extent)
        cam.top=view;cam.bottom=-view
        cam.left=-view*canvas.clientWidth/canvas.clientHeight;cam.right=-cam.left;cam.updateProjectionMatrix()
      }
      renderer.render(scene,cam)
    }
    frame=requestAnimationFrame(tick)
    return ()=>{
      disposed=true;motion?.dispose()
      cancelAnimationFrame(frame);observer.disconnect()
      for(const geo of [box,disc,band])geo.dispose()
      for(const mat of materials.values())mat.dispose()
      renderer.dispose()
    }
  },[page])
  return <>
    <div className={'game-preview studio-demo page-'+page} style={page===3||page===7?undefined:{backgroundImage:'url('+summit+')'}}>
      <canvas ref={ref} aria-label={t('tools.preview')} onPointerDown={e=>{
        e.currentTarget.setPointerCapture(e.pointerId)
        const r=turn.current;r.start=e.clientX;r.last=r.angle;r.drag=true
      }} onPointerMove={e=>{const r=turn.current;if(r.drag)r.angle=r.last+(e.clientX-r.start)*tau/320}}
        onLostPointerCapture={()=>{turn.current.drag=false}}/>
      {(page===3||page===7)&&<div ref={edgeLight} className="edge-demo" aria-hidden="true" style={{color:'#'+tones[s.motionColor].toString(16).padStart(6,'0'),boxShadow:'inset 0 0 42px currentColor'}}/>}
      {page===3 && s.studioMarker!==0 && <div ref={marker} className={'studio-marker type-'+s.studioMarker} aria-hidden="true"/>}
      {unavailable?<div className={'studio-art cell-'+page}/>:<span className="preview-label">{t('tools.drag')}</span>}
    </div>
    {!unavailable&&<div className="studio-actions">
      {page===1?<button onClick={()=>play('jump')}>{t('tools.jump')}</button>:
        page===2?<button onClick={()=>play('swing')}>{t('tools.previewSwing')}</button>:
          <><button onClick={()=>play('hit')}>{page===7?studioPages[3].items[0].labels[4][locale]:t('tools.previewHit')}</button><button onClick={()=>play('kill')}>{page===7?studioPages[3].items[1].labels[5][locale]:t('tools.previewKill')}</button></>}
    </div>}
    {hint&&<p className="studio-caption" role="status">{hint}</p>}
  </>
}
