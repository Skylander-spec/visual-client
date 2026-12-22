import { useEffect, useState, type ReactNode } from 'react'
import type { Account } from '../env'
import { useT } from '../lib/i18n'
import { existingOfflineAccount, offlineNameOf } from '../../../shared/local-account'
import { avatarUrl } from '../lib/loaders'
import Icon from './LauncherIcon'
import { Portrait } from './SkinArt'
import Logo from './Logo'
import { Confirm, useDismiss } from './Controls'

function Avatar({ account }: { account: Account }) {
  const [unavailable, setUnavailable] = useState(false)
  const [data,setData] = useState<string>()
  useEffect(()=>{
    if (account.type !== 'offline') return
    let live=true
    const refresh=()=>{ void window.visual.skins.local(account.id).then(s=>{ if(live) setData(s?.dataUrl) }).catch(()=>{}) }
    refresh()
    window.addEventListener('visual-skin-changed',refresh)
    return ()=>{live=false; window.removeEventListener('visual-skin-changed',refresh)}
  },[account.id,account.type])
  return <span className="account-image">
    {data ? <Portrait data={data}/> : unavailable || account.type === 'offline' ? <Icon name="account" size={18} />
      : <img alt="" src={avatarUrl(account.name, 32)} onError={() => setUnavailable(true)} />}
  </span>
}

function AccountMenu({ account, accounts, refresh }: {
  account: Account; accounts: Account[]; refresh: () => Promise<void>
}): JSX.Element {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [remove, setRemove] = useState<Account | null>(null)
  const [offlineName, setOfflineName] = useState('')
  const ref = useDismiss(open, () => setOpen(false))
  async function perform(task: () => Promise<unknown>, failKey = 'ui.bootError') {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await task()
      await refresh()
      setOfflineName('')
      setOpen(false)
    } catch { setError(t(failKey)); setOpen(true) }
    finally { setPending(false) }
  }
  const api = window.visual.auth
  return <div className="account-wrap" ref={ref}>
    <button className="account-trigger" aria-expanded={open} title={t('top.accounts')} onClick={() => setOpen(!open)}>
      <Avatar key={account.id} account={account} /><span>{account.name}</span><Icon name="down" size={15}/>
    </button>
    {open && <div className="popover account-menu">
      <h3>{t('top.accounts')}</h3>
      <div className="account-list">
        {accounts.map(a => <div key={a.id} className="account-line">
          <button disabled={pending} className="account-switch" onClick={() => perform(() => api.switch(a.id))}>
            <Avatar account={a} />
            <span className="grow"><b>{a.name}</b><small>{t('acct.' + a.type)}</small></span>
            {a.id === account.id && <Icon name="check" size={16}/>}
          </button>
          {accounts.length > 1 && <button className="icon-btn danger" title={t('common.remove')} disabled={pending}
            onClick={() => {setRemove(a); setOpen(false)}}><Icon name="trash" size={16}/></button>}
        </div>)}
      </div>
      <button className="btn full" disabled={pending} onClick={() => perform(api.microsoft, 'login.microsoftFailed')}>
        <Icon name="plus" size={16}/>{t('top.addMicrosoft')}
      </button>
      <form className="account-form" onSubmit={e => {
        e.preventDefault()
        if (pending) return
        const name=offlineNameOf(offlineName)
        if (!name) return setError(t('login.enterName'))
        if (existingOfflineAccount(accounts,name)) return setError(t('acct.savedLocal'))
        void perform(() => api.offline(name), 'welcome.offlineFailed')
      }}>
        <label htmlFor="account-new">{t('top.addOffline')}</label>
        <input id="account-new" value={offlineName} onChange={e => { setOfflineName(e.target.value); setError('') }} placeholder={t('top.offlineName')} maxLength={16}/>
        <button className="btn" disabled={pending || !offlineName.trim()}>{t('top.add')}</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
    </div>}
    {remove && <Confirm danger title={t('common.remove')} confirm={t('common.remove')} onClose={() => setRemove(null)}
      onConfirm={() => { setRemove(null); void perform(() => api.remove(remove.id)) }}>
      {t('ui.unlistAccount', {name: remove.name})}
    </Confirm>}
  </div>
}

export default function Titlebar({ account, accounts = [], instances = 0, version, onHome, refresh, settings, search, updates, available, children }: {
  updates: () => void; available: boolean
  account?: Account | null; accounts?: Account[]; instances?: number; version: string
  onHome?: () => void; refresh?: () => Promise<void>; settings?: () => void; search?: () => void; children?: ReactNode
}): JSX.Element {
  const w = window.visual.win
  const t = useT()
  return <header className="titlebar">
    <button className="brand" title={t('common.home')} onClick={onHome} disabled={!onHome}>
      <Logo size={35} />
      <span><strong>VISUAL</strong> CLIENT<small>{version && 'v' + version}</small></span>
    </button>
    {children}
    <div className="grow drag-space"/>
    {instances > 0 && <span className="running" title={t('top.instances', { n: instances })}><i/>{instances}</span>}
    <button className={"header-update" + (available ? " ready" : "")} onClick={updates}
      title={t(window.visual.platform === 'win32' ? "update.direct" : "update.check")}>
      <Icon name="download" size={16}/>{t("ui.updateNav")}
    </button>
    {search && <button className="icon-btn" title={t('ui.searchKey') + ' (Ctrl+K)'} onClick={search}><Icon name="search"/></button>}
    {settings && <button className="icon-btn" title={t('settings.title')} onClick={settings}><Icon name="settings"/></button>}
    {account && refresh && <AccountMenu account={account} accounts={accounts} refresh={refresh}/>}
    <div className="window-actions">
      <button onClick={w.minimize} aria-label={t('common.minimize')}><Icon name="min" size={16}/></button>
      <button onClick={w.maximize} aria-label={t('common.maximize')}><Icon name="max" size={16}/></button>
      <button onClick={w.close} aria-label={t('common.close')}><Icon name="close" size={17}/></button>
    </div>
  </header>
}
