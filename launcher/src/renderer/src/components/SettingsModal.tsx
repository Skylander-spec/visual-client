import { useEffect, useState } from 'react'
import { LANGS, type Lang, useLang, useT } from '../lib/i18n'
import { accents, scenes, type AppearanceProps } from '../lib/appearance'
import Modal from './Modal'
import { Confirm, Switch } from './Controls'
import Icon from './LauncherIcon'

const tabs = [
  ['app','ui.languageAndApp','tweaks'],
  ['look','ui.appearance','landscape'],
  ['update','update.settings','download'],
  ['keys','ui.shortcut','keyboard']
] as const

export default function SettingsModal({ lang, onLang, onClose, appearance, change, showAppearance, busy, updateNow }: AppearanceProps & {
  lang: Lang; onLang: (lang: Lang) => void; onClose: () => void; showAppearance: boolean; busy: boolean
  updateNow: (version?: string) => void
}) {
  const t = useT()
  const [tab, setTab] = useState<typeof tabs[number][0]>(showAppearance ? 'look' : 'app')
  const [discord, setDiscord] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const ctrl = window.visual.platform === 'darwin' ? '⌘' : 'Ctrl'

  useEffect(() => {
    void window.visual.settings.get().then(s => setDiscord(s.discordEnabled)).catch(() => setError(t('ui.bootError')))
  }, [])

  async function saveDiscord(discordEnabled: boolean) {
    setSaving(true)
    try { setDiscord((await window.visual.settings.save({ discordEnabled })).discordEnabled) }
    catch { setError(t('ui.bootError')) }
    finally { setSaving(false) }
  }
  return <Modal title={t('settings.title')} width={810} onClose={onClose} className="settings"
    footer={<><small className="grow">{t('ui.onDevice')}</small><button className="btn primary" onClick={onClose}>{t('common.done')}</button></>}>
    <div className="panel-layout">
      <div className="panel-tabs">
        {tabs.map(([id,key,icon]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
          <Icon name={icon} size={18}/>{t(key)}
        </button>)}
      </div>
      <section className="panel-page" key={tab}>
        {tab === 'app' && <>
          <h3>{t('settings.language')}</h3>
          <div className="option-row language-row">
            {LANGS.map(l => <button key={l.id} lang={l.id} aria-pressed={lang === l.id} onClick={() => onLang(l.id)}>
              <b>{l.id.toUpperCase()}</b>{l.label}
            </button>)}
          </div>
          <Switch label={t('settings.discordToggle')} disabled={saving || discord === null} checked={!!discord} onChange={saveDiscord}/>
          <p className="form-note">{t(discord ? 'settings.discordDesc' : 'settings.discordOff')}</p>
          <h3>{t('settings.storage')}</h3>
          <p className="form-note">{t('ui.folderHint')}</p>
          <button className="btn" onClick={async () => {
            try { setError(await window.visual.openDataFolder()) } catch { setError(t('ui.bootError')) }
          }}><Icon name="folder" size={17}/>{t('ui.fromDisk')}</button>
          {error && <p className="error">{error}</p>}
        </>}
        {tab === 'look' && <>
          <h3>{t('ui.background')}</h3>
          <div className="scenes">
            {scenes.map(scene => <button key={scene.id} aria-pressed={appearance.scene === scene.id} onClick={() => change({scene: scene.id})}>
              <span style={scene.image ? {backgroundImage:'url(' + scene.image + ')'} : undefined}>
                {!scene.image && <Icon name="rotate" size={26}/>}
              </span>{t(scene.label)}
            </button>)}
          </div>
          <h3>{t('settings.accent')}</h3>
          <div className="swatches">
            {accents.map(([id,color]) => <button key={id} title={t('color.'+id)} aria-pressed={appearance.accent===id}
              style={{background:color}} onClick={() => change({accent:id})}>
              {appearance.accent === id && <Icon name="check" size={19}/>}
            </button>)}
          </div>
          <div>
            <Switch label={t('ui.motion')} checked={appearance.motion} onChange={motion => change({motion})}/>
            <Switch label={t('ui.avatar')} checked={appearance.avatar} onChange={avatar => change({avatar})}/>
            <Switch label={t('play.skinAnim')} disabled={!appearance.avatar} checked={appearance.animatedSkin} onChange={animatedSkin => change({animatedSkin})}/>
            <Switch label={t('ui.power')} checked={appearance.pauseInGame} onChange={pauseInGame => change({pauseInGame})}/>
          </div>
        </>}
        {tab === 'keys' && <>
          <h3>{t('ui.shortcut')}</h3>
          {[['ui.searchKey','K'],['ui.create','N'],['settings.title',','],['nav.play','1'],['nav.profiles','2'],
            ['nav.mods','3'],['nav.skins','4'],['nav.capes','5'],['common.close','Esc']].map(([key,letter]) =>
            <div className="shortcut-line" key={key}>{t(key)}<kbd>{letter === 'Esc' ? letter : ctrl + ' + ' + letter}</kbd></div>)}
        </>}
        {tab === 'update' && <Updates busy={busy} updateNow={updateNow}/>}
      </section>
    </div>
  </Modal>
}

export function UpdateDialog({ busy, close }: {busy:boolean; close:()=>void}) {
  const t = useT()
  return <Modal title={t("update.settings")} width={554} onClose={close}>
    <div className="panel-page"><Updates busy={busy} checkOnOpen/></div>
  </Modal>
}

function Updates({ busy, checkOnOpen = false, updateNow }: { busy: boolean; checkOnOpen?: boolean; updateNow?: (version?: string) => void }) {
  const t = useT()
  const lang = useLang()
  const [installFailed, setInstallFailed] = useState(false)
  const api = window.visual.update
  const windows = window.visual.platform === 'win32'
  const [state, setState] = useState<Awaited<ReturnType<typeof api.state>>>()
  const [working, setWorking] = useState<string>()
  const [history, setHistory] = useState<Awaited<ReturnType<typeof api.versions>>>()
  const [confirm, setConfirm] = useState('')
  const [checked, setChecked] = useState<Date>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const refresh = () => api.state().then(setState).catch(() => setError(true))
    void refresh().then(() => { if (checkOnOpen) void act('check') })
    return api.onAvailable(refresh)
  }, [])

  async function act(action: 'history' | 'check' | 'pick' | 'install') {
    setError(false)
    setInstallFailed(false)
    setWorking(action)
    try {
      if (action === 'install') { await api.apply() } else if (action === 'check') {
        const next = await api.check()
        if (next.failed) throw Error()
        setState(next)
        setChecked(new Date())
      } else if (action === 'history') {
        if (history) setHistory(undefined)
        else {
          const versions = await api.versions()
          if (!versions.length) throw Error()
          setHistory(versions)
        }
      } else {
        const version = confirm
        setConfirm('')
        if (!(await api.pick(version)).ok) throw Error()
        setState(await api.state())
      }
    } catch {
      if (windows && action === 'install') setInstallFailed(true)
      else setError(true)
    } finally { setWorking(undefined) }
  }
  return <>
    <div className="update-summary row">
      <Icon name={state?.available ? "download" : checked && !error ? "check" : "refresh"} size={26}/>
      <div className="grow">
        <h3>Visual Client {state?.current && "· v" + state.current}</h3>
        <p role="status">{working === "check" ? t("ui.checkingNow") : state?.available ? t("ui.readyForYou", {version:state.version || ""})
          : checked && !error ? t("update.upToDate") + " " + t("ui.lastChecked",{time:checked.toLocaleTimeString(lang)})
          : (windows ? "Windows" : window.visual.platform === "darwin" ? "macOS" : "Linux") + " · " + window.visual.arch}</p>
      </div>
    </div>
    <p className="muted">{t(windows ? busy ? "update.gameActive" : "update.hint" : "ui.installerHint")}</p>
    {error && <p className="error" role="alert">{t("ui.checkFailed")}</p>}
    {installFailed && <p className="error" role="alert">{t("ui.installFailed")}</p>}
    <div className="row update-actions">
      {windows && updateNow && (!state?.available || state.newer) ?
        <button className="btn primary" disabled={busy || !!working} onClick={() => updateNow(state?.version ?? undefined)}>
          <Icon name="download" size={16}/>{t('update.install')}
        </button> : state?.available ? <button className="btn primary" disabled={busy || !!working} onClick={() => act("install")}>
        <Icon name="download" size={16}/>{t(working === "install" ? "ui.preparingUpdate" : windows ? "update.install" : "ui.getInstaller")}
      </button> : <button className="btn primary" disabled={!!working} onClick={() => act("check")}>
        {working === "check" ? <i className="spinner"/> : <Icon name="refresh" size={16}/>}{t(working === "check" ? "update.checking" : "update.check")}
      </button>}
      {!windows && <button className="btn ghost" onClick={() => window.visual.openExternal("https://github.com/Skylander-spec/visual-client/releases/latest")}>{t("ui.newRelease")} ↗</button>}
    </div>
    {windows && <>
      <div className="row section-title"><b className="grow">{t('update.older')}</b>
        <button className="btn" disabled={!!working} onClick={() => act('history')}>{t(working === 'history' ? 'common.loading' : history ? 'update.hide' : 'update.show')}</button>
      </div>
      {working === 'pick' && <p className="muted" role="status">{t('update.loading')}</p>}
      {history && <div>
        {history.map(item => <div key={item.version} className="row release-row">
          <b>v{item.version}</b><small className="grow">{item.datum}</small>
          {item.laufend ? <small>{t('update.running')}</small> :
            <button className="btn" disabled={!!working || busy} onClick={() => setConfirm(item.version)}>{t('update.load')}</button>}
        </div>)}
      </div>}
      {confirm && <Confirm title={t('ui.reinstall', { version: confirm })} confirm={t('update.load')}
        onConfirm={() => act('pick')} onClose={() => setConfirm('')}>{t('ui.reinstallInfo')}</Confirm>}
    </>}
  </>
}
