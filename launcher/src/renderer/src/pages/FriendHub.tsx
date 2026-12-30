import { isNativeEngine, edition, engineName } from '../../../shared/engines'
import { useEffect, useState } from 'react'
import { friendProfile, sameGame, type FriendCard, type HubAction, type HubState } from '../../../shared/friends'
import type { LocalWorld } from '../../../main/worlds'
import type { Profile } from '../env'
import { useLang, useT } from '../lib/i18n'
import { hubText, type HubText } from '../lib/friendText'
import type { Start } from '../lib/useGameStart'
import Icon from '../components/LauncherIcon'
import Modal from '../components/Modal'
import { Confirm } from '../components/Controls'
import { ProfileArt } from '../components/ProfileArt'
import '../friends.css'

type Props = {
  state?:HubState
  active:Profile|null
  profiles:Profile[]
  start:Start
  busy:boolean
  onCreate:()=>void
  onEdit:(p:Profile)=>void
  onSelect:(id:string)=>void
}
type Selection = { kind:'remove'|'join'|'revoke'; id:string } | {kind:'add'|'end'|'internet'}
const fingerprint=(id:string)=>id.slice(0,12).toUpperCase().match(/.{4}/g)?.join(' · ')
const remaining=(expires:number,now:number)=>{
  const seconds=Math.max(0,Math.ceil((expires-now)/1000))
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}

// A pair of original pixel companions for the empty roster.
function Companions() {
  return <svg className="fh-companions" viewBox="0 0 220 92" fill="none" aria-hidden="true">
    <g fill="currentColor">
      <path opacity=".07" d="M0 79h18V65h13V55h10V43h10v12h17v9h37v-8h32V43h18V33h13v13h10v10h15v12h13v11h14v9H0Z"/>
      <path opacity=".14" d="M15 82h33V72h16V61h18v5h44V55h20v7h19v10h16v6h24v7H15Z"/>
      <path d="M33 21h2v4h4v2h-4v4h-2v-4h-4v-2h4zm127 1h2v3h3v2h-3v3h-2v-3h-3v-2h3zM65 11h3v3h-3zm124 30h2v2h-2zm-66-25h2v2h-2z"/>
      <rect x="28" y="81" width="164" height="3" rx="1.5" opacity=".36"/>
    </g>
    <g shapeRendering="crispEdges">
      <path fill="#cb6d51" d="M73 80H55V69H45V59h15v6h12V51h24v29Z"/>
      <path fill="#ffe2c0" d="M45 59h11v10H45z"/>
      <path fill="#fa9765" d="M63 27h8v4h5v5h19v-5h5v-4h7v29h-4v5H67v-5h-4zM72 61h27v19H72z"/>
      <path fill="#ffedcc" d="M63 48h10v5h21v-5h13v8h-4v5H67v-5h-4zM80 61h12v10H80z"/>
      <path fill="#432a37" d="M72 43h4v6h-4zm22 0h4v6h-4zm-12 9h6v4h-6zM63 27h8v5h-8zm37 0h7v5h-7zM76 76h7v4h-7zm13 0h7v4h-7z"/>
      <path fill="#7770aa" d="M114 66h27v14h-27zm25 9h12v-6h5V56h5v17h-5v7h-17z"/>
      <path fill="#aba6da" d="M109 36h5v4h5v5h17v-5h5v-4h5v26h-4v5h-29v-5h-4zM118 66h19v14h-19z"/>
      <path fill="#f3daef" d="M119 60h16v7h-16zm4 7h8v10h-8z"/>
      <path fill="#36294b" d="M115 53h4v5h-4zm21 0h4v5h-4zm-11 6h5v3h-5zm-6 18h6v3h-6zm11 0h6v3h-6z"/>
      <path className="fh-heart" fill="#ff91b6" d="M96 16h4v-4h7v4h4v-4h7v4h4v7h-4v4h-5v4h-8v-4h-5v-4h-4z"/>
    </g>
  </svg>
}

