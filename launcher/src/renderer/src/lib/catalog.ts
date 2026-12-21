import type { CosmeticFile,LocalSkin } from '../env'
import { generateCape } from './capeGen'
import { starterSkins } from './skinArt'

export type Product = {key:string; name:string; hue:number} & (
  {kind:'pet'; id:number}
  | {kind:'skin'|'cape'; file:CosmeticFile; stock:boolean}
)
export type Shelf = 'all' | 'pet' | 'cape' | 'skin' | 'mine' | 'favorites'
export type Clothes = { skins:CosmeticFile[]; local:LocalSkin|null; capes:CosmeticFile[]; cape:string|null }

/** Include presets in the check even before the first copy is written to disk. */
export function copyName(name:string, library:CosmeticFile[]):string {
  const taken=new Set([...starterSkins(),...library].map(f=>f.name.toLowerCase()))
  const base=name.trim().slice(0,40)
  if (!taken.has(base.toLowerCase())) return base
  const root=base.replace(/ \(\d+\)$/,'')
  for(let n=2; ; n++){
    const suffix=' ('+n+')'
    const candidate=root.slice(0,40-suffix.length).trimEnd()+suffix
    if(!taken.has(candidate.toLowerCase())) return candidate
  }
}

// Key favorites by texture so that a file rename retains the favorite.
function textureId(data:string) {
  let n=0
  for (let i=0;i<data.length;i++) n=(Math.imul(n,31)+data.charCodeAt(i))|0
  return (n>>>0).toString(36)
}

let capes: CosmeticFile[] | undefined
function starterCapes(): CosmeticFile[] {
  return capes ??= [
    {name:'Aurora',dataUrl:generateCape('Eis Polarlicht','Aurora',47)},
    {name:'Blossom',dataUrl:generateCape('Rosa Sakura','Sternenhimmel',134)},
    {name:'Ember',dataUrl:generateCape('Rot Glut','Flammen',85)},
    {name:'Black Ice',dataUrl:generateCape('Nacht Graphit','Geometrie',43)},
    {name:'Lunar',dataUrl:generateCape('Lila Sterne','Nebel',312)}
  ]
}

function textures(kind:'skin'|'cape',library:CosmeticFile[],starters:CosmeticFile[]):Product[] {
  const builtIn = new Map(starters.map((s,i)=>[s.dataUrl,i]))
  const used = new Set<string>()
  const items:Product[]=[]
  for (const [stock,files] of [[false,library],[true,starters]] as const) {
    for (const file of files) {
      if (stock && used.has(file.dataUrl)) continue
      const id=textureId(file.dataUrl)
      const hue=kind==='skin' ? [264,166,337,205,20,344][builtIn.get(file.dataUrl)??-1] : [188,342,17,225,279][builtIn.get(file.dataUrl)??-1]
      const conflict=stock && library.some(p=>p.name.toLowerCase()===file.name.toLowerCase())
      const name=conflict ? file.name+' (Visual)' : file.name
      items.push({key:kind+'-'+id+(used.has(file.dataUrl)?'-'+file.name:''),kind,name,file,stock,hue:hue??Number.parseInt(id,36)%360})
      used.add(file.dataUrl)
    }
  }
  // Equipping a built-in design creates a local file. Keep its original shelf position.
  const order=(p:Product)=>p.kind==='pet'?-1:(builtIn.get(p.file.dataUrl)??-1)
  return items.sort((a,b)=>order(a)-order(b))
}

export function catalog(items: Clothes, companions:string[], hues:number[]):Product[] {
  const skins=textures('skin',items.skins,starterSkins())
  const capes=textures('cape',items.capes,starterCapes())
  const pets:Product[]=[7,9,0,3,15,4,8,1,13,10,5,14,12,17,6,11,2,16].map(id=>({
    kind:'pet',id,key:'pet-'+id,name:companions[id],hue:hues[id]
  }))
  const results:Product[]=[]
  for (let i=0;i<Math.max(skins.length,capes.length,pets.length);i++) {
    for (const item of [pets[i],skins[i],capes[i]]) if (item) results.push(item)
  }
  return results
}

export async function clothes(id:string): Promise<Clothes> {
  const api=window.visual
  const [skins,local,capes,cape]=await Promise.all([api.skins.list(),api.skins.local(id),api.capes.list(),api.capes.active()])
  return {skins,local,capes,cape}
}
