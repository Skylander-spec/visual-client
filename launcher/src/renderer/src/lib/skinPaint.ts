import { faces,offset,parts,uv,type Rect,type SkinModel } from '../../../shared/skin-layout'

export type Brush = 'draw' | 'erase' | 'fill' | 'pick' | 'replace'
export interface Frame { pixels:Uint8ClampedArray; model:SkinModel }
export interface Point {x:number;y:number}

export function pixel(pixels:Uint8ClampedArray,index:number):string {
  return pixels[index+3] ? '#'+[0,1,2].map(n=>pixels[index+n].toString(16).padStart(2,'0')).join('') : ''
}
export function palette(pixels:Uint8ClampedArray):string[] {
  const count = new Map<string,number>()
  for(let i=0;i<pixels.length;i+=4) {
    const color=pixel(pixels,i)
    if(color) count.set(color,(count.get(color)||0)+1)
  }
  return [...count].sort((a,b)=>b[1]-a[1]).slice(0,15).map(([color])=>color)
}
export function baseOnly({pixels,model}:Frame):Uint8ClampedArray {
  const out = pixels.slice()
  for (const part of parts) for (const face of faces) {
    const r=uv(part,face,true,model)
    for (let y=r.y;y<r.y+r.h;y++) out.fill(0,offset(r.x,y),offset(r.x+r.w,y))
  }
  return out
}

/** A drag is one undo step. Fill cannot leak into adjacent UV faces. */
export function stroke(pixels:Uint8ClampedArray,r:Rect,tool:Brush,color:string,end:Point,start=end) {
  const inside = (x:number,y:number)=>x>=0 && x<r.w && y>=0 && y<r.h
  if (tool==='pick'||!inside(end.x,end.y)||!/^#[0-9a-f]{6}$/i.test(color)) return pixels
  const i = (x:number,y:number)=>offset(r.x+x,r.y+y)
  const rgb = [1,3,5].map(n=>parseInt(color.slice(n,n+2),16))
  const next=pixels.slice()
  const idx=i(end.x,end.y)
  const original=pixel(pixels,idx)
  if (tool==='replace') {
    if (!original||original===color) return pixels
    for (let n=0;n<next.length;n+=4) if (pixel(pixels,n)===original) next.set(rgb,n)
  } else if (tool==='fill') {
    const todo=[end], seen=new Set<number>()
    while (todo.length) {
      const {x,y}=todo.pop()!
      const n=i(x,y)
      if (!inside(x,y) || seen.has(n) || pixel(pixels,n)!==original) continue
      seen.add(n)
      next.set([...rgb,255],n)
      todo.push({x:x-1,y},{x:x+1,y},{x,y:y+1},{x,y:y-1})
    }
  } else {
    const dx=end.x-start.x,dy=end.y-start.y
    const steps=Math.max(Math.abs(dx),Math.abs(dy),1)
    for (let n=0;n<=steps;n++) {
      const x=Math.round(start.x+dx*n/steps), y=Math.round(start.y+dy*n/steps)
      if(inside(x,y)) next.set(tool==='erase'?[0,0,0,0]:[...rgb,255],i(x,y))
    }
  }
  return next.some((v,n)=>v!==pixels[n])?next:pixels
}