function Face({id}:{id:string}) {
  const hue=parseInt(id.slice(0,4),16)%360
  const on=(i:number)=>parseInt(id[6+i],16)>6
  return <span className="fh-avatar" style={{color:'hsl('+hue+',75%,74%)'}}>
    <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      {Array.from({length:6},(_,y)=>Array.from({length:3},(_,x)=>on(y*3+x)?
        <path key={x+'-'+y} d={'M'+2*x+' '+2*y+'h2v2h-2zM'+(10-2*x)+' '+2*y+'h2v2h-2z'}/>:null))}
    </svg>
  </span>
}

function ProfileChoice({items,current,onSelect,t}:{items:Profile[];current:Profile;onSelect:(id:string)=>void;t:HubText}) {
  return <label className="fh-profile">
    <ProfileArt profile={current}/>
    <span><b>{current.name}</b><small>{edition(current.engine)} · {current.mcVersion}</small></span>
    <Icon name="down" size={17}/>
    <select aria-label={t('choose')} value={current.id} onChange={e=>onSelect(e.currentTarget.value)}>
      {items.map(p=><option key={p.id} value={p.id}>{p.name} · {engineName(p.engine)} {p.mcVersion}</option>)}
    </select>
  </label>
}

function AddFriend({state,act,t,ready,now}:{state:HubState;act:(v:HubAction)=>Promise<HubState>;t:HubText;ready:boolean;now:number}) {
  const [code,setCode]=useState('')
  const [copied,setCopied]=useState(false)
  const [progress,setProgress]=useState(false)
  useEffect(()=>{
    if (!copied) return
    const handle=setTimeout(()=>setCopied(false),2200)
    return ()=>clearTimeout(handle)
  },[copied])
  if (state.pending) {
    const {id,name,expires}=state.pending
    return <div className="fh-pairing">
      <h3>{t('received')}</h3>
      <div className="fh-person"><Face id={id}/><div><b>{name}</b><code>{fingerprint(id)}</code></div></div>
      <p>{t('compare')} · {remaining(expires,now)}</p>
      <div className="fh-buttons">
        <button className="btn primary" onClick={()=>act({action:'accept',id})}><Icon name="check" size={16}/>{t('accept')}</button>
        <button className="btn" onClick={()=>act({action:'decline',id})}>{t('decline')}</button>
      </div>
    </div>
  }
  if (state.requesting) return <div className="fh-pairing">
    <h3><span className="spinner"/>{t('requested')}</h3>
    <code>{fingerprint(state.requesting)}</code>
    <button className="btn" onClick={()=>act({action:'cancel'})}>{t('cancel')}</button>
  </div>
  return <div className="fh-add">
    <section>
      <h3><Icon name="link" size={18}/>{t('createCode')}</h3>
      <p>{t('codeHint')}</p>
      <div className="fh-buttons">
        <button className="btn primary" disabled={!ready || progress} onClick={async()=>{
          setProgress(true)
          try { const s=await act({action:'copy'});setCopied(!!s.expires && !s.error) } finally {setProgress(false)}
        }}><Icon name={copied?'check':'duplicate'} size={16}/>{t(copied?'copied':'copy')}</button>
        {state.expires && <button className="btn ghost" onClick={()=>{setCopied(false);void act({action:'cancel'})}}>{t('revokeCode')}</button>}
      </div>
      {state.expires && <small className="fh-timer">{t('expiry')} {remaining(state.expires,now)}</small>}
    </section>
    <form onSubmit={async e=>{
      e.preventDefault()
      if (progress || !ready) return
      setProgress(true)
      try {
        const s=await act(code.trim()?{action:'pair',code:code.trim()}:{action:'paste'})
        if (!s.error) setCode('')
      } finally { setProgress(false) }
    }}>
      <label htmlFor="fh-code">{t('paste')}</label>
      <div className="fh-buttons">
        <input id="fh-code" value={code} spellCheck={false} autoComplete="off" placeholder="VC1-…" maxLength={160} onChange={e=>setCode(e.currentTarget.value)}/>
        <button className="btn" disabled={!ready || progress}>{t(code.trim()?'send':'submitClipboard')}</button>
      </div>
    </form>
  </div>
}

