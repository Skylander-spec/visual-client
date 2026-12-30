import type { HubState } from '../../shared/friends'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { Account, Profile } from './env'
import { LangContext, getLang, langChosen, Lang, translate } from './lib/i18n'
import { applyAppearance, loadAppearance, type Appearance } from './lib/appearance'
import { previewPanorama } from './lib/gameAppearance'
import { readProfileFavorites, writeProfileFavorites, selectLibraryProfiles } from './lib/profileLibrary'
import { useGameStart } from './lib/useGameStart'
import { directUpdate, type DirectUpdateView } from './lib/directUpdate'
import DirectUpdateDialog from './components/DirectUpdateDialog'
import Titlebar from './components/Titlebar'
import Navigation, { type Page, NAV } from './components/Sidebar'
import Icon from './components/LauncherIcon'
import Login from './pages/Login'
import LanguagePicker from './components/LanguagePicker'
import Home from './pages/Home'

const FriendHub = lazy(() => import('./pages/FriendHub'))
const Profiles = lazy(() => import('./pages/Profiles'))
const Mods = lazy(() => import('./pages/Mods'))
const Skins = lazy(() => import('./pages/Skins'))
const Cosmetics = lazy(() => import('./pages/ClientCosmetics'))
const SettingsModal = lazy(() => import('./components/SettingsModal'))
const ProfileSettings = lazy(() => import('./components/ProfileSettings'))
const UpdateDialog = lazy(() => import('./components/SettingsModal').then(m => ({ default: m.UpdateDialog })))
const QuickSearch = lazy(() => import('./components/QuickSearch'))
const currentKey = 'visual.activeProfile'

