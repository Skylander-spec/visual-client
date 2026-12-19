import { useEffect, useRef, useState } from 'react'
import { SkinViewer, IdleAnimation } from 'skinview3d'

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

export default function SkinView({ name, animate, offline = false, paused = false, preview, variant }: {
  name: string; animate: boolean; offline?: boolean; paused?: boolean; preview?: string; variant?: 'classic'|'slim'
}): JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewer = useRef<SkinViewer | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [texture, setTexture] = useState(() => mannequin())
  useEffect(() => {
    if (!canvas.current) return
    let disposed = false
    const base = mannequin()
    let player: SkinViewer | null = null
    try {
      player = new SkinViewer({ canvas: canvas.current, width: 360, height: 470, pixelRatio: Math.min(1.75, window.devicePixelRatio || 1), renderPaused: true })
      player.controls.enableZoom = false
      player.controls.enablePan = false
      player.controls.enableDamping = false
      player.camera.position.set(17, 7, 42)
      player.zoom = .87
      player.controls.update()
      player.loadSkin(base, {model:'default'})
      player.render()
      viewer.current = player
      player.controls.addEventListener('change', () => { if (!disposed && player?.renderPaused) player.render() })
    } catch { setUnavailable(true) }
    const show = async () => {
      const tex = preview ? { skin: preview, cape: null, slim: false } : await window.visual.skins.textures()
      if (disposed) return
      const skin = tex.skin || (!offline ? 'https://mc-heads.net/skin/' + encodeURIComponent(name) : '')
      if (skin) {
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.src = skin
        try {
          await image.decode()
          if (disposed) return
          player?.loadSkin(image, { model: preview ? variant === 'slim' ? 'slim' : variant === 'classic' ? 'default' : 'auto-detect' : tex.slim ? 'slim' : 'default' })
          const copy = document.createElement('canvas')
          copy.width = copy.height = 64
          copy.getContext('2d')?.drawImage(image, 0, 0, 64, image.height === image.width ? 64 : 32)
          setTexture(copy)
        } catch { /* Offline mannequin remains visible. */ }
      }
      if (!disposed && player) {
        player.render()
        if (tex.cape) {
          const image = new Image()
          image.src = tex.cape
          await image.decode()
          if (!disposed) { player.loadCape(image); player.render() }
        }
      }
    }
    void show().catch(() => {})
    return () => { disposed = true; player?.dispose(); viewer.current = null }
  }, [name, offline, preview, variant])

  useEffect(() => {
    const player = viewer.current
    if (!player) return
    player.animation = animate ? new IdleAnimation() : null
    player.renderPaused = paused || !animate
    player.render()
  }, [animate, paused, name, offline, preview, variant])

  return unavailable ? <FlatPreview texture={texture}/> : <canvas ref={canvas} aria-label={name}/>
}

function FlatPreview({ texture }: { texture: HTMLCanvasElement }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 24, 34)
    ctx.imageSmoothingEnabled = false
    const draw = (sx:number, sy:number, w:number, h:number, x:number, y:number) =>
      ctx.drawImage(texture,sx,sy,w,h,x,y,w,h)
    draw(8,8,8,8,8,1); draw(40,8,8,8,8,1)
    draw(20,20,8,12,8,9); draw(44,20,4,12,4,9); draw(36,52,4,12,16,9)
    draw(4,20,4,12,8,21); draw(20,52,4,12,12,21)
  }, [texture])
  return <canvas className="flat-preview" ref={canvas} width="24" height="34"/>
}