export default function FriendHub({state,active,profiles,start,busy,onCreate,onEdit,onSelect}:Props) {
  const t=hubText(useLang())
  const tr=useT()
  const [invites,setInvites]=useState<string[]>([])
  const [enableFailed,setEnableFailed]=useState(false)
  const [dialog,setDialog]=useState<Selection>()
  const [selected,setSelected]=useState('')
  const [now,setNow]=useState(Date.now)
  const [world,setWorld]=useState('')
  const [local,setLocal]=useState<{profile:Profile;enabled:boolean;worlds:LocalWorld[]}>()
  const [failed,setFailed]=useState(false)
  const id=state?.id
  const loaded=dialog && 'id' in dialog?state?.contacts.find(c=>c.id===dialog.id):undefined
  const choice=dialog?.kind==='join'?loaded?.offer:undefined
  const options=profiles.filter(p=>friendProfile(p) && (!choice || sameGame(friendProfile(p),choice)))
  const current=options.find(p=>p.id===selected) || options.find(p=>p.id===active?.id) || options[0]
  const playing=state?.game
  useEffect(()=>{
    setInvites(previous=>playing?[]:previous.filter(id=>state?.contacts.some(c=>c.id===id && c.online && !c.offer)))
  },[state])
  useEffect(()=>setEnableFailed(false),[current])
  const display=playing ? profiles.find(p=>p.id===playing.profileId):current
  const canLaunch=local?.profile===current && local?.enabled
  const error=failed?'helper':state?.error
  const ready=state?.status==='ready' && (state.mode==='lan'||state.relay)
  const offline=state?.status==='stopped'
  const editing=dialog?.kind==='add'
  const adding=state?.requesting || state?.pending || state?.expires
  const [wasAdding,setWasAdding]=useState(false)
  const close=()=>{setDialog(undefined);setSelected('')}
  const act=async (action:HubAction)=>{
    try {
      const result=await window.visual.friends.act(action)
      setFailed(false)
      return result
    } catch {
      setFailed(true)
      return {...state!,error:'helper' as const}
    }
  }
  useEffect(()=>{
    if (!current) return
    let valid=true
    setWorld('')
    const worlds=isNativeEngine(current.engine) ? Promise.resolve([]) :
      window.visual.listWorlds(current.id).then(list=>list.worlds.filter(w=>w.canQuickPlay)).catch(()=>[])
    void Promise.all([window.visual.gameTools.get(current.id),worlds])
      .then(([tools,worlds])=>{if(valid)setLocal({profile:current,enabled:tools.settings.builtIn,worlds})})
      .catch(()=>{if(valid)setLocal({profile:current,enabled:false,worlds:[]})})
    return ()=>{valid=false}
  },[current,editing])
  useEffect(()=>{
    if (!adding) return
    setNow(Date.now())
    const timer=setInterval(()=>setNow(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[adding])
  useEffect(()=>{
    if (state?.requesting || state?.pending) setWasAdding(true)
    else if (wasAdding) {
      if (editing && !state?.error) setDialog(undefined)
      setWasAdding(false)
    }
  },[state?.requesting,state?.pending,wasAdding,editing,state?.error])
  useEffect(()=>{
    if (dialog?.kind==='join' && !choice) close()
  },[dialog?.kind,choice])
  if (!state) return <div className="loading-view"><i className="spinner"/>{tr('common.loading')}</div>
  const online=state.contacts.filter(c=>c.online).length
  const contacts=[...state.contacts].sort((a,b)=>Number(!!b.offer)-Number(!!a.offer) || Number(b.online)-Number(a.online) || a.name.localeCompare(b.name))
  const status=state.status==='starting'?'loading':state.status!=='ready'?'away':ready?'active':'noRelay'
  const banner = error && <div className="fh-error" role="alert">
    <span>{t(error)}</span>
    {state.status!=='locked' && <button className="icon-btn" aria-label={tr('common.close')} onClick={()=>act({action:'dismiss'})}><Icon name="close" size={16}/></button>}
  </div>
  function launch(guest?:FriendCard) {
    if (!current || !canLaunch || !ready || busy) return
    if (guest && !guest.offer) return
    onSelect(current.id)
    start(current,guest?undefined:world||undefined,false,undefined,guest?
      {role:'guest',id:guest.id,room:guest.offer!.room}:{role:'host',invitees:invites})
    close()
  }
  async function enable() {
    try {
      if (current && await window.visual.friends.enable(current.id)) {
        setLocal(old=>old?.profile===current?{...old,enabled:true}:old)
        setEnableFailed(false)
      } else setEnableFailed(true)
    } catch {setEnableFailed(true)}
  }
  function optionsPanel(join=false) {
    if (!current) return <div className="fh-noprofile">
      <p>{t('profile')}</p>
      <button className="btn primary" onClick={()=>{close();onCreate()}}><Icon name="plus" size={17}/>{t('profiles')}</button>
    </div>
    const hasWorlds=local?.profile===current && local.worlds.length>0 && !join
    return <>
      <div className="fh-choices">
        <ProfileChoice items={options} current={current} t={t} onSelect={v=>{
          if (join) setSelected(v)
          else { setSelected('');onSelect(v) }
        }}/>
        {hasWorlds && <label className="fh-world">
          <Icon name="world" size={20}/><span>{local.worlds.find(w=>w.id===world)?.name || t('first')}</span><Icon name="down" size={16}/>
          <select aria-label={t('world')} value={world} onChange={e=>setWorld(e.currentTarget.value)}>
            <option value="">{t('first')}</option>
            {local.worlds.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>}
      </div>
      {local?.profile===current && !local.enabled ?
        <div className="fh-enable">
          <button className="btn" title={t('enabling')} disabled={busy} onClick={enable}><Icon name="settings" size={16}/>{t('tools')}</button>
          {enableFailed && <button className="btn ghost" onClick={()=>{close();onEdit(current)}}>{t('enableFailed')}</button>}
        </div>:
        <button className="btn primary fh-play" disabled={!canLaunch || !ready || busy} onClick={()=>launch(join?loaded:undefined)}>
          <Icon name="play" size={16}/>{t(join?'join':'share')}
          {!join && invites.length>0 && <span className="fh-party"><Icon name="friends" size={15}/>{invites.length}</span>}
        </button>}
    </>
  }

  return <section className="friend-hub">
    <header className="fh-heading">
      <h1>Friend Hub</h1>
      <span className={'fh-status'+(ready?' up':'')}><i/>{t(status)}</span>
      <div className="grow"/>
      <div className="fh-modes" role="group" aria-label={t('networkTitle')}>
        <button aria-pressed={state.mode==='lan'} disabled={!!playing || !id || state.status==='starting'} onClick={()=>act({action:'mode',mode:'lan'})}>
          <Icon name="wifi" size={16}/>{t('lan')}
        </button>
        <button aria-pressed={state.mode==='internet'} disabled={!!playing || !id || state.status==='starting'}
          onClick={()=>{if(state.mode!=='internet') setDialog({kind:'internet'})}}>
          <Icon name="globe" size={16}/>{t('net')}<small>Beta</small>
        </button>
      </div>
      {!offline && <button className="btn ghost fh-power" disabled={!!playing || state.status==='starting'} onClick={()=>act({action:state.status==='ready'?'stop':'start'})}>
        {t(state.status==='ready'?'pause':state.status==='starting'?'loading':'reconnect')}
      </button>}
    </header>
    {!editing && banner}
    <div className="fh-grid">
      <div className="fh-left">
        <section className="fh-world-card">
          <div className="fh-scenery">
            <span className="fh-private"><Icon name="shield" size={16}/>{t('hostOnly')}</span>
            <div className="fh-stars" aria-hidden="true"/>
            <div className="fh-intro">
              <h2>{!playing?t('title'):playing.role==='guest'?t('visit')+' '+contacts.find(c=>c.id===playing.id)?.name:
                t(playing.ready?'hosting':'waiting')}</h2>
              <p>{t(offline?'offlineHint':!playing?'shareHint':playing.role==='guest'?'visitHint':playing.ready?'hostHint':'waitingHint')}</p>
            </div>
          </div>
          <div className="fh-launch">
            {offline ? <div className="fh-offline">
              <div><Icon name={state.mode==='lan'?'wifi':'globe'} size={19}/><span><b>{t(state.mode==='lan'?'lan':'net')}</b>
                <small>{t(state.mode==='lan'?'sameWifi':'wanHint')}</small></span></div>
              <button className="btn primary fh-connect" onClick={()=>act({action:'start'})}>
                <Icon name="link" size={17}/>{t('start')}
              </button>
            </div> : !playing ? optionsPanel():<>
              <div className="fh-running">{display && <ProfileArt profile={display}/>}
                <span><b>{display?.name}</b><small>{display ? engineName(display.engine) : playing.engine === 'java' ? 'Java' : 'Rust'} · {playing.version}</small></span>
              </div>
              <button className="btn danger" onClick={()=>setDialog({kind:'end'})}>{t(playing.role==='host'?'cancelShare':'disconnect')}</button>
            </>}
          </div>
        </section>
        <div className="fh-tip"><Icon name={offline?'shield':state.mode==='lan'?'wifi':'globe'} size={18}/>
          <span>{offline ? (window.visual.platform==='win32'?t('windowsNotice'):t('deviceInfo')) : t(state.mode==='lan'?'sameWifi':'wanHint')} {t('profileHint')}</span>
        </div>
      </div>
      <section className="fh-roster">
        <div className="fh-section-title">
          <h2>{t('roster')}</h2>
          <small>{online} {t('online')}</small>
          <div className="grow"/>
          {state.contacts.length>0 && !offline && <button className="fh-plus icon-btn" aria-label={t('add')} title={t('add')} disabled={!ready} onClick={()=>setDialog({kind:'add'})}><Icon name="plus" size={20}/></button>}
        </div>
        {state.pending || state.requesting ? <AddFriend state={state} act={act} ready={ready} t={t} now={now}/>:
          !state.contacts.length && <div className="fh-empty">
            <Companions/>
            <h3>{t('empty')}</h3>
            <p>{t(offline?'firstFriend':'emptyInfo')}</p>
            {!offline && <button className="btn primary" disabled={!ready} onClick={()=>setDialog({kind:'add'})}><Icon name="plus" size={17}/>{t('add')}</button>}
          </div>}
        {state.expires && <button className="fh-countdown" onClick={()=>setDialog({kind:'add'})}><Icon name="clock" size={16}/>{t('expiry')} {remaining(state.expires,now)}</button>}
        {state.contacts.length>0 && <div className="fh-list">
          {!playing && online>0 && contacts.some(c=>c.online && !c.offer) &&
            <p className="fh-party-tip">{t('stagedHelp')}</p>}
          {contacts.map(c=><article key={c.id} className={'fh-friend'+(c.online?' connected':'')+(c.offer?' offered':'')}>
            <div className="fh-person">
              <Face id={c.id}/>
              <div className="grow"><b>{c.name}</b>
                <small>{c.playing?t('playing'):c.invited?t(playing?.ready?'invited':'staged'):!c.online?t('away'):t('online')}</small>
                <code>{fingerprint(c.id)}</code>
              </div>
              {c.online && !playing && !c.offer && <button className="btn fh-mini fh-stage"
                aria-pressed={invites.includes(c.id)} disabled={busy||(!invites.includes(c.id)&&invites.length>=7)}
                onClick={()=>setInvites(ids=>ids.includes(c.id)?ids.filter(id=>id!==c.id):[...ids,c.id])}>
                <Icon name={invites.includes(c.id)?'check':'plus'} size={14}/>{t(invites.includes(c.id)?'staged':'stage')}
              </button>}
              {c.online && playing?.role==='host' && (playing.ready || c.invited) && !c.offer &&
                (c.invited?<button className="btn fh-mini" onClick={()=>setDialog({kind:'revoke',id:c.id})}>{t('revoke')}</button>:
                  <button className="btn primary fh-mini" onClick={()=>act({action:'invite',id:c.id})}>{t('invite')}</button>)}
              <button className="icon-btn danger" title={t('forget')} aria-label={t('forget')+' '+c.name} onClick={()=>setDialog({kind:'remove',id:c.id})}><Icon name="trash" size={16}/></button>
            </div>
            {c.offer && playing?.id!==c.id && <div className="fh-offer">
              <span>{t('offer')} · {c.offer.engine==='rust'?'Rust':'Java'} {c.offer.version}</span>
              <button className="btn primary fh-mini" disabled={busy || !!playing} onClick={()=>setDialog({kind:'join',id:c.id})}>{t('join')}</button>
              <button className="icon-btn" title={t('decline')} aria-label={t('decline')} onClick={()=>act({action:'ignore',id:c.id})}><Icon name="close" size={16}/></button>
            </div>}
          </article>)}
        </div>}
        {id && <footer className="fh-id" title={t('deviceInfo')}>
          <Icon name="shield" size={21}/><span><b>{t('device')}</b><small>{t('local')}</small></span>
          <code>{fingerprint(id)}</code>
        </footer>}
      </section>
    </div>
    {editing && <Modal title={t('add')} onClose={close} width={480} className="fh-modal">
      {banner}
      <AddFriend state={state} act={act} t={t} ready={ready} now={now}/>
      <div className="fh-tip"><Icon name="shield" size={18}/><span>{t('deviceInfo')}</span></div>
    </Modal>}
    {dialog?.kind==='internet' && <Confirm title={t('enable')} confirm={t('enable')} onClose={close}
      onConfirm={()=>{close();void act({action:'mode',mode:'internet'})}}>{t('internetInfo')}</Confirm>}
    {dialog?.kind==='join' && choice && loaded && <Modal title={t('join')+' · '+loaded.name} onClose={close} width={445} className="fh-modal">
      <div className="fh-join"><p>{choice.engine==='rust'?'Rust':'Java'} · {choice.version}</p>{optionsPanel(true)}</div>
    </Modal>}
    {dialog?.kind==='end' && <Confirm danger title={t(playing?.role==='guest'?'disconnect':'cancelShare')} confirm={t(playing?.role==='guest'?'disconnect':'cancelShare')} onClose={close}
      onConfirm={()=>{close();void act({action:'end'})}}>{t(playing?.role==='guest'?'leaveHint':'stopInfo')}</Confirm>}
    {dialog && (dialog.kind==='remove' || dialog.kind==='revoke') && loaded &&
      <Confirm danger title={t(dialog.kind==='remove'?'forget':'revoke')+' · '+loaded.name} confirm={t(dialog.kind==='remove'?'forget':'revoke')} onClose={close}
        onConfirm={()=>{close();void act({action:dialog.kind==='remove'?'remove':'revoke',id:loaded.id})}}>
        {t(dialog.kind==='remove'?'forgetHint':'revokeHint')}
      </Confirm>}
  </section>
}
