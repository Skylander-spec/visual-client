import { useEffect, useMemo, useState } from 'react'
import type { CosmeticFile } from '../env'
import { generateCape, generateAnimatedCape, STYLES, type CapeStyle } from '../lib/capeGen'
import { Confirm, useDismiss } from '../components/Controls'
import Icon from '../components/LauncherIcon'
import { useT, useLang } from '../lib/i18n'
import { errorText } from '../lib/fehler'

/** Eingebaute Cape-Designs — werden clientseitig als 64x32-PNG gerendert. */
const PRESETS: { name: string; draw: (ctx: CanvasRenderingContext2D) => void }[] = [
  {
    name: 'Visual Teal',
    draw: (ctx) => {
      grad(ctx, '#0a1514', '#14b8a6')
      vStripe(ctx, '#2dd4bf')
    }
  },
  {
    name: 'Nachthimmel',
    draw: (ctx) => {
      grad(ctx, '#050514', '#1e1b4b')
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = i % 3 ? '#e2e8f0' : '#a5b4fc'
        ctx.fillRect(Math.floor(Math.random() * 64), Math.floor(Math.random() * 32), 1, 1)
      }
    }
  },
  {
    name: 'Blutmond',
    draw: (ctx) => {
      grad(ctx, '#180505', '#7f1d1d')
      ctx.fillStyle = '#ef4444'
      ctx.beginPath()
      ctx.arc(16, 12, 5, 0, Math.PI * 2)
      ctx.fill()
    }
  },
  {
    name: 'Sakura',
    draw: (ctx) => {
      grad(ctx, '#1c0f14', '#4c1d34')
      for (let i = 0; i < 25; i++) {
        ctx.fillStyle = i % 2 ? '#f9a8d4' : '#fbcfe8'
        ctx.fillRect(Math.floor(Math.random() * 64), Math.floor(Math.random() * 32), 1, 1)
      }
    }
  },
  {
    name: 'Gold',
    draw: (ctx) => {
      grad(ctx, '#1a1205', '#a16207')
      vStripe(ctx, '#facc15')
    }
  },
  {
    name: 'Schwarz',
    draw: (ctx) => {
      grad(ctx, '#000000', '#18181b')
    }
  }
]

function grad(ctx: CanvasRenderingContext2D, a: string, b: string): void {
  const g = ctx.createLinearGradient(0, 0, 0, 32)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 32)
}

function vStripe(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(14, 1, 2, 30)
}

function renderPreset(draw: (ctx: CanvasRenderingContext2D) => void): string {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 32
  draw(c.getContext('2d')!)
  return c.toDataURL('image/png')
}

/** Cape-Vorschau: der sichtbare Rückenteil (1,1 bis 11,17 im 64x32-Layout). */
function CapePreview({ dataUrl }: { dataUrl: string }): JSX.Element {
  return (
    <div
      style={{
        width: 80,
        height: 128,
        borderRadius: 8,
        border: '1px solid var(--border-hi)',
        backgroundImage: `url(${dataUrl})`,
        backgroundPosition: '-8px -8px',
        backgroundSize: '512px 256px',
        imageRendering: 'pixelated'
      }}
    />
  )
}

