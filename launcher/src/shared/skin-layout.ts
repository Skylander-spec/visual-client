/** Face coordinates on a 64×64 player texture. "Right" is the wearer's right. */
export type SkinModel = 'classic' | 'slim'
export const parts = ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'] as const
export const faces = ['front', 'back', 'right', 'left', 'top', 'bottom'] as const
export type Part = typeof parts[number]
export type Face = typeof faces[number]
export type Rect = { x: number; y: number; w: number; h: number }

// Base UV, overlay UV, width, height, depth
const layout = {
  head: [0,0,32,0,8,8,8], body: [16,16,16,32,8,12,4],
  rightArm: [40,16,40,32,4,12,4], leftArm: [32,48,48,48,4,12,4],
  rightLeg: [0,16,0,32,4,12,4], leftLeg: [16,48,0,48,4,12,4]
}

export function uv(part: Part, face: Face, overlay: boolean, model: SkinModel): Rect {
  const [u,v,u2,v2,width,h,d] = layout[part]
  const x = overlay ? u2 : u, y = overlay ? v2 : v
  const w = model === 'slim' && part.endsWith('Arm') ? 3 : width
  switch (face) {
    case 'front': return { x:x+d, y:y+d, w, h }
    case 'back': return { x:x+2*d+w, y:y+d, w, h }
    case 'right': return { x, y:y+d, w:d, h }
    case 'left': return { x:x+d+w, y:y+d, w:d, h }
    case 'top': return { x:x+d, y, w, h:d }
    case 'bottom': return { x:x+d+w, y, w, h:d }
  }
}

export const offset = (x: number, y: number): number => 4 * (64 * y + x)
export function isModel(value: unknown): value is SkinModel {
  return value === 'classic' || value === 'slim'
}

// Raw RGBA in the studio, native BGRA in Electron. All copies preserve the four channels.
type Pixels = Uint8ClampedArray | Uint8Array
function copyFace(src: Pixels, from: Rect, dst: Pixels, to: Rect, flip = false) {
  for (let y=0; y<to.h; y++) for (let x=0; x<to.w; x++) {
    const sx = Math.floor((x+.5) * from.w / to.w)
    const i = offset(from.x + (flip ? from.w-1-sx : sx), from.y+y)
    dst.set(src.subarray(i,i+4), offset(to.x+x,to.y+y))
  }
}

export function expandLegacy(raw: Pixels): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(64*64*4)
  pixels.set(raw)
  if (raw.length !== 64*32*4) return pixels
  // Old editors sometimes filled the entire hat with an opaque background.
  if (!raw.some((value, i) => i%4 === 3 && i/4%64 >= 32 && i < 16*64*4 && value < 128)) {
    for (let y=0; y<16; y++) pixels.fill(0, offset(32,y), offset(64,y))
  }
  for (const [from,to] of [['rightArm','leftArm'],['rightLeg','leftLeg']] as const) {
    for (const face of faces) {
      const other = face === 'right' ? 'left' : face === 'left' ? 'right' : face
      copyFace(raw,uv(from,face,false,'classic'),pixels,uv(to,other,false,'classic'),true)
    }
  }
  return pixels
}

/** Only repack arm faces. Changing geometry without this shifts sides, backs and cuffs. */
export function fitArms(raw: Pixels, from: SkinModel, to: SkinModel): Uint8ClampedArray {
  const out = new Uint8ClampedArray(raw)
  if (from === to) return out
  for (const part of ['rightArm','leftArm'] as const) for (const overlay of [false,true]) {
    const start = uv(part,'right',overlay,from)
    for (let y=start.y-4; y<start.y+12; y++) out.fill(0,offset(start.x,y),offset(start.x+16,y))
    for (const face of faces) copyFace(raw,uv(part,face,overlay,from),out,uv(part,face,overlay,to))
  }
  return out
}

export function detectModel(raw: Pixels): SkinModel {
  if (raw.length < 64*64*4) return 'classic'
  // Unused columns in the slim arms are transparent on both arms.
  for (const [x,y] of [[54,20],[46,52]]) {
    for (let j=y; j<y+12; j++) if (raw[offset(x,j)+3] || raw[offset(x+1,j)+3]) return 'classic'
  }
  return 'slim'
}
