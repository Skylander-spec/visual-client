import { useEffect, useRef, useState } from 'react'
import type { Account, CosmeticFile } from '../env'
import { useT } from '../lib/i18n'
import { errorText } from '../lib/fehler'
import SkinView from '../components/SkinView'
import { Confirm, useDismiss } from '../components/Controls'
import Icon from '../components/LauncherIcon'
import Modal from '../components/Modal'
import { scenes } from '../lib/appearance'

const SKIN_SITES = [
  { label: 'NameMC', url: 'https://namemc.com/minecraft-skins' },
  { label: 'MinecraftSkins', url: 'https://www.minecraftskins.com/' },
  { label: 'Planet MC', url: 'https://www.planetminecraft.com/skins/' }
]

function Portrait({ data }: { data: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const ctx = ref.current?.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0,0,8,8)
      const unit = img.width / 64
      for (const x of [8,40]) ctx.drawImage(img,x*unit,8*unit,8*unit,8*unit,0,0,8,8)
    }
    img.src = data
    return () => { img.onload = null }
  }, [data])
  return <canvas ref={ref} width={8} height={8}/>
}

export default function Skins({ account, animate }: { account: Account; animate: boolean }): JSX.Element {
  const t = useT()
  const api = window.visual.skins
  const [skins, setSkins] = useState<CosmeticFile[]>([])
  const [name, setName] = useState('')
  const [variant, setVariant] = useState<'classic'|'slim'>('classic')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<'delete'|'rename'|null>(null)
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(false)
  const menu = useDismiss(open, () => setOpen(false))
  const chosen = skins.find(s => s.name === name)
  const offline = account.type !== 'microsoft'
  function select(next: string) { setName(next); setErr(''); setMsg('') }
  const reload = async () => setSkins(await api.list())
  useEffect(() => { void reload().catch(e => setErr(errorText(e,t))) }, [])
  async function run(action: 'add'|'rename'|'delete'|'apply') {
    if (busy) return
    setBusy(true)
    setErr('')
    setMsg('')
    setDialog(null)
    try {
      if (action === 'apply') {
        if (chosen && !offline) {
          await api.apply(chosen.name, variant)
          setMsg(t('looks.skinSaved',{name}))
        }
        return
      }
      if (action === 'add') {
        const added = await api.add(t('skins.pickFile'))
        if (!added) return
        select(added.name)
        setMsg(t('skins.added',{name:added.name}))
      } else if (chosen) {
        if (action === 'delete') { await api.remove(name); select('') }
        if (action === 'rename') select(await api.rename(name,draft.trim()))
      }
      await reload()
    } catch (e) { setErr(errorText(e,t)) }
    finally { setBusy(false) }
  }
  const duplicate = skins.some(s => s.name !== name && s.name.toLowerCase() === draft.trim().toLowerCase())
  return <>
    <header className="page-head">
      <h1 className="grow">{t('skins.title')} <small>{skins.length}</small></h1>
      <div className="searchdrop" ref={menu}>
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="search" size={16}/>{t('skins.search')}</button>
        {open && <div className="popover actions-menu searchmenu">
          {SKIN_SITES.map(s => <button key={s.url} onClick={() => {setOpen(false); window.visual.openExternal(s.url)}}>
            {t('skins.openSite', { name: s.label })}
          </button>)}
        </div>}
      </div>
      <button className="btn primary" disabled={busy} onClick={() => run('add')}><Icon name="upload" size={17}/>{t('skins.import')}</button>
    </header>
    <div className="skin-layout">
      <section className="skin-preview" style={{ backgroundImage:'url(' + scenes[0].image + ')' }}>
        <div className="skin-spotlight">
          <SkinView name={account.name} offline={offline} animate={animate} paused={!!dialog} preview={chosen?.dataUrl} variant={variant}/>
        </div>
        <div className="skin-caption"><span>{t('looks.preview')}</span><strong>{chosen?.name || account.name}</strong></div>
      </section>
      <section className="skin-collection">
        {msg && <div className="ok" role="status">{msg}</div>}
        {err && <div className="error" role="alert">{err}</div>}
        {offline && <div className="muted">{t('looks.offline')}</div>}
        {!skins.length && <div className="empty">
          <Icon name="skin" size={40}/><p>{t('looks.import')}</p>
          <button className="btn" disabled={busy} onClick={() => run('add')}><Icon name="plus" size={17}/>{t('skins.importHint')}</button>
        </div>}
        {!!skins.length && <div className="skin-list">
          {skins.map(s => <button key={s.name} title={s.name} disabled={busy} aria-pressed={name === s.name} onClick={() => select(s.name)}>
            <Portrait data={s.dataUrl}/><span className="grow">{s.name}</span>
            {name === s.name && <Icon name="check" size={16}/>}
          </button>)}
        </div>}
        {chosen && <div className="card skin-edit">
          <div className="row">
            <h3 className="grow">{chosen.name}</h3>
            <button className="icon-btn" title={t('looks.rename')} disabled={busy} onClick={() => {setDraft(name); setDialog('rename')}}><Icon name="edit" size={17}/></button>
            <button className="icon-btn danger" title={t('common.delete')} disabled={busy} onClick={() => setDialog('delete')}><Icon name="trash" size={17}/></button>
          </div>
          <div className="row">
            <span className="muted">{t('looks.variant')}</span>
            <div className="option-row grow">{(['classic','slim'] as const).map(v =>
              <button key={v} disabled={busy} aria-pressed={variant === v} onClick={() => setVariant(v)}>{t('skins.'+v)}</button>)}</div>
            <button className="btn primary" disabled={busy || offline} onClick={() => run('apply')}>{busy ? t('common.loading') : t('looks.apply')}</button>
          </div>
        </div>}
      </section>
    </div>
    {dialog === 'delete' && <Confirm danger title={t('common.delete')} confirm={t('common.delete')} onConfirm={() => run('delete')} onClose={() => setDialog(null)}>
      {t('looks.remove',{name})}
    </Confirm>}
    {dialog === 'rename' && <Modal title={t('looks.rename')} width={410} onClose={() => setDialog(null)} footer={<>
      <button className="btn" onClick={() => setDialog(null)}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={!draft.trim() || duplicate} onClick={() => run('rename')}>{t('common.save')}</button>
    </>}>
      <input className="full" aria-label={t('looks.rename')} data-initial-focus maxLength={40} value={draft} onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && draft.trim() && !duplicate) void run('rename') }}/>
      {duplicate && <p className="error">{t('looks.used')}</p>}
    </Modal>}
  </>
}