export default function Capes(): JSX.Element {
  const t = useT()
  const [capes, setCapes] = useState<CosmeticFile[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [genText, setGenText] = useState('')
  const [genStyle, setGenStyle] = useState<CapeStyle>('Verlauf')
  const [genSeed, setGenSeed] = useState(1)

  // Vorschau neu rechnen, sobald sich Text, Stil oder Zufallszahl ändern
  const genPreview = useMemo(
    () => generateCape(genText, genStyle, genSeed),
    [genText, genStyle, genSeed]
  )


  const [remove, setRemove] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const menu = useDismiss(open, () => setOpen(false))
  const names = {
    de: STYLES,
    en: ['Gradient','Stars','Stripes','Fire','Mist','Geometry','Aurora','Rain'],
    ru: ['Градиент','Звёзды','Полосы','Пламя','Туман','Геометрия','Сияние','Дождь']
  }[useLang()]
  const reload = () => {
    void Promise.all([window.visual.capes.list(),window.visual.capes.active()]).then(([list, current]) => {
      setCapes(list)
      setActive(current)
    }).catch(e => setError(errorText(e,t)))
  }
  useEffect(reload, [])
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setMsg('')
    try { await action(); reload() } catch(e) { setError(errorText(e,t)) }
    finally { setBusy(false) }
  }
  function saveGenerated(animated: boolean) {
    return run(async () => {
      const base = (genText.trim() || names[STYLES.indexOf(genStyle)]).slice(0,30)
      const png = animated ? generateAnimatedCape(genText, genStyle, genSeed) : genPreview
      const name = await window.visual.capes.savePreset(base + ' ' + genSeed + (animated ? ' ✦' : ''), png)
      setMsg(t(animated ? 'capes.createdAnimated' : 'capes.created', { name }))
    })
  }
  function commitRename(oldName: string) {
    const newName = draft.trim()
    setRenaming(null)
    if (newName && newName !== oldName) void run(async () => { await window.visual.capes.rename(oldName, newName) })
  }
  /**
   * Beliebiges Bild in eine gültige 64x32-Cape-Textur rechnen: Motiv passgenau
   * (Cover-Fit) auf den sichtbaren Rückenteil, Ränder aus den Kantenpixeln
   * gezogen und die Innenseite abgedunkelt — sonst sieht man beim Laufen
   * durchsichtige Nähte.
   */
  async function importImage(file: File): Promise<void> {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error(t('capes.readFailed')))
        img.src = url
      })

      // HD: gleiches Layout, nur 8x so groß. Unser Cape-Renderer im Mod nutzt
      // proportionale UVs, dadurch bleibt das Motiv scharf statt 10x16-Brei.
      const K = 8
      const c = document.createElement('canvas')
      c.width = 64 * K
      c.height = 32 * K
      const ctx = c.getContext('2d')!

      // Ausschnitt mittig auf das Seitenverhältnis des Capes (10:16) bringen
      const ratio = 10 / 16
      let sw = img.width
      let sh = img.height
      let sx = 0
      let sy = 0
      if (img.width / img.height > ratio) {
        sw = img.height * ratio
        sx = (img.width - sw) / 2
      } else {
        sh = img.width / ratio
        sy = (img.height - sh) / 2
      }

      ctx.drawImage(img, sx, sy, sw, sh, 1 * K, 1 * K, 10 * K, 16 * K) // Rückseite (sichtbar)
      // Kanten aus den Randpixeln ziehen
      ctx.drawImage(c, 1 * K, 1 * K, 10 * K, K, 1 * K, 0, 10 * K, K)
      ctx.drawImage(c, 1 * K, 16 * K, 10 * K, K, 1 * K, 17 * K, 10 * K, K)
      ctx.drawImage(c, 1 * K, 1 * K, K, 16 * K, 0, 1 * K, K, 16 * K)
      ctx.drawImage(c, 10 * K, 1 * K, K, 16 * K, 11 * K, 1 * K, K, 16 * K)
      // Innenseite: gleiches Motiv, abgedunkelt
      ctx.drawImage(img, sx, sy, sw, sh, 12 * K, 1 * K, 10 * K, 16 * K)
      ctx.fillStyle = 'rgba(0,0,0,0.45)'
      ctx.fillRect(12 * K, 1 * K, 10 * K, 16 * K)

      const name = file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 32) || 'Cape'
      const saved = await window.visual.capes.savePreset(name, c.toDataURL('image/png'))
      setMsg(t('capes.imported', { name:saved }))
    } catch (e) {
      setError(errorText(e, t))
    } finally {
      URL.revokeObjectURL(url)
    }
  }


  function ensurePresets() {
    return run(async () => {
      for (const p of PRESETS) {
        if (!capes.some(c => c.name === p.name)) await window.visual.capes.savePreset(p.name, renderPreset(p.draw))
      }
      setMsg(t('capes.presetsAdded'))
    })
  }
  function activate(name: string | null) {
    return run(async () => {
      await window.visual.capes.setActive(name)
      setMsg(name ? t('looks.active', {name}) : t('capes.deactivated'))
    })
  }
  const sources = [
    [t('capes.nameMc'),'https://namemc.com/capes'],
    [t('capes.imageSearch'),'https://www.google.com/search?q=minecraft+cape+texture+64x32+png&tbm=isch'],
    ['OptiFine · ' + t('capes.templates') + ' ↗','https://www.google.com/search?q=minecraft+optifine+cape+64x32+download&tbm=isch']
  ]
  return <>
    <div className="row cape-tools">
      <h2 className="grow">{t('capes.title')} <small>{capes.length}</small></h2>
      <div className="searchdrop" ref={menu}>
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="search" size={16}/>{t('capes.search')}</button>
        {open && <div className="popover actions-menu searchmenu">
          {sources.map(([label,url]) => <button key={url} onClick={() => {setOpen(false); window.visual.openExternal(url)}}>{label}</button>)}
        </div>}
      </div>
      <button className="btn" onClick={ensurePresets} disabled={busy}>{t('capes.templates')}</button>
      <button className="btn" disabled={busy} onClick={() => run(async () => {await window.visual.capes.add(t('capes.pickFile'))})}>
        <Icon name="upload" size={16}/>{t('capes.upload')}
      </button>
      <label className="btn primary">
        <Icon name="landscape" size={16}/>{t('capes.imageAsCape')}
        <input type="file" accept="image/*" disabled={busy} onChange={e => {
          const file = e.target.files?.[0]
          if (file) void run(() => importImage(file))
          e.target.value = ''
        }}/>
      </label>
    </div>
    {msg && <p role="status" className="ok">{msg}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {active && <div className="row active-cape">
      <span className="badge">{t('capes.active')} · {active}</span>
      <button className="btn ghost" disabled={busy} onClick={() => activate(null)}>{t('capes.deactivate')}</button>
    </div>}
    <div className="capegen">
      <CapePreview dataUrl={genPreview}/>
      <div className="capegen-form">
        <h3>{t('capes.generate')}</h3>
        <p className="muted">{t('capes.genDesc')}</p>
        <div className="row">
          <input className="grow" placeholder={t('capes.keywords')} aria-label={t('capes.keywords')} maxLength={70} value={genText} onChange={e => setGenText(e.target.value)}/>
          <select aria-label={t('capes.generate')} value={genStyle} onChange={e => setGenStyle(e.target.value as CapeStyle)}>
            {STYLES.map((s,i) => <option key={s} value={s}>{names[i]}</option>)}
          </select>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setGenSeed(Math.floor(Math.random()*99999))}><Icon name="refresh" size={16}/>{t('capes.roll')}</button>
          <div className="grow"/>
          <button className="btn" disabled={busy} onClick={() => saveGenerated(false)}>{t('common.save')}</button>
          <button className="btn primary" disabled={busy} onClick={() => saveGenerated(true)}><Icon name="sparkles" size={16}/>{t('capes.animated')}</button>
        </div>
      </div>
    </div>
    <div className="cards">
      {capes.map(c => <div key={c.name} className={'pcard' + (active === c.name ? ' selected' : '')}>
        <CapePreview dataUrl={c.dataUrl}/>
        {renaming === c.name ? <input autoFocus className="full" value={draft} aria-label={t('looks.rename')} maxLength={40}
          onChange={e => setDraft(e.target.value)} onBlur={() => commitRename(c.name)}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') setRenaming(null)
          }}/> : <button className="pname" title={t('capes.clickRename')} disabled={busy}
          onClick={() => { setRenaming(c.name); setDraft(c.name) }}>
          <span>{c.name}</span><Icon name="edit" size={14}/>
        </button>}
        <div className="row full">
          <button className={'btn grow ' + (active === c.name ? 'primary' : '')} disabled={busy}
            onClick={() => activate(active === c.name ? null : c.name)}>
            {active === c.name && <Icon name="check" size={15}/>}{t(active === c.name ? 'capes.active' : 'capes.apply')}
          </button>
          <button className="icon-btn danger" title={t('common.delete')} disabled={busy} onClick={() => setRemove(c.name)}><Icon name="trash" size={17}/></button>
        </div>
      </div>)}
      {!capes.length && <button className="pcard newcard" disabled={busy} onClick={ensurePresets}>
        <Icon name="plus"/>{t('capes.loadPresets', { kind: t('capes.templates') })}
      </button>}
    </div>
    {remove && <Confirm danger title={t('common.delete')} confirm={t('common.delete')}
      onConfirm={() => { setRemove(''); void run(() => window.visual.capes.remove(remove)) }} onClose={() => setRemove('')}>
      {t('looks.remove',{name:remove})}
    </Confirm>}
  </>
}
