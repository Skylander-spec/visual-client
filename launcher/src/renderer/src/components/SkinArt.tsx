import { useEffect, useRef } from 'react'
import { detectModel, uv, type Part, type Face, type SkinModel } from '../../../shared/skin-layout'
import { paintTile, skinPixels } from '../lib/skinArt'

export function Portrait({data}:{data:string}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    let live=true
    void skinPixels(data).then(pixels=>{
      const g = live && ref.current?.getContext('2d')
      if (!g) return
      const skin=paintTile(pixels)
      g.clearRect(0,0,8,8)
      for (const x of [8,40]) g.drawImage(skin,x,8,8,8,0,0,8,8)
    }).catch(()=>{})
    return ()=>{live=false}
  },[data])
  return <canvas ref={ref} width={8} height={8} aria-hidden="true"/>
}

/** Small static render for the shelf. Only the fitting room needs a WebGL context. */
export function SkinArt({data,model:variant,back=false,cape,hat=0,scarf=0,shoes=0,wings=false}:{
  data:string; model?:SkinModel; back?:boolean; cape?:string|null;hat?:number;scarf?:number;shoes?:number;wings?:boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    let live=true
    void skinPixels(data).then(pixels=>{
      const g=live && ref.current?.getContext('2d')
      if (!g) return
      const model=variant??detectModel(pixels)
      const skin=paintTile(pixels)
      g.clearRect(0,0,g.canvas.width,g.canvas.height)
      g.imageSmoothingEnabled=false
      const transform = (face:'side'|'top'|'main',x:number,y:number,z:number)=>{
        const ax=8,ay=1,bx=-4,by=2,c=9
        const dx=110+ax*x+bx*z, dy=(hat ? 60 : 24)+ay*x+by*z+c*y
        if (face==='top') g.setTransform(ax,ay,bx,by,dx,dy)
        else if (face==='side') g.setTransform(-bx,-by,0,c,dx,dy)
        else g.setTransform(ax,ay,0,c,dx,dy)
      }
      const cube = (part:Part,x:number,y:number,d:number)=>{
        const draw=(face:Face,shade:string)=>{
          const source=uv(part,face,false,model)
          const overlay=uv(part,face,true,model)
          for (const {x:u,y:v,w,h} of [source,overlay]) g.drawImage(skin,u,v,w,h,0,0,w,h)
          if (shade) { g.fillStyle=shade;g.fillRect(0,0,source.w,source.h) }
        }
        const w=uv(part,'front',false,model).w
        transform('top',x,y,-d/2);draw('top','#ffffff1a')
        transform('side',x+w,y,d/2);draw(back?'right':'left','#09082248')
        transform('main',x,y,d/2);draw(back?'back':'front','')
      }
      // Same projection as the body so accessories stay attached at every card size.
      const block=(x:number,y:number,z:number,w:number,h:number,d:number,color:string)=>{
        const shade=(a:number,b:number,tint:string)=>{
          g.fillStyle=color;g.fillRect(0,0,a,b)
          g.fillStyle=tint;g.fillRect(0,0,a,b)
        }
        transform('top',x,y,z-d);shade(w,d,'#ffffff2e')
        transform('side',x+w,y,z);shade(d,h,'#20123852')
        transform('main',x,y,z);shade(w,h,'#0000')
      }
      if(wings) for(const dir of [-1,1]) for(let i=0;i<5;i++){
        block((dir===1?4:-6)+dir*i*1.6,10-i*1.6,-2,2,9-i,.8,i%2?'#92dbff':'#d6faff')
      }
      const arm = model==='slim'?3:4
      cube(back?'leftLeg':'rightLeg',-4,20,4)
      cube(back?'rightLeg':'leftLeg',0,20,4)
      cube(back?'leftArm':'rightArm',-4-arm,8,4)
      cube('body',-4,8,4)
      cube(back?'rightArm':'leftArm',4,8,4)
      const accessories=['','#fe87a4','#4899ff','#48e3b2']
      if (shoes) for(const x of [-4,0]){
        block(x,29,3.8,4,3,6,shoes===3?'#fff4fa':accessories[shoes])
        block(x,31.4,3.9,4,.65,6,'#cec5ed')
        if(shoes===3){
          for(const j of [.5,2.4]){
            block(x+j,27.5,3.1,1,1.7,.9,'#ffcee0')
            block(x+j,29.9,3.9,.55,.55,.2,'#43254b')
          }
          block(x+1.6,30.5,3.9,.7,.5,.2,'#f888ac')
        }
      }
      if(scarf){
        block(-4.5,8,2.8,9,2,5.6,accessories[scarf])
        block(1,9.5,3.2,2,4,1,accessories[scarf])
      }
      cube('head',-4,0,8)
      if(hat){
        const shade=['','#f7b536','#51b871','#ff8339','#fff1df','#57b871','#8951db','#b488ff','#342945','#fbebee','#ef4162'][hat]
        if(hat===8||hat===9){
          for(const x of [-3.6,1.8]){
            block(x,hat===9?-4.6:-2.2,1.5,1.8,hat===9?5:3,2,shade)
            block(x+.5,hat===9?-4:-1.6,1.6,.8,hat===9?3.5:1.6,.1,'#ffabcb')
          }
        } else if(hat===5) {
          block(-.4,-3,1,.8,3,1,shade)
          block(-1.6,-3.6,1.4,3.2,1.4,1,'#ff90b9')
          block(-.7,-4.5,1.4,1.4,3,1,'#ff90b9')
          block(-.5,-3.5,1.5,1,1,1,'#ffda67')
        } else {
          block(-4.4,-1.7,4.4,8.8,2.65,8.8,shade)
          block(-4.6,.5,hat===10?6.6:4.6,9.2,.7,hat===10?11.2:9.2,hat===4?'#a85e42':shade)
          if (hat===1||hat===4) for(const x of [-4,-.7,2.5])
            block(x,-3.4,3.8,1.5,1.8,1.8,hat===4?'#ef4468':shade)
          if (hat===2||hat===3||hat===7) block(-1,-3.1,1,2,1.5,2,hat===7?'#fff7ff':'#368e56')
          if (hat===6) for(const x of [-3.5,2])block(x,-4.4,1,1.5,3,2,'#86ffea')
        }
      }
      g.resetTransform()
      if (back && cape) {
        const image=new Image()
        image.onload=()=>{
          if (!live) return
          const u=image.width/64
          transform('main',-5,8,3)
          g.drawImage(image,u,u,10*u,16*u,0,0,10,16)
          g.resetTransform()
        }
        image.src=cape
      }
    }).catch(()=>{})
    return ()=>{live=false}
  },[data,variant,back,cape,hat,shoes,scarf,wings])
  return <canvas className="skin-art" ref={ref} width={220} height={hat?376:340} aria-hidden="true"/>
}