export default function App(): JSX.Element {
  const [account, setAccount] = useState<Account | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [boot, setBoot] = useState<'pending' | 'ready' | 'failed'>('pending')
  const [page, setPage] = useState<Page>('home')
  const [hub, setHub] = useState<HubState>()
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem(currentKey))
  const [favorites, setFavorites] = useState(() => readProfileFavorites())
  const [modal, setModal] = useState<'updates' | 'settings' | 'appearance' | 'search' | 'new' | Profile | null>(null)
  const [lang, setLangState] = useState<Lang>(getLang())
  const [chosen, setChosen] = useState(langChosen())
  const [update, setUpdate] = useState<string | null>(null)
  const [updateView, setUpdateView] = useState<DirectUpdateView>({ stage: 'checking' })
  const [updated, setUpdated] = useState(false)
  const [interrupted, setInterrupted] = useState<string | null>(null)
  const [version, setVersion] = useState('')
  const [appearance, setAppearance] = useState(loadAppearance)
  const [modsRequest, setModsRequest] = useState<{ tab: 'browse' | 'installed'; n: number }>({ tab: 'installed', n: 0 })
  const scroll = useRef<HTMLElement>(null)
  const t = (key: string, vars?: Record<string, string | number>) => translate(lang, key, vars)
  const reloadProfiles = useCallback(async () => {
    const list = await window.visual.profiles.list()
    setProfiles(list)
    setActiveId(cur => cur && list.some(p => p.id === cur) ? cur :
      selectLibraryProfiles(list, { query: '', loader: 'all', favoritesOnly: false, favorites: [], sort: 'recent' })[0]?.id ?? null)
  }, [])
  const { start, activity, busy: gameBusy, instances, dismiss } = useGameStart(lang, reloadProfiles)
  const gameActive = useRef(false)
  gameActive.current = gameBusy || instances > 0
  const [updater] = useState(() => directUpdate(window.visual.update, setUpdateView, setUpdate, () => gameActive.current))
  const preparingUpdate = updateView.stage === 'preparing'
  const busy = gameBusy || preparingUpdate
  useEffect(()=>{
    if (!account || !chosen) { setHub(undefined);return }
    let live=true,changed=false
    const off=window.visual.friends.onChanged(s=>{changed=true;setHub(s)})
    void window.visual.friends.get().then(s=>{if(live && !changed)setHub(s)})
      .catch(()=>{if(live)setHub({status:'locked',relay:false,mode:'lan',contacts:[],error:'helper'})})
    return ()=>{live=false;off()}
  },[account?.id,chosen,page==='friends'])
  const notices=(hub?.pending?1:0)+(hub?.contacts.filter(c=>c.offer && hub.game?.id!==c.id).length??0)
  const reloadAccounts = useCallback(async () => {
    const [active, list] = await Promise.all([window.visual.auth.get(), window.visual.auth.list()])
    setAccount(active)
    setAccounts(list)
  }, [])
  const init = useCallback(async () => {
    setBoot('pending')
    try {
      await Promise.all([reloadAccounts(), reloadProfiles()])
      setBoot('ready')
    } catch { setBoot('failed') }
  }, [reloadProfiles, reloadAccounts])

  useEffect(() => {
    void init()
    void window.visual.appVersion().then(setVersion)
    void window.visual.update.state().then(state => {
      if (state.newer) setUpdate(state.version)
      if (state.justUpdated) setUpdated(true)
      else if (state.timedOut) setInterrupted(state.timedOut)
    })
    return window.visual.update.onAvailable(info => setUpdate(info.version))
  }, [init])
  useEffect(() => () => { updater.cancel() }, [updater])
  useEffect(() => {
    if (!updated) return
    const id = setTimeout(() => setUpdated(false), 6500)
    return () => clearTimeout(id)
  }, [updated])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  useEffect(() => { scroll.current?.scrollTo(0, 0) }, [page])
  useEffect(() => {
    if (boot !== 'ready') return
    if (activeId) localStorage.setItem(currentKey, activeId)
    else localStorage.removeItem(currentKey)
  }, [activeId, boot])
  useEffect(() => { applyAppearance(appearance) }, [appearance])
  useEffect(() => {
    if (appearance.scene !== 'panorama') return
    // Prepare the selected panorama off the UI thread, even on a busy first launch.
    void previewPanorama()
  }, [appearance.scene])
  function change(values: Partial<Appearance>) { setAppearance(prev => ({ ...prev, ...values })) }
  function changeLang(l: Lang) { localStorage.setItem('lang', l); setLangState(l) }
  function navigate(next: Page, tab: 'installed' | 'browse' = 'browse') {
    if (next === 'mods') setModsRequest(r => ({ tab, n: r.n + 1 }))
    setPage(next)
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!chosen || !account || document.querySelector('[aria-modal="true"]') || event.altKey || !(event.ctrlKey || event.metaKey)) return
      const k = event.key.toLowerCase()
      if (k === 'k') setModal('search')
      else if (k === ',') setModal('settings')
      else if (k === 'n') setModal('new')
      else if (/^[1-6]$/.test(k)) navigate(NAV[Number(k) - 1].id)
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [chosen, account])

  const active = profiles.find(p => p.id === activeId) ?? null
  const windows = window.visual.platform === 'win32'
  const loggedIn = boot === 'ready' && chosen && !!account
  const close = () => {
    if (modal === 'updates' && !updater.cancel()) return
    setModal(null)
  }
  function openUpdate(readyVersion?: string) {
    setInterrupted(null)
    setModal('updates')
    if (windows) void updater.start(readyVersion)
  }
  const create = () => setModal('new')
  function select(id: string) {
    setActiveId(id)
    if (activity?.done && activity.id !== id) dismiss()
  }
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter(f => f !== id) : [...favorites, id]
    writeProfileFavorites(next)
    setFavorites(next)
  }
  const motionPaused = instances > 0 && appearance.pauseInGame
  const loading = <div role="status" className="loading-view"><i className="spinner"/>{t('common.loading')}</div>
  return <LangContext.Provider value={lang}>
    <div className="app">
      {loggedIn ? <Titlebar updates={() => openUpdate()} available={!!update} version={version} account={account} accounts={accounts} instances={instances}
        onHome={() => navigate('home')} refresh={reloadAccounts} settings={() => setModal('settings')} search={() => setModal('search')}>
        <Navigation page={page} onNavigate={navigate} notices={notices}/>
      </Titlebar> : <Titlebar updates={() => openUpdate()} available={!!update} version={version}/>}
      {updated && version && !activity && <div className="job" role="status">
        <Icon name="check" size={20}/><b className="grow">{t('update.success', {version})}</b>
        <button className="icon-btn" aria-label={t('common.close')} onClick={() => setUpdated(false)}><Icon name="close"/></button>
      </div>}
      {interrupted && !activity && <div className="job failed" role="alert">
        <p className="grow">{t('update.locked', {version: interrupted})}</p>
        <button className="btn" onClick={() => openUpdate()}>{t('ui.retry')}</button>
        <button className="icon-btn" aria-label={t('common.close')} onClick={() => setInterrupted(null)}><Icon name="close"/></button>
      </div>}
      {update && <div className="updatebar">
        <Icon name="download" size={17}/><span className="grow">{t('update.available')} · <b>v{update}</b></span>
        <button className="btn ghost" disabled={preparingUpdate} onClick={() => { void window.visual.update.onQuit(false); setUpdate(null) }}>{t('update.later')}</button>
        {windows && <button className="btn" disabled={preparingUpdate} onClick={() => { void window.visual.update.onQuit(true); setUpdate(null) }}>{t("update.onClose")}</button>}
        <button className="btn primary" disabled={busy} onClick={() => windows ? openUpdate(update) : void window.visual.update.apply().catch(() => openUpdate())}>{t(preparingUpdate ? "ui.preparingUpdate" : windows ? 'update.install' : 'ui.getInstaller')}</button>
      </div>}
      {modal === "updates" && (windows ?
        <DirectUpdateDialog view={updateView} version={version} busy={gameActive.current} close={close} retry={() => openUpdate()}/> :
        <Suspense fallback={null}><UpdateDialog close={close} busy={busy}/></Suspense>)}
      {boot === 'pending' ? loading : boot === 'failed' ?
        <div className="loading-view">{t('ui.bootError')}<button className="btn" onClick={init}>{t('ui.retry')}</button></div>
        : !chosen ? <LanguagePicker onPick={l => { changeLang(l); setChosen(true) }}/>
        : !account ? <Login onLogin={reloadAccounts} onBack={() => setChosen(false)}/>
        : <>
          <main ref={scroll} className={'content page-' + page}>
            <Suspense fallback={loading}>
              <div key={page} className="pagefade">
                {page === 'home' ? <Home profiles={profiles} favorites={favorites} active={active} account={account}
                  onSelect={select} onEdit={p => setModal(p)} onCreate={create} onLibrary={() => navigate('profiles')}
                  onAppearance={() => setModal('appearance')} onSearch={() => setModal('search')}
                  appearance={appearance} change={change} busy={busy} start={start} pause={motionPaused || !!modal}/>
                : page === 'friends' ? <FriendHub key={account.id} state={hub} active={active} profiles={profiles}
                    start={start} busy={busy} onCreate={create} onEdit={p=>setModal(p)} onSelect={select}/>
                : page === 'profiles' ? <Profiles profiles={profiles} activeId={activeId} favorites={favorites}
                    onFavorite={toggleFavorite} onChanged={reloadProfiles} onCreate={create} onEdit={p => setModal(p)}
                    onSelect={p => { select(p.id); navigate('home') }}
                    onPlay={p => { select(p.id); navigate('home'); start(p) }} busy={busy}
                    onMods={id => { select(id); navigate('mods','installed') }}/>
                : page === 'mods' ? <Mods key={active?.id} profiles={profiles} active={active} onSelect={select} onChanged={reloadProfiles} request={modsRequest}/>
                : page === 'skins' ? <Skins key={account.id} account={account} running={busy || instances > 0} animate={appearance.animatedSkin && !motionPaused && !modal}/>
                : <Cosmetics key={account.id} account={account} animate={appearance.animatedSkin && !motionPaused && !modal} running={busy || instances > 0}/>}
              </div>
            </Suspense>
          </main>
          {activity && <div className={'job ' + (activity.error ? 'failed' : '')} role={activity.error ? 'alert' : 'status'}>
            {!activity.done ? <i className="spinner"/> : <Icon name={activity.error ? 'close' : 'check'} size={18}/>}
            <div className="grow"><b>{activity.name}</b>
              <p>{activity.error || translate(lang, activity.status.key, activity.status.vars, activity.engine)}</p>
              {!activity.done && activity.status.progress > 0 && <progress max={100} value={activity.status.progress}/>}
            </div>
            {activity.error && <button className="icon-btn" title={t('profiles.openFolder')} onClick={() => window.visual.profiles.openFolder(activity.id)}><Icon name="folder"/></button>}
            {activity.done && <button className="icon-btn" title={t('common.close')} onClick={dismiss}><Icon name="close"/></button>}
          </div>}
          <Suspense fallback={null}>
            {(modal === 'settings' || modal === 'appearance') && <SettingsModal lang={lang} onLang={changeLang}
              onClose={close} appearance={appearance} change={change} showAppearance={modal === 'appearance'}
              busy={busy || instances > 0} updateNow={openUpdate}/>}
            {(modal === 'new' || (modal && typeof modal === 'object')) && <ProfileSettings profile={modal === 'new' ? null : modal}
              onClose={close} onSaved={async (id) => { await reloadProfiles(); if (id) select(id) }} busy={busy}
              prepare={profile => { close(); start(profile, undefined, true) }}/>}
            {modal === 'search' && <QuickSearch profiles={profiles} favorites={favorites} activeId={activeId} onClose={close}
              onSelect={id => { select(id); close(); navigate('home') }} onCreate={create} />}
          </Suspense>
        </>}
    </div>
  </LangContext.Provider>
}
