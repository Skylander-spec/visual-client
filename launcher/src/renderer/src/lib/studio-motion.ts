// VFX1 is shared by the game renderers and the launcher. Store frame offsets
// once, then interpolate straight into a single preallocated indexed mesh.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage,
  Mesh, MeshBasicMaterial
} from 'three'
import asset from '../../../shared/art/visual-motion.bin?url'

interface Clip { offset:number; ticks:number; count:number }

async function readMotion(){
  if (asset.startsWith('data:')) {
    return Uint8Array.from(atob(asset.slice(asset.indexOf(',')+1)),c=>c.charCodeAt(0)).buffer
  }
  const response=await fetch(asset)
  if(!response.ok)throw new Error('VFX1 assets missing')
  return response.arrayBuffer()
}

export function parseMotion(data:ArrayBuffer){
  const view=new DataView(data)
  if(view.getUint32(0)!==0x56465831 || view.getUint8(4)!==17)throw new Error('VFX1 header')
  const clips:Clip[]=[]
  let offset=5
  for(let id=1;id<=17;id++){
    const ticks=view.getUint8(offset++),count=view.getUint8(offset++)
    if(!ticks || ticks>60 || !count || count>180)throw new Error('VFX1 dimensions')
    clips[id]={offset,ticks,count}
    offset+=(ticks+1)*count*28
  }
  if(offset!==view.byteLength)throw new Error('VFX1 length')
  return {view,clips}
}

let data:Promise<ReturnType<typeof parseMotion>>|undefined
export async function makeMotion(){
  const {view,clips}=await (data??=readMotion().then(parseMotion))
  const capacity=512
  const indices=new Uint16Array(capacity*6)
  for(let i=0;i<capacity;i++){
    const p=i*4
    indices.set([p,p+1,p+2,p,p+2,p+3],i*6)
  }
  const coords=new BufferAttribute(new Float32Array(capacity*4*3),3).setUsage(DynamicDrawUsage)
  const colors=new BufferAttribute(new Float32Array(capacity*4*4),4).setUsage(DynamicDrawUsage)
  const geometry=new BufferGeometry()
  geometry.setIndex(new BufferAttribute(indices,1))
  geometry.setAttribute('position',coords)
  geometry.setAttribute('color',colors)
  geometry.setDrawRange(0,0)
  const material=new MeshBasicMaterial({
    transparent:true,depthWrite:false,vertexColors:true,side:DoubleSide,forceSinglePass:true
  })
  const mesh=new Mesh(geometry,material)
  mesh.frustumCulled=false
  const color=new Color()
  let quads=0
  function draw(id:number,frame:number,tint:number,x:number,y:number,z:number,scale:number) {
    const clip=clips[id]
    if(!clip || frame<0 || frame>=clip.ticks)return
    const index=Math.floor(frame)
    const frac=frame-index
    const stride=clip.count*28
    let pos=clip.offset+stride*index
    for(let i=0; i<clip.count && quads<capacity;i++,pos+=28){
      const base=view.getUint32(pos+24)
      const alpha=base>>>24
      const opacity=(alpha+(view.getUint8(pos+24+stride)-alpha)*frac)/255
      if(opacity<.005)continue
      color.setHex((base&0xffffff)||tint)
      for(let j=0;j<4;j++){
        const offset=pos+j*6
        const dest=quads*4+j
        for(let axis=0;axis<3;axis++){
          const src=offset+axis*2
          const a=view.getInt16(src)
          const b=view.getInt16(src+stride)
          coords.array[dest*3+axis]=(axis===0?x:axis===1?y:z)+(a+(b-a)*frac)*scale/4096
        }
        colors.setXYZW(dest,color.r,color.g,color.b,opacity)
      }
      quads++
    }
  }
  function finish(){
    geometry.setDrawRange(0,quads*6)
    if(quads){
      for(const attr of [coords,colors]){
        attr.updateRange.offset=0
        attr.updateRange.count=quads*4*attr.itemSize
        attr.needsUpdate=true
      }
    }
    quads=0
  }
  return {
    mesh,draw,finish,duration:(id:number)=>clips[id].ticks,
    dispose:()=>{geometry.dispose();material.dispose()}
  }
}
