import { useEffect, useRef, useState } from 'react'
import { SkinViewer, IdleAnimation } from 'skinview3d'
import type { SkinModel } from '../../../shared/skin-layout'
import { decodeImage, tile } from '../lib/skinArt'
import { SkinArt } from './SkinArt'

// A local mannequin for the launcher preview. Never uploaded or applied to an account.
function mannequin(): HTMLCanvasElement {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 64
  const g = tile.getContext('2d')!
  const rect = (x:number,y:number,w:number,h:number,c:string) => {
    g.fillStyle = c
    g.fillRect(x,y,w,h)
  }
  rect(0,0,32,16,'#251f39')
  const face = ['aaabbbba','bcbabaca','abbababd','bdabeade','dffeeffd','dfgeegfd','deeeeeed','ddehheed']
  const colors: Record<string,string> = {a:'#29233b', b:'#352c4c', c:'#483658', d:'#dd987d', e:'#ffc6a4', f:'#fff4ff', g:'#6440b2', h:'#df906e'}
  face.forEach((row,y) => [...row].forEach((letter,x) => rect(8+x,8+y,1,1,colors[letter])))
  for (const [x,y] of [[0,16],[16,48]]) {
    rect(x,y,16,16,'#242038')
    rect(x,y+5,16,2,'#302b47')
    rect(x,y+11,16,3,'#6d48bf')
    rect(x,y+14,16,2,'#eeeafe')
  }
  for (const [x,y] of [[40,16],[32,48]]) {
    rect(x,y,16,16,'#7450ce')
    rect(x,y+5,16,3,'#936ce5')
    rect(x,y+8,16,4,'#593d9e')
    rect(x,y+12,16,2,'#403266')
    rect(x,y+14,16,2,'#f3b99f')
  }
  rect(16,16,24,16,'#6441ac')
  rect(20,20,8,11,'#8059dd')
  rect(22,20,4,2,'#302349')
  rect(16,30,24,2,'#443071')
  for (const x of [20,27]) rect(x,21,1,5,'#b995fc')
  for (let i=0; i<3;i++) {
    rect(21+i,23+2*i,1,2,'#f4ecff')
    rect(26-i,23+2*i,1,2,'#f4ecff')
  }
  rect(32,20,8,4,'#53328f')
  rect(32,24,8,1,'#b58dff')
  return tile
}

let fallback: string | undefined
export function mannequinUrl(): string { return fallback ??= mannequin().toDataURL() }

export default function SkinView({ name, animate, offline=false, paused=false, preview, variant, cape, back=false }: {
  name:string; animate:boolean; offline?:boolean; paused?:boolean; preview?:string; variant?:SkinModel
  cape?:string|null; back?:boolean
}): JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewer = useRef<SkinViewer | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [current, setCurrent] = useState<{skin:string;variant:SkinModel;cape:string|null}>()
  // Keep the camera and WebGL context alive between outfit changes and brush strokes.
  useEffect(() => {
    if (!canvas.current) return
    let player: SkinViewer | null = null
    try {
      player = new SkinViewer({ canvas:canvas.current, width:360, height:470,
        pixelRatio:Math.min(1.75,window.devicePixelRatio || 1), renderPaused:true })
      player.controls.enableZoom=false
      player.controls.enablePan=false
      player.controls.enableDamping=false
      player.zoom=.87
      player.loadSkin(mannequin(),{model:'default'})
      viewer.current=player
      player.controls.addEventListener('change',()=>{ if (viewer.current === player && player?.renderPaused) player.render() })
    } catch { setUnavailable(true) }
    return ()=>{ viewer.current=null; player?.dispose() }
  },[])
  useEffect(()=>{
    const p = viewer.current
    if (!p) return
    const radius=p.camera.position.length()
    p.camera.position.set(back?-17:17,7,back?-42:42).setLength(radius)
    p.controls.update()
    p.render()
  },[back])
  useEffect(()=>{
    let live=true
    if (preview === undefined) {
      void window.visual.skins.textures().then(tex=>{
        if (!live) return
        setCurrent({skin:tex.skin || (offline ? mannequinUrl() : 'https://mc-heads.net/skin/'+encodeURIComponent(name)),
          variant:tex.slim ? 'slim':'classic',cape:tex.cape})
      }).catch(()=>{})
    }
    return ()=>{live=false}
  },[name,offline,preview===undefined])

  const skin=preview ?? current?.skin ?? mannequinUrl()
  const model=variant ?? current?.variant ?? 'classic'
  const worn=cape === undefined ? current?.cape : cape
  useEffect(()=>{
    const p=viewer.current
    if (!p) return
    let live=true
    void decodeImage(skin).then(img=>{
      if (!live) return
      p.loadSkin(img,{model:model==='slim'?'slim':'default'})
      p.render()
    }).catch(()=>{ if(live){p.loadSkin(mannequin(),{model:'default'});p.render()} })
    return ()=>{live=false}
  },[skin,model])
  useEffect(()=>{
    const p=viewer.current
    if (!p) return
    let live=true
    p.loadCape(null)
    p.render()
    if (worn) void decodeImage(worn).then(img=>{
      if (!live) return
      // Animated local capes contain vertically stacked frames.
      if (img.height > img.width/2 && img.height % (img.width/2) === 0) {
        const first=tile(img.width,img.width/2)
        first.getContext('2d')!.drawImage(img,0,0)
        p.loadCape(first)
      } else p.loadCape(img)
      p.render()
    }).catch(()=>{})
    return ()=>{live=false}
  },[worn])
  useEffect(()=>{
    const p=viewer.current
    if (!p) return
    p.animation=animate ? new IdleAnimation() : null
    p.renderPaused=paused || !animate
    p.render()
  },[animate,paused])

  return unavailable ? <SkinArt data={skin} model={model} back={back} cape={worn}/>
    : <canvas ref={canvas} aria-label={name}/>
}
