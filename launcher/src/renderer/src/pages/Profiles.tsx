import { edition, engineName, isNativeEngine } from '../../../shared/engines'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Profile } from '../env'
import { LOADERS } from '../lib/loaders'
import { useT } from '../lib/i18n'
import { errorText } from '../lib/fehler'
import { scenes } from '../lib/appearance'
import { type ProfileSort, type ProfileLoaderFilter, selectLibraryProfiles } from '../lib/profileLibrary'
import Icon from '../components/LauncherIcon'
import { Confirm, Search } from '../components/Controls'
import { LastPlayed, ProfileArt, profileDetails } from '../components/ProfileArt'

type Target = { p: Profile; anchor: HTMLButtonElement }
type LibraryProps = {
  profiles: Profile[]; activeId: string | null; favorites: string[]; busy: boolean
  onFavorite: (id: string) => void; onSelect: (p: Profile) => void; onCreate: () => void
  onChanged: () => Promise<void>; onEdit: (p: Profile) => void; onPlay: (p: Profile) => void; onMods: (id: string) => void
}

const copyTarget = (p: Profile) => engineName(p.engine === 'blood' ? 'horizon' : 'blood')

function Actions({ target, close, onEdit, onMods, onDelete, onCopy, run, busy }: {
  target: Target; close: () => void; onDelete: () => void; onCopy: () => void; busy: boolean
  run: (task: () => Promise<unknown>) => void
} & Pick<LibraryProps, 'onEdit' | 'onMods'>) {
  const { p, anchor } = target
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const rect = anchor.getBoundingClientRect()
  const api = window.visual.profiles
  const [available, setAvailable] = useState(false)
  const native = isNativeEngine(p.engine) && p.mcVersion === '26.3'
  useEffect(() => {
    if (!native) return
    let current = true
    void window.visual.horizon.bloodAvailable().then(ok => { if (current) setAvailable(ok) }).catch(() => {})
    return () => { current = false }
  }, [native])
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.preventDefault(); close(); anchor.focus() }
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('resize', close)
    return () => { window.removeEventListener('keydown', escape); window.removeEventListener('resize', close) }
  }, [anchor, close])
  const below = window.innerHeight - rect.bottom
  const above = rect.top
  const position = below >= 340 || below >= above
    ? { top: rect.bottom + 6, maxHeight: below - 16 } : { bottom: window.innerHeight - rect.top + 6, maxHeight: above - 16 }
  return createPortal(<div className="menu-layer" onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
    <div ref={ref} className="popover actions-menu" style={{...position, left: Math.max(12, rect.right - 235)}}
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close() }}>
      <button disabled={busy} onClick={() => {close(); onEdit(p)}}><Icon name="edit"/>{t('profiles.edit')}</button>
      <button onClick={() => {close(); onMods(p.id)}}><Icon name="mods"/>{t('nav.mods')}</button>
      <button onClick={() => run(() => api.openFolder(p.id))}><Icon name="folder"/>{t('profiles.openFolder')}</button>
      <button onClick={() => run(() => api.openMods(p.id))}><Icon name="folder"/>{t('engine.openMods')}</button>
      <button disabled={busy} onClick={() => run(() => api.duplicate(p.id))}><Icon name="duplicate"/>{t('profiles.duplicate')}</button>
      {native && available && <button className="copy-native" disabled={busy} onClick={onCopy}>
        <ProfileArt profile={{engine:p.engine === 'blood' ? 'horizon' : 'blood', loader:'vanilla'}}/>
        {t('profiles.copyNative', {destination:copyTarget(p)})}
      </button>}
      <button disabled={busy} onClick={() => run(() => api.exportZip(p.id))}><Icon name="download"/>{t('profiles.export')}</button>
      <hr/>
      <button className="danger" disabled={busy} onClick={onDelete}><Icon name="trash"/>{t('common.remove')}</button>
    </div>
  </div>, document.body)
}

