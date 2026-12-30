import { isNativeEngine, engineName, edition } from '../../../shared/engines'
import { useCallback, useEffect, useRef, useState } from 'react'
import { errorText } from '../lib/fehler'
import type { InstalledItem, Loader, Profile } from '../env'
import { LOADERS, loaderInfo } from '../lib/loaders'
import { scenes } from '../lib/appearance'
import Modal from './Modal'
import { useLang, useT } from '../lib/i18n'
import { Search, Switch } from './Controls'
import { ProfileArt } from './ProfileArt'
import Icon from './LauncherIcon'

const tabs = [
  ['general','pset.tab.general','tweaks'],
  ['java','pset.tab.java','cpu'],
  ['window','pset.tab.window','monitor'],
  ['files','settings.storage','folder']
] as const
const fallback = [
  '1.21.11','1.21.10','1.21.9','1.21.8','1.21.7','1.21.6','1.21.5','1.21.4','1.21.3','1.21.2','1.21.1','1.21',
  '1.20.6','1.20.4','1.20.1','1.19.4','1.18.2','1.16.5','1.12.2','1.8.9'
]
const resolutions = [[854,480],[1280,720],[1920,1080],[2560,1440],[3840,2160]] as const

export default function ProfileSettings({ profile, onClose, onSaved, busy, prepare }: {
  profile: Profile | null
  onClose: () => void
  onSaved: (id?: string) => Promise<void>
  busy: boolean
  prepare: (profile: Profile) => void
}) {
  const lang = useLang()
  const [engine, setEngine] = useState<Profile['engine']>(profile ? profile.engine ?? 'java' : undefined)
  const t = useT(engine)
  const native = isNativeEngine(engine)
  const [blood,setBlood] = useState<boolean>()
  useEffect(() => {
    if (profile) return
    let current = true
    void window.visual.horizon.bloodAvailable().then(ok => { if (current) setBlood(ok) })
      .catch(() => { if (current) setBlood(false) })
    return () => { current = false }
  },[profile])
  const [tab, setTab] = useState<typeof tabs[number][0]>('general')
  const [versions, setVersions] = useState(fallback)
  const [offline, setOffline] = useState(false)
  const [query, setQuery] = useState('')
  const [sysRam, setSysRam] = useState(16384)
  const [name, setName] = useState(profile?.name ?? '')
  const nameInput = useRef<HTMLInputElement>(null)
  const [group, setGroup] = useState(profile?.group ?? '')
  const [mcVersion, setMcVersion] = useState(profile?.mcVersion ?? '1.21.11')
  const [loader, setLoader] = useState<Loader>(profile?.loader ?? 'fabric')
  const [ramMb, setRamMb] = useState(profile?.ramMb ?? (profile?.ramGb ?? 4) * 1024)
  const [customJava, setCustomJava] = useState(!!profile?.javaPath)
  const [javaPath, setJavaPath] = useState(profile?.javaPath ?? '')
  const [customArgs, setCustomArgs] = useState(!!profile?.javaArgs)
  const [javaArgs, setJavaArgs] = useState(profile?.javaArgs ?? '')
  const [width, setWidth] = useState(profile?.winWidth ?? 854)
  const [height, setHeight] = useState(profile?.winHeight ?? 480)
  const [fullscreen, setFullscreen] = useState(profile?.fullscreen ?? false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [choices, setChoices] = useState<InstalledItem[] | null>(null)
  const [selection, setSelection] = useState('')
  const [revision, setRevision] = useState(0)
  const [repairing, setRepairing] = useState(false)
  const [message, setMessage] = useState('')
  const version = native ? '26.3' : mcVersion
  const label = native ? engineName(engine) : loaderInfo(loader).label
  const defaultName = label + ' ' + version
  const validWindow = fullscreen || [width, height].every(x => Number.isInteger(x) && x >= 240 && x <= 16384)
  const locked = saving || repairing
  const loadVersions = useCallback(async () => {
    try {
      const result = await window.visual.profiles.mcVersions()
      if (!result.length) throw Error()
      setVersions(result)
      setOffline(false)
    } catch { setOffline(true) }
  }, [])

  useEffect(() => {
    if (engine !== 'java') return
    void loadVersions()
    void window.visual.profiles.systemRamMb().then(x => setSysRam(Math.max(1024, Math.floor(x/512)*512))).catch(() => {})
  }, [engine, loadVersions])
  useEffect(() => { if (!profile && engine) nameInput.current?.focus() }, [profile, engine])
  useEffect(() => {
    if (tab !== 'files' || !profile || native) return
    let active = true
    setSelection('')
    setChoices(null)
    window.visual.mods.installed(profile.id).then(items => {
      if (active) setChoices(items.filter(item => item.enabled && item.projectId))
    }).catch(e => {
      if (active) { setChoices([]); setError(errorText(e, t)) }
    })
    return () => { active = false }
  }, [tab, profile?.id, native, revision, lang])
  const selected = choices?.find(item => item.kind + '/' + item.fileName === selection)
  const shown = [...new Set([mcVersion, ...versions])].filter(v => v.includes(query.trim()))
  const openVersion = profile && (profile.mcVersion !== version || profile.loader !== loader)
  async function save(prepareAfter = false) {
    if (!engine || locked || busy) return
    if (!native && !validWindow) { setTab('window'); setError(t('ui.windowError')); return }
    setSaving(true)
    try {
      const saved = await window.visual.profiles.save({
        engine, id: profile?.id, name: name.trim() || defaultName, group: group.trim() || undefined,
        mcVersion: version, loader: native ? 'vanilla' : loader,
        ...(!native && {
          ramGb: Math.max(1, Math.round(ramMb / 1024)), ramMb,
          javaPath: customJava && javaPath.trim() ? javaPath.trim() : undefined,
          javaArgs: customArgs && javaArgs.trim() ? javaArgs.trim() : undefined,
          winWidth: fullscreen && !width ? 854 : width, winHeight: fullscreen && !height ? 480 : height,
          fullscreen, forgeVersion: openVersion ? undefined : profile?.forgeVersion
        })
      })
      await onSaved(saved.id)
      onClose()
      if (prepareAfter) prepare(saved)
    } catch (e) { setError(errorText(e, t)) }
    finally { setSaving(false) }
  }

  async function repair() {
    if (!profile || locked || busy || openVersion || !selected?.projectId) return
    setRepairing(true)
    setError('')
    setMessage('')
    try {
      const item = await window.visual.mods.install(profile.id, selected.projectId, selected.kind, selected.fileName)
      setMessage(t('manual.installed', { name: item.name }) + (item.missingDependencies?.length
        ? ' ' + t('manual.required', { names: item.missingDependencies.join(', ') }) : ''))
      await onSaved()
    } catch (e) { setError(errorText(e,t)) }
    finally { setRepairing(false); setRevision(value => value + 1) }
  }
  const chooseEngine = () => { setTab('general'); setEngine(undefined); setError('') }
  return <Modal title={profile ? t('pset.title') : engine ? t('ui.create') + ' · ' + edition(engine, ' ') : t('engine.choose')}
    width={!engine ? 894 : native ? 660 : 814} className="profile-settings" onClose={() => { if (!locked) onClose() }}
    footer={engine ? <>
      {!profile && <button className="btn ghost" onClick={chooseEngine} disabled={locked}>{t('engine.change')}</button>}
      <div className="grow"/>
      {error && <span className="error" role="alert">{error}</span>}
      <button className="btn" onClick={onClose} disabled={locked}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={locked || busy} onClick={() => save()}>
        {saving ? t('common.loading') : t(profile ? 'pset.saveChanges' : 'profiles.create')}
      </button>
    </> : undefined}>
    {!engine ? <>
      <p className="sub">{t('engine.chooseHint')}</p>
      <div className="engine-options">
        {(['java', 'horizon', 'blood'] as const).map(choice => {
          const java = choice === 'java'
          const supported = choice === 'blood' ? !!blood : java || (window.visual.platform === 'win32' && window.visual.arch === 'x64')
            || (window.visual.platform === 'darwin' && window.visual.arch === 'arm64')
          return <button key={choice} data-engine={choice} disabled={!supported} className="engine-tile" onClick={() => setEngine(choice)}
            style={{backgroundImage:'url(' + (scenes[choice === 'blood' ? 2 : java ? 0 : 1].image) + ')'}}>
            <ProfileArt profile={{engine:choice, loader:'fabric'}}/>
            <strong>{engineName(choice)} {choice === 'blood' && <span className="beta">Beta</span>}</strong>
            <span>{t(choice === 'blood' ? blood === undefined ? 'common.loading' : blood ? 'blood.hint' : 'blood.unavailable'
              : !supported ? 'ui.noRust' : java ? 'engine.javaHint' : 'engine.rustHint')}</span>
            {supported && <b>{t('engine.select')} <Icon name="arrow" size={17}/></b>}
          </button>
        })}
      </div>
    </> : <div className={native ? 'rust-editor' : 'panel-layout'}>
      {!native && <div className="panel-tabs">
        <div className="profile-id">
          <ProfileArt profile={{engine, loader}}/>
          <b title={name || defaultName}>{name || defaultName}</b><small>{version} · {label}</small>
        </div>
        {tabs.filter(([id]) => profile || id !== 'files').map(([id, key, icon]) =>
          <button key={id} disabled={locked} aria-pressed={tab === id} onClick={() => { setError(''); setTab(id) }}>
            <Icon name={icon} size={17}/>{t(key)}
          </button>)}
      </div>}
      <section className="panel-page" key={tab}>
        {tab === 'general' && <>
          {native && <div className="rust-head" data-engine={engine}><ProfileArt profile={{engine,loader}}/><strong>Visual {engineName(engine)} {engine === 'blood' && <span className="beta">Beta</span>}</strong><b>26.3</b></div>}
          <div className="form-grid">
            <label className="field">{t('pset.profileName')}
              <input ref={nameInput} value={name} placeholder={defaultName} onChange={e => setName(e.target.value)}/>
            </label>
            <label className="field">{t('pset.group')}
              <input value={group} onChange={e => setGroup(e.target.value)} placeholder={t('pset.groupHint')}/>
            </label>
          </div>
          {native ? <>
            <p className="sub">{t(engine === 'blood' ? 'blood.about' : 'engine.rustAbout')}</p>
            {profile && <div className="row">
              <button className="btn" disabled={busy || locked} onClick={() => save(true)}><Icon name="download" size={16}/>{t('engine.setup')}</button>
              <button className="btn" onClick={() => window.visual.profiles.openFolder(profile.id)}><Icon name="folder" size={16}/>{t('profiles.openFolder')}</button>
            </div>}
          </> : <>
            <div className="section-title">{t('pset.platform')}</div>
            <div className="option-row loader-options">
              {LOADERS.map(l => <button key={l.id} aria-pressed={loader === l.id} onClick={() => setLoader(l.id)}>
                <ProfileArt profile={{loader:l.id}}/>{l.label}
              </button>)}
            </div>
            <div className="version-head"><h3>{t('pset.gameVersion')} <span>{version}</span></h3>
              <Search value={query} onChange={setQuery} label={t('pset.searchVersions')}/>
            </div>
            {offline && <div className="row muted">{t('pset.versionsOffline')} <button className="btn" onClick={loadVersions}>{t('pset.retry')}</button></div>}
            <div className="version-grid">
              {shown.map(v => <button key={v} aria-pressed={mcVersion === v} onClick={e => { setMcVersion(v); e.currentTarget.parentElement?.scrollTo(0,0) }}>{v}</button>)}
              {!shown.length && <span className="muted">{t('ui.versionsEmpty')}</span>}
            </div>
            <p className="form-note">{t(openVersion ? 'ui.keepFiles' : 'manual.only')}</p>
          </>}
        </>}
        {tab === 'java' && <>
          <div className="row"><h3 className="grow">{t('ui.memory')}</h3><b>{(ramMb / 1024).toLocaleString(lang)} GB</b></div>
          <div className="memory-scale">
            <input aria-label={t('ui.memory')} type="range" min={1024} max={Math.max(sysRam, ramMb)} step={512} value={ramMb}
              onChange={e => setRamMb(Number(e.target.value))}/>
            <div><small>1 GB</small><small>{(sysRam/1024).toLocaleString(lang)} GB</small></div>
          </div>
          <div className="option-row">{[2,4,6,8,12,16].filter(n => n*1024 <= sysRam).map(n =>
            <button key={n} aria-pressed={n*1024 === ramMb} onClick={() => setRamMb(n*1024)}>{n} GB</button>)}</div>
          <Switch label={t('pset.customJava')} checked={customJava} onChange={setCustomJava}/>
          {customJava ? <input className="full" aria-label={t('pset.javaPath')} placeholder={t('pset.javaPath')} value={javaPath} onChange={e => setJavaPath(e.target.value)}/>
            : <p className="form-note">{t('pset.defaultJava')}</p>}
          <Switch label={t('pset.customArgs')} checked={customArgs} onChange={setCustomArgs}/>
          {customArgs && <input className="full" aria-label={t('pset.customArgs')} placeholder="-XX:+UseG1GC …" value={javaArgs} onChange={e => setJavaArgs(e.target.value)}/>}
        </>}
        {tab === 'window' && <>
          <h3>{t('pset.windowSettings')}</h3>
          <Switch label={t('pset.fullscreen')} checked={fullscreen} onChange={setFullscreen}/>
          <div className="section-title">{t('ui.resolution')}</div>
          <div className="form-grid">
            <label className="field">{t('pset.width')}<input type="number" disabled={fullscreen} value={width || ''} onChange={e => setWidth(Number(e.target.value))}/></label>
            <label className="field">{t('pset.height')}<input type="number" disabled={fullscreen} value={height || ''} onChange={e => setHeight(Number(e.target.value))}/></label>
          </div>
          <div className="option-row">{resolutions.map(([w,h],i) =>
            <button key={w} disabled={fullscreen} aria-pressed={width===w && height===h} onClick={() => { setWidth(w); setHeight(h) }}>
              {[t('ui.default'),'720p','1080p','1440p','4K'][i]}
            </button>)}</div>
        </>}
        {tab === 'files' && profile && <>
          <h3>{t('settings.storage')}</h3>
          <button className="btn" onClick={() => window.visual.profiles.openFolder(profile.id)}><Icon name="folder" size={17}/>{t('profiles.openFolder')}</button>
          <p className="sub">{t('manual.only')}</p>
          {!native && <>
            <h3>{t('pset.repairTitle')}</h3>
            <p className="sub">{t('pset.repairDesc')}</p>
            <label className="field">{t('manual.choose')}
              <select className="full" value={selection} disabled={locked || busy || !!openVersion || !choices?.length}
                onChange={e => { setSelection(e.target.value); setMessage(''); setError('') }}>
                <option value="">{t(choices === null ? 'common.loading' : choices.length ? 'manual.choose' : 'manual.empty')}</option>
                {choices?.map(item => <option key={item.kind + '/' + item.fileName} value={item.kind + '/' + item.fileName}>
                  {item.name} · {item.fileName}
                </option>)}
              </select>
            </label>
            <button className="btn" disabled={locked || busy || !!openVersion || !selected} onClick={repair}>
              <Icon name="download" size={16}/>{t(repairing ? 'common.loading' : 'manual.redownload')}</button>
            <p className="muted" role="status">{message}</p>
          </>}
        </>}
      </section>
    </div>}
  </Modal>
}
