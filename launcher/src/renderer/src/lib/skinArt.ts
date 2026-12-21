import type { CosmeticFile } from '../env'
import { expandLegacy, faces, parts, uv, type Part, type SkinModel } from '../../../shared/skin-layout'

export function tile(width = 64, height = width): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}

export function paintTile(data: Uint8ClampedArray): HTMLCanvasElement {
  const canvas = tile()
  const g = canvas.getContext('2d')!
  const frame = g.createImageData(64,64)
  frame.data.set(data)
  g.putImageData(frame,0,0)
  return canvas
}

export async function decodeImage(data: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = data
  await img.decode()
  return img
}

export async function skinPixels(data: string) {
  const img = await decodeImage(data)
  if (img.width !== 64 || ![32,64].includes(img.height)) throw new Error('error.invalidSkin')
  const g = tile().getContext('2d')!
  g.drawImage(img,0,0)
  return expandLegacy(g.getImageData(0,0,64,img.height).data)
}

// Palette, silhouette and outfit details for the six original studio starters.
const sets = [
  ['Violet Rush','#332442','#583865','#ffcca4','#de927b','#8351cf','#c69bff','#37265e','#252237','#b187ff'],
  ['Mint Circuit','#183236','#325353','#b3785b','#915044','#173b40','#59ffd1','#102529','#1a2733','#37e1bd'],
  ['Sakura Pop','#a34666','#f57896','#ffdbb8','#e09d87','#ec6a93','#ffdeea','#993d70','#442846','#f57b9e'],
  ['Polar Night','#bbe1f1','#f5fbff','#f2b28f','#c77d6e','#d4e5ff','#59d9ff','#5075b6','#1b2b4d','#4eb6ff'],
  ['Solar Flare','#351e29','#793a32','#8e513f','#633336','#ea552c','#ffcc57','#99332c','#27202c','#ffab23'],
  ['Midnight Ink','#101524','#272944','#e5a181','#b66c58','#28253c','#ff517e','#121420','#1a1529','#ff6d98']
]
const chest = [
  ['#....#','#....#','.#..#.','.#..#.','..##..'],
  ['..##..','.##...','######','...##.','..##..'],
  ['.#..#.','######','######','.####.','..##..'],
  ['..##..','..##..','######','..##..','..##..'],
  ['..#...','#.##..','####.#','######','.####.'],
  ['..###.','.##...','.##...','.###..','..####']
]

function starter(i: number): CosmeticFile {
  const [name,hair,glint,skin,shadow,coat,pop,dark,pants,iris] = sets[i]
  const model: SkinModel = i === 2 || i === 5 ? 'slim' : 'classic'
  const c = tile()
  const g = c.getContext('2d')!
  const box = (x:number,y:number,w:number,h:number,color:string) => {
    g.fillStyle = color
    g.fillRect(x,y,w,h)
  }
  const front = (part:Part,layer=false) => {
    const rect = uv(part,'front',layer,model)
    return (x:number,y:number,w:number,h:number,color:string) => box(rect.x+x,rect.y+y,w,h,color)
  }
  for (const part of parts) {
    const leg = part.endsWith('Leg')
    for (const face of faces) {
      const {x,y,w,h} = uv(part,face,false,model)
      const side = face === 'right' || face === 'left'
      if (part === 'head') {
        box(x,y,w,h,face === 'bottom' ? shadow : hair)
        if (side || face === 'back') {
          for (let k=0;k<w;k++) box(x+k,y+(k+i)%2,1,1+(k*3+i)%3,glint)
          box(x,y+6,w,2,i===5 ? dark : shadow)
          for (let k=0;k<8;k+=2) box(x+k,y+5,1,1+(k+i)%3,hair)
        }
        continue
      }
      const top = face === 'top', end = face === 'bottom'
      const arm = part.endsWith('Arm')
      const over = uv(part,face,true,model)
      box(x,y,w,h,leg ? pants : arm && end ? skin : top ? pop : side || end ? dark : coat)
      if (top || end) continue
      if (leg) {
        box(x,y+4,w,1,dark)
        box(x,y+9,w,3,i===5?'#161222':'#f3efff')
        box(x,y+10,w,1,pop)
        box(x+1,y+7,2,1,coat)
        if (side) box(x+1,y,1,8,pop)
        box(over.x,over.y+9,w,1,coat)
        box(over.x,over.y+11,w,1,'#c7c9e6')
      } else if (arm) {
        box(x,y+9,w,3,skin)
        box(x,y+8,w,1,dark)
        box(x,y+9,w,1,shadow)
        box(over.x,over.y+7,w,2,dark)
        box(over.x,over.y+7,w,1,pop)
        box(x,y+2,w,1,pop)
        if (side) {
          box(x+1,y+3,2,2,coat)
          box(over.x+1,over.y+3,2,1,pop)
        }
      } else {
        box(x,y+9,w,3,dark)
        box(x,y+10,w,1,coat)
        box(over.x,over.y,w,2,dark)
        box(over.x,over.y+1,w,1,pop)
      }
    }
  }
  const face = front('head'), bangs = front('head',true)
  face(0,2,8,6,skin)
  face(0,2,8,1,shadow)
  face(0,6,2,1,shadow)
  face(6,6,2,1,shadow)
  for (let x=0;x<8;x++) {
    const n = [4,3,2,3,2,1,3,4][i%2 ? 7-x : x]
    face(x,0,1,n,hair)
    bangs(x,0,1,n-1,x===0 || x===4 || x===5 ? glint : hair)
    if ((x+i)%3===1) bangs(x,n-1,1,1,i===1 || i===5 ? iris : glint)
  }
  for (const x of [1,5]) {
    face(x,4,2,2,'#fff5f1')
    face(x===1?2:5,4,1,2,'#241d37')
    face(x===1?2:5,5,1,1,iris)
  }
  face(3,6,2,1,shadow)
  if (i===1 || i===5) { bangs(0,6,8,2,dark); bangs(3,6,2,1,iris) }
  if (i===2 || i===3) for (const x of [0,6]) {
    bangs(x,0,2,2,coat); bangs(x+1,1,1,1,'#fff')
  }
  for (const side of ['left','right'] as const) {
    const {x,y} = uv('head',side,true,model)
    box(x+2,y+2,4,4,dark); box(x+3,y+3,2,2,pop)
    box(x+3,y,2,2,coat)
  }
  box(40,2,8,2,coat)
  const jacket = front('body',true)
  jacket(2,0,4,1,shadow)
  jacket(3,1,2,1,skin)
  jacket(0,2,1,5,pop); jacket(7,2,1,5,pop)
  jacket(2,9,4,1,dark)
  chest[i].forEach((row,y)=>[...row].forEach((mark,x)=>{
    if (mark==='#') jacket(x+1,y+3,1,1,i===0 || i===2 ? '#fff5fc' : pop)
  }))
  const back = uv('body','back',true,model)
  box(back.x,back.y+1,8,3,dark)
  box(back.x+1,back.y+3,6,2,coat)
  box(back.x+2,back.y+5,4,1,pop)
  return {name,dataUrl:c.toDataURL(),variant:model}
}

let starters: CosmeticFile[] | undefined
export function starterSkins(): CosmeticFile[] {
  return starters ??= sets.map((_,i)=>starter(i))
}