export default function Profiles({ profiles, activeId, favorites, busy, onFavorite, onSelect, onCreate, onChanged, onEdit, onPlay, onMods }: LibraryProps) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [loader, setLoader] = useState<ProfileLoaderFilter>('all')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [sort, setSort] = useState<ProfileSort>('favorites')
  const [target, setTarget] = useState<Target | null>(null)
  const [copy, setCopy] = useState<Profile | null>(null)
  const [copying, setCopying] = useState(false)
  const [remove, setRemove] = useState<Profile | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const shown = selectLibraryProfiles(profiles, { query, loader, favoritesOnly, favorites, sort })
  function reset() { setQuery(''); setFavoritesOnly(false); setLoader('all') }
  async function run(task: () => Promise<unknown>) {
    setTarget(null)
    setPending(true)
    setError('')
    try {
      const result = await task()
      if (typeof result === 'string' && result) setError(result)
      await onChanged()
    } catch (e) { setError(errorText(e, t)) }
    finally { setPending(false) }
  }

  return <>
    <div className="page-head">
      <h1>{t('profiles.title')} <small>{profiles.length}</small></h1>
      <button className="btn primary" onClick={onCreate}><Icon name="plus" size={18}/>{t('ui.create')}</button>
    </div>
    {!!profiles.length && <div className="library-toolbar">
      <Search value={query} onChange={setQuery} label={t('ui.searchHint')}/>
      <button className="btn pin" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)}>
        <Icon name="star" size={16}/>{t('ui.favorites')}
      </button>
      <select aria-label={t('ui.filter')} value={loader} onChange={e => setLoader(e.target.value as ProfileLoaderFilter)}>
        <option value="all">{t('ui.filter')}</option><option value="java">Java</option><option value="horizon">Rust</option><option value="blood">Blood</option>
        {LOADERS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}
      </select>
      <select aria-label={t('ui.sort')} value={sort} onChange={e => setSort(e.target.value as ProfileSort)}>
        <option value="favorites">{t('ui.favFirst')}</option><option value="recent">{t('ui.recent')}</option>
        <option value="name">{t('ui.byName')}</option><option value="created">{t('ui.byDate')}</option>
      </select>
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
    {pending && <p className="muted" role="status">{t(copying ? 'profiles.copying' : 'common.loading')}</p>}
    <div className="profile-library">
      {shown.map(p => {
        const favorite = favorites.includes(p.id)
        const native = isNativeEngine(p.engine)
        const banner = p.engine === 'blood' ? scenes[2] : native ? scenes[1] : p.loader === 'vanilla' || p.loader === 'forge' ? scenes[2] : scenes[0]
        return <article className={'profile-card' + (p.id === activeId ? ' selected' : '')} key={p.id}>
          <div className="profile-banner" style={{backgroundImage:'url(' + banner.image + ')'}}>
            <span>{edition(p.engine)}</span>
            <button className="pin icon-btn" aria-pressed={favorite} title={t(favorite ? 'ui.unpin' : 'ui.pin')} onClick={() => onFavorite(p.id)}>
              <Icon name="star" size={17}/>
            </button>
          </div>
          <button className="profile-label" title={p.name + ' · ' + t('ui.choose')} onClick={() => onSelect(p)}>
            <ProfileArt profile={p}/>
            <span className="grow">
              <strong>{p.name}</strong>
              <small>{profileDetails(p)}</small>
            </span>
            {p.id === activeId && <span className="active-mark"><Icon name="check" size={14}/></span>}
          </button>
          <div className="profile-last"><Icon name="clock" size={14}/><LastPlayed profile={p}/>
            {p.group && <span title={p.group}>{p.group}</span>}
          </div>
          <div className="profile-actions">
            <button disabled={busy || pending} className="btn grow" onClick={() => onPlay(p)}><Icon name="play" size={16}/>{t('play.launch')}</button>
            <button disabled={busy || pending} className="icon-btn" title={t('profiles.edit')} onClick={() => onEdit(p)}><Icon name="edit" size={17}/></button>
            <button disabled={pending} className="icon-btn" title={t('common.options')} aria-expanded={target?.p.id === p.id}
              onClick={e => setTarget({ p, anchor: e.currentTarget })}><Icon name="more"/></button>
          </div>
        </article>
      })}
    </div>
    {!shown.length && <div className="empty">
      <Icon name={profiles.length ? 'search' : 'profiles'} size={44}/>
      <h2>{t(profiles.length ? 'profiles.noMatch' : 'ui.first')}</h2>
      {!profiles.length && <p>{t('ui.firstHint')}</p>}
      <button className="btn" onClick={profiles.length ? reset : onCreate}>{t(profiles.length ? 'common.reset' : 'ui.create')}</button>
    </div>}
    {target && <Actions target={target} close={() => setTarget(null)} busy={busy} onEdit={onEdit} onMods={onMods}
      run={run} onCopy={() => { setCopy(target.p); setTarget(null) }} onDelete={() => { setRemove(target.p); setTarget(null) }}/>}
    {copy && <Confirm title={t('profiles.copyNative', {destination:copyTarget(copy)})}
      confirm={t('profiles.copyConfirm')} onClose={() => setCopy(null)} onConfirm={async () => {
        setCopy(null)
        setPending(true)
        setCopying(true)
        setError('')
        try {
          const created = await window.visual.profiles.copyNative(copy.id)
          await onChanged()
          onSelect(created)
        } catch (e) { setError(errorText(e, t)) }
        finally { setCopying(false); setPending(false) }
      }}>{t('profiles.copyHint', {name:copy.name,destination:copyTarget(copy)})}</Confirm>}
    {remove && <Confirm danger title={t('ui.unlist')} confirm={t('common.remove')} onClose={() => setRemove(null)}
      onConfirm={() => {
        setRemove(null)
        void run(async () => {
          await window.visual.profiles.remove(remove.id)
          if (favorites.includes(remove.id)) onFavorite(remove.id)
        })
      }}>{t('ui.unlistHint', { name: remove.name })}</Confirm>}
  </>
}
