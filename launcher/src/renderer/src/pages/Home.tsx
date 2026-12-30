import { isNativeEngine, engineName } from '../../../shared/engines'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { Account, Profile } from '../env'
import { loaderInfo } from '../lib/loaders'
import { useLang, useT } from '../lib/i18n'
import { scenes, type AppearanceProps } from '../lib/appearance'
import { selectLibraryProfiles } from '../lib/profileLibrary'
import type { Start } from '../lib/useGameStart'
import Icon from '../components/LauncherIcon'
import { ProfileArt, profileDetails, LastPlayed } from '../components/ProfileArt'
import Worlds from '../components/Worlds'
import JoinServer from '../components/JoinServer'
import GameTools from '../components/GameTools'
import '../game-tools.css'

const SkinView = lazy(() => import('../components/SkinView'))
const Panorama = lazy(() => import('../components/Panorama'))

export default function Home({
  profiles, favorites, active, onSelect, onEdit, onCreate, onLibrary, account, onSearch,
  onAppearance, appearance, change, busy, start, pause
}: AppearanceProps & {
  profiles: Profile[]
  favorites: string[]
  active: Profile | null
  onSelect: (id: string) => void
  onEdit: (p: Profile) => void
  onCreate: () => void
  onLibrary: () => void
  onSearch: () => void
  onAppearance: () => void
  account: Account
  busy: boolean
  start: Start
  pause: boolean
}): JSX.Element {
  const t = useT()
  const lang = useLang()
  const [worlds, setWorlds] = useState(false)
  const [panel, setPanel] = useState<'tools'|'server'|null>(null)
  useEffect(() => setPanel(null), [active?.id])
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hidden, setHidden] = useState(document.hidden)
  const [panoramaError, setPanoramaError] = useState(false)
  const dock = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left:false, right:false })
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { setReduced(preference.matches); setHidden(document.hidden) }
    preference.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      preference.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  useEffect(() => {
    const el = dock.current
    if (!el) return
    function measure() {
      if (!el) return
      const left = el.scrollLeft > 2
      const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 2
      setEdges(prev => prev.left === left && prev.right === right ? prev : {left,right})
    }
    const observer = new ResizeObserver(() => {
      el.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
      measure()
    })
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    el.addEventListener('scroll',measure)
    return () => { observer.disconnect(); el.removeEventListener('scroll',measure) }
  }, [active?.id, profiles, favorites])
  function moveDock(direction: number) {
    const el = dock.current
    if (!el || el.children.length < 2) return
    const step = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left
    el.scrollBy({left:step * direction,behavior: reduced ? 'instant' : 'smooth'})
  }
  useEffect(() => setPanoramaError(false), [appearance.scene])

  const ordered = selectLibraryProfiles(profiles, { query:'', favorites, sort:'favorites', loader:'all', favoritesOnly:false })
  const scene = scenes.find(s => s.id === appearance.scene) ?? scenes[0]
  const paused = pause || worlds || !!panel || hidden
  const moving = appearance.motion && !paused && !reduced
  const native = isNativeEngine(active?.engine)
  const memory = active ? (active.ramMb ? active.ramMb / 1024 : active.ramGb) : 0
  return <section className={'play-home' + (!active ? ' first-play' : '')}>
    <div className="hero">
      <div className="hero-scene" key={scene.id} data-motion={moving}
        style={{backgroundImage: 'url(' + (scene.image || scenes[0].image) + ')'}}/>
      {scene.id === 'panorama' && <Suspense fallback={null}><Panorama animated={moving} onError={() => setPanoramaError(true)} /></Suspense>}
      <div className="hero-shade" />
      {scene.id === 'sakura' && <div className="fireflies" data-motion={moving} aria-hidden="true">
        {Array.from({ length: 10 }, (_, n) => <i key={n} style={{left: (6 + n * 37 % 86) + '%', top: (35 + n * 43 % 56) + '%',
          animationDelay: '-' + (n * 1.78) + 's', animationDuration: (6 + n % 6) + 's'}}/>)}
      </div>}
      {active && <button className="glass-control tools-open" onClick={()=>setPanel('tools')} disabled={busy}
        aria-label={t('tools.more')} title={t('tools.more')}>
        <Icon name="keyboard" size={18}/>{t('tools.title')}
        {native && <kbd>{t('tools.key')}</kbd>}
      </button>}
      <div className="scene-tools">
        <button className="glass-control" onClick={onAppearance} title={t('ui.background')} aria-label={t('ui.background')}>
          <Icon name="landscape" size={17}/>{t(panoramaError ? 'ui.sakura' : scene.label)}<Icon name="down" size={14}/>
        </button>
        {!reduced && <button className="glass-control" aria-pressed={appearance.motion} title={t('ui.motion')}
          onClick={() => change({motion:!appearance.motion})}>
          {appearance.motion ? <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path stroke="currentColor" strokeWidth="2.5" d="M5 3v10M11 3v10"/></svg>
            : <Icon name="play" size={15}/>}
        </button>}
      </div>
      {panoramaError && <p role="status" className="scene-note">{t('ui.panoramaFallback')}</p>}
      {appearance.avatar && <div className="hero-player">
        <div className="player-tag">{account.name}</div>
        <div className="player-model" title={t('ui.rotation')}>
          <Suspense fallback={null}>
            <SkinView key={account.id} name={account.name} offline={account.type === 'offline'}
              animate={appearance.animatedSkin && !reduced} paused={paused}/>
          </Suspense>
        </div>
      </div>}
      <div className="hero-copy" key={active?.id}>
        <div className="hero-edition">
          <span className="edition-mark"/>{active ? (native ? 'Visual ' + engineName(active.engine) : 'Minecraft Java') : 'Visual Client'}
          {active?.engine === 'blood' && <span className="beta">Beta</span>}
        </div>
        <h1 className={(active?.name.length || 0) > 18 ? 'long-name' : ''} title={active?.name}>{active?.name ?? t('ui.first')}</h1>
        {active ? <div className="hero-meta">
          <span><Icon name="world" size={17}/>{active.mcVersion}</span>
          {!native && <span><Icon name="layers" size={16}/>{loaderInfo(active.loader).label}</span>}
          {!native && <span><Icon name="cpu" size={16}/>{memory.toLocaleString(lang, { maximumFractionDigits: 1 })} GB</span>}
          {active.lastPlayed && <span><Icon name="clock" size={16}/><LastPlayed profile={active}/></span>}
        </div> : <p className="first-hint">{t('ui.firstHint')}</p>}
        <div className="hero-actions">
          <button className="play-cta" disabled={busy} onClick={() => active ? start(active) : onCreate()}>
            {busy ? <i className="spinner"/> : <Icon name={active ? 'play' : 'plus'} size={23}/>}
            {t(busy ? 'play.starting' : active ? 'play.launch' : 'ui.create')}
          </button>
          {active && <>
            <button className="glass-control" disabled={busy} onClick={() => native ? setPanel('server') : setWorlds(true)}>
              <Icon name="globe" size={19}/>{t(native ? 'join.short' : 'ui.worlds')}
            </button>
            <button className="glass-control icon-only" title={t('profiles.edit')} disabled={busy} onClick={() => onEdit(active)}>
              <Icon name="tweaks" size={20}/>
            </button>
          </>}
        </div>
      </div>
    </div>
    {!!active && <section className="dock">
      <div className="dock-head">
        <h2>{t('ui.quick')}</h2>
        <button className="keyboard-hint" onClick={onSearch} title={t('ui.search')}><kbd>{window.visual.platform === 'darwin' ? '⌘' : 'Ctrl'} K</kbd></button>
        <div className="grow"/>
        {(edges.left || edges.right) && <div className="dock-arrows">
          <button title={t('ui.previousProfiles')} disabled={!edges.left} onClick={() => moveDock(-1)}><Icon name="chevron" size={16}/></button>
          <button title={t('ui.nextProfiles')} disabled={!edges.right} onClick={() => moveDock(1)}><Icon name="chevron" size={16}/></button>
        </div>}
        <button className="library-link" onClick={onLibrary}>{t('ui.all')}<Icon name="arrow" size={17}/></button>
      </div>
      <div className="dock-body">
        <div className="dock-scroll" ref={dock}
          onWheel={e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) moveDock(Math.sign(e.deltaY)) }}>
          {ordered.map(p => <button key={p.id} className="dock-profile" title={p.name} aria-pressed={active.id === p.id} onClick={() => onSelect(p.id)}>
            <ProfileArt profile={p}/>
            <span className="grow"><b>{p.name}</b><small>{profileDetails(p)}</small></span>
            {active.id === p.id ? <span className="active-mark"><Icon name="check" size={14}/></span>
              : favorites.includes(p.id) && <Icon name="star" size={15}/>}
          </button>)}
        </div>
        <button className="dock-new" title={t('ui.create')} onClick={onCreate}><Icon name="plus" size={21}/>{profiles.length <= 2 && t('ui.create')}</button>
      </div>
    </section>}
    {panel==='tools' && active && <GameTools profile={active} onClose={()=>setPanel(null)}/>}
    {panel==='server' && active && native && <JoinServer profile={active} account={account} onClose={()=>setPanel(null)}
      busy={busy} onJoin={address=>{ setPanel(null); start(active,undefined,false,address) }}
      onPrepare={()=>{ setPanel(null); start(active,undefined,true) }}/>}
    {worlds && active && !native && <Worlds busy={busy} profile={active} onClose={() => setWorlds(false)}
      onStart={id => { setWorlds(false); start(active, id) }}/>}
  </section>
}
