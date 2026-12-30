import { useState } from 'react'
import { serverAddress } from '../../../shared/server-address'
import type { Account, Profile } from '../env'
import { useT } from '../lib/i18n'
import Modal from './Modal'
import Icon from './LauncherIcon'
import { scenes } from '../lib/appearance'

export default function JoinServer({account, profile, onClose, onJoin, onPrepare, busy}: {
  account:Account; profile:Profile; onClose:()=>void; onJoin:(address:string)=>void; onPrepare:()=>void; busy:boolean
}) {
  const t = useT(profile.engine)
  const key = 'visual.saved-servers.' + profile.id
  const [bookmarks,setBookmarks] = useState<string[]>(()=>{
    try {
      const values = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(values) ? values.filter(name=>typeof name === 'string' && serverAddress(name) === name).slice(0,8) : []
    } catch { return [] }
  })
  const [text,setText] = useState('')
  const [remember,setRemember] = useState(false)
  const [checked,setChecked] = useState(false)
  const address = serverAddress(text)
  const persist = (names:string[]) => {
    setBookmarks(names)
    try { localStorage.setItem(key,JSON.stringify(names)) } catch { /* Optional local bookmarks. */ }
  }
  const join = () => {
    if (busy) return
    if (!address) { setChecked(true); return }
    if (remember) persist([address,...bookmarks.filter(a=>a !== address)].slice(0,8))
    onJoin(address)
  }
  return <Modal title={t('join.title')} width={536} className="join-dialog" onClose={onClose}
    footer={<>
      <button className="btn ghost" onClick={onPrepare} disabled={busy}><Icon name="download" size={16}/>{t('engine.setup')}</button>
      <span className="grow"/>
      <button className="btn primary" disabled={busy || !text.trim()} onClick={join}>{t('join.go')}<Icon name="arrow" size={17}/></button>
    </>}>
    <div className="join-banner" style={{backgroundImage:'linear-gradient(90deg,#090f20fa,#0a0c1ec4 50%,#06061328),url('+scenes[2].image+')'}}>
      <strong><Icon name="globe" size={17}/> Visual Rust · {profile.mcVersion}</strong>
      <span>{account.name} · {profile.name}</span>
    </div>
    <form className="join-form" onSubmit={e=>{ e.preventDefault(); join() }}>
      <label htmlFor="server-address">{t('join.address')}</label>
      <input id="server-address" type="text" spellCheck={false} autoComplete="off" autoCapitalize="off"
        placeholder="play.example.net:25565" data-initial-focus maxLength={300} value={text}
        aria-invalid={checked && !address} aria-describedby="server-help"
        onChange={e=>{setText(e.target.value); setChecked(false)}} />
      <div id="server-help" className={checked && !address?'error':''}>
        {checked && !address?t('engine.invalidServer'):t('join.version',{version:profile.mcVersion})}
      </div>
      <label className="join-remember"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>{t('join.remember')}</label>
    </form>
    {bookmarks.length>0 && <div className="server-bookmarks"><b>{t('join.saved')}</b>
      {bookmarks.map(host=><div key={host}>
        <button type="button" aria-pressed={host===address} onClick={()=>{setText(host);setChecked(false)}}><Icon name="globe" size={16}/><span>{host}</span></button>
        <button type="button" title={t('join.remove')} aria-label={t('join.remove') + ' ' + host}
          onClick={()=>persist(bookmarks.filter(a=>a!==host))}><Icon name="trash" size={15}/></button>
      </div>)}
    </div>}
    <div className="join-help"><Icon name="account" size={17}/><span>{t(account.type==='offline'?'join.offline':'join.online')}</span></div>
  </Modal>
}
