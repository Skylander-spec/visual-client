import { useEffect, useState } from 'react'
import { distances, presets, switches, withPreset, studioPages, type StudioKey, type GameTools as Settings, type ToolsPanel } from '../../../shared/game-tools'
import type { Profile } from '../env'
import { scenes } from '../lib/appearance'
import { errorText } from '../lib/fehler'
import { useLang, useT } from '../lib/i18n'
import Icon from './LauncherIcon'
import Modal from './Modal'
import StudioPreview from './StudioPreview'
import NearPreview from './NearPreview'
import WorldPreview from './WorldPreview'
import UtilityPreview from './UtilityPreview'

const icons = { fps:'wave', cps:'mouse', keystrokes:'keyboard', coords:'compass', zoom:'search', crosshair:'crosshair' } as const
const modes = ['combat','explore','minimal'] as const
const modeIcons = ['crosshair','compass','min'] as const
const colors = [0x22d3ee,0x68efc8,0xffffff,0xfed766,0xff658a,0xc0a7ff]
function Preview({settings:s}:{settings:Settings}) {
  const t = useT()
  return <div className="game-preview" style={{backgroundImage:'url('+scenes[1].image+')'}} aria-label={t('tools.preview')}>
    <span className="preview-label">{t('tools.preview')}</span>
    <div className="preview-metrics" aria-hidden="true">
      {s.fps && <b>144 FPS</b>}{s.cps && <b>6 | 2 CPS</b>}
      {s.coords && <b>XYZ &nbsp; 48 &nbsp; 72 &nbsp; −16 &nbsp; / &nbsp; NW</b>}
      {s.keystrokes && <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div>}
    </div>
    <svg className="preview-reticle" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"
      style={{color:s.crosshair?'#'+s.crosshairColor.toString(16).padStart(6,'0'):'#fff'}}>
      {!s.crosshair ? <path d="M16 9v14M9 16h14" stroke="currentColor" strokeWidth="2"/> :
        s.crosshairStyle===2 ? <circle cx="16" cy="16" r="7" strokeWidth="2.5" stroke="currentColor" fill="none"/> :
          s.crosshairStyle===1 ? <circle cx="16" cy="16" r="3" fill="currentColor"/> :
            <path d="M16 4v8m0 8v8M4 16h8m8 0h8" stroke="currentColor" strokeWidth="2.5"/>}
    </svg>
    {s.zoom&&<span className="preview-zoom"><Icon name="search" size={14}/>{t('tools.wheel')}</span>}
  </div>
}

function StudioControls({s,page,change}:{s:Settings;page:number;change:(v:Partial<Settings>)=>void}){
  const t=useT(),lang=useLang()
  const n=lang==='de'?0:lang==='ru'?2:1
  const group=studioPages[page]
  const entries=group.items.map(item=>({...item,key:item.key as StudioKey}))
  return <div className="studio-controls">
    <div className="tool-presets">{group.presets.map(({name,values},i)=><button key={i}
      aria-pressed={entries.every(({key},j)=>s[key]===values[j])}
      onClick={()=>change(Object.fromEntries(entries.map(({key},j)=>[key,values[j]])))}>
      <Icon name={i===2?'refresh':i===1?'star':'layers'} size={15}/>{name[n]}
    </button>)}</div>
    {entries.map(item=>{
      const val=s[item.key]
      const cap=item.name[n]
      return <div key={item.key} className="studio-setting">
        <label htmlFor={'studio-'+item.key}>{cap}</label>
        {item.labels.length?
          <select value={val} id={'studio-'+item.key} onChange={e=>change({[item.key]:+e.target.value})}>
            {item.labels.map((label,j)=><option value={item.min+j} key={j}>{label[n]}</option>)}
          </select>:
          <div className="studio-slider">
            <input id={'studio-'+item.key} type="range" min={item.min} max={item.max} step={item.step}
              value={val} aria-valuetext={val+item.unit} onChange={e=>change({[item.key]:+e.target.value})}/>
            <output htmlFor={'studio-'+item.key}>{val}{item.unit}</output>
          </div>}
        <button className="studio-reset" title={t('tools.resetOne')} aria-label={t('tools.resetOne')+' '+cap}
          disabled={item.initial===val} onClick={()=>change({[item.key]:item.initial})}><Icon name="refresh" size={14}/></button>
      </div>
    })}
  </div>
}

export default function GameTools({profile,onClose}:{profile:Profile;onClose:()=>void}) {
  const t=useT(profile.engine)
  const lang=useLang()
  const [panel,setPanel]=useState<ToolsPanel>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [page,setPage]=useState(0)
  const locale=lang==='de'?0:lang==='ru'?2:1
  const [running,setRunning]=useState(false)
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let live=true
    const load=()=>window.visual.gameTools.get(profile.id).then(result=>{
      if(live) {setPanel(result);setError('')}
    }).catch(e=>{if(live) setError(errorText(e,t))})
    void load()
    void window.visual.launch.instances().then(n=>{if(live) setRunning(n>0)})
    const unbind=window.visual.launch.onInstances(({count})=>{
      if(!live) return
      setRunning(count>0)
      if(!count) void load()
    })
    return ()=>{live=false;unbind()}
  },[profile.id,lang,reload])
  const s=panel?.settings
  const support=panel?.support
  const native=support==='native'
  const blocked=support==='unsupported'||support==='unavailable'||support==='custom'
  const change=(v:Partial<Settings>)=>setPanel(prev=>prev&&({...prev,settings:{...prev.settings,...v}}))
  const save=async()=>{
    if(!s||busy||running||blocked) return
    setBusy(true);setError('')
    try { await window.visual.gameTools.save(profile.id,s);onClose() }
    catch(e){setError(errorText(e,t));setBusy(false)}
  }
  const range = s && !distances.includes(s.far) ? [...distances,s.far].sort((a,b)=>a-b) : distances
  const notice = error || (running?t('engine.toolsBusy'):'')
  return <Modal title={t('tools.quick')+' · '+profile.name} className="game-tools" width={888}
    onClose={()=>{if(!busy) onClose()}} footer={<>
      <span className="grow tool-footnote" role="status">{notice ? <span className="error">{notice}</span> :
        native?t('tools.native'):blocked?profile.mcVersion:t('tools.included')+' · '+profile.mcVersion}</span>
      <button className="btn ghost" onClick={onClose} disabled={busy}>{t(blocked?'common.close':'common.cancel')}</button>
      {s && !blocked && <button className="btn primary" onClick={save} disabled={busy||running}><Icon name="check" size={17}/>{t('common.save')}</button>}
    </>}>
    {!panel||!s ? error?<button className="btn" onClick={()=>setReload(reload+1)}><Icon name="refresh"/>{t('engine.refreshMods')}</button>:<p>{t('common.loading')}</p>:
    blocked ? <div className="tools-compatibility"><Icon name="keyboard" size={36}/><p>{t('tools.'+support)}</p></div> :
    <div className="studio-shell" data-motion={s.motionMenu!==0}>
    <div className="studio-pages" role="group" aria-label={t('tools.sections')}>
      {studioPages.map((group,i)=><button key={i} aria-pressed={i===page} onClick={()=>setPage(i)} title={group.description[locale]}>
        <span className={'studio-art cell-'+i}/><b>{group.title[locale]}</b>
      </button>)}
    </div>
    <div className="tool-columns" key={page}>
      <div className="tool-left">
        {page===0?<Preview settings={s}/>:page===8?<WorldPreview s={s} locale={locale}/>:page===6?<NearPreview s={s} locale={locale} change={change}/>:page===4||page===5?<UtilityPreview s={s} page={page} locale={locale}/>:<StudioPreview page={page} s={s}/>}
        <div className="tools-key">
          <kbd>{t('tools.key')}</kbd>
          <span>{t('tools.menu')}</span>
          {!native && <input type="checkbox" checked={s.menuKey} aria-label={t('tools.key')} onChange={e=>change({menuKey:e.target.checked})}/>}
        </div>
        {page>0 ? <p className="studio-description">{studioPages[page].description[locale]}</p>: native ? <details className="game-limits" open>
          <summary>{t('tools.render')}</summary>
          <label><span>{t('tools.detail')}<b>{s.renderDistance}</b></span>
            <input type="range" min="2" max="64" aria-label={t('tools.detail')} value={s.renderDistance} onChange={e=>change({renderDistance:+e.target.value})}/></label>
          <label><span>{t('tools.far')}<b>{s.far?s.far.toLocaleString(lang):t('tools.off')}</b></span>
            <input type="range" min="0" max={range.length-1} aria-label={t('tools.far')} aria-valuetext={String(s.far)}
              value={range.indexOf(s.far)} onChange={e=>change({far:range[+e.target.value]})}/></label>
          <label className="tool-quality"><input type="checkbox" checked={s.reduced} onChange={e=>change({reduced:e.target.checked})}/>{t('tools.reduced')}</label>
          {(s.renderDistance>32||s.far>1024)&&<p className="tools-warning">{t('tools.high')}</p>}
        </details>:
        <div className="tool-connector">
          <label className="studio-enable">
            <input type="checkbox" checked={s.builtIn} onChange={e=>change({builtIn:e.target.checked})}/>
            <b>{t('tools.builtIn')}</b>
          </label>
          <p>{t('tools.'+support)}</p>
          {panel.legacy&&<p>{t('tools.legacy')}</p>}
        </div>}
        {page>0&&!native&&!s.builtIn&&<label className="studio-enable">
          <input type="checkbox" checked={s.builtIn} onChange={e=>change({builtIn:e.target.checked})}/>{t('tools.builtIn')}
        </label>}
      </div>
      <div className="tool-right">
        {page>0?<StudioControls s={s} page={page} change={change}/>:<>
        <div className="tool-presets">{modes.map((mode,n)=><button key={mode}
          aria-pressed={switches.every((k,i)=>s[k]===presets[mode][i])} onClick={()=>change(withPreset(s,mode))}>
          <Icon name={modeIcons[n]} size={15}/>{t('tools.'+mode)}</button>)}</div>
        <div className="tool-switches">{switches.map((k,i)=><button key={k} aria-pressed={s[k]} onClick={()=>change({[k]:!s[k]})}>
          <Icon name={icons[k]} size={19}/><span>{t('tools.'+k)}</span><kbd>{i+1}</kbd><i/></button>)}</div>
        <div className="reticle-row">
          <div>{['cross','dot','ring'].map((shape,n)=><button key={n} title={t('tools.'+shape)} aria-label={t('tools.'+shape)}
            aria-pressed={s.crosshair&&s.crosshairStyle===n} onClick={()=>change({crosshair:true,crosshairStyle:n})}>
            {n===0?<Icon name="crosshair" size={17}/>:<i className={'shape-'+shape}/>}</button>)}</div>
          <div>{colors.map(c=><button key={c} title={'#'+c.toString(16).padStart(6,'0')} aria-label={t('tools.color')+' #'+c.toString(16)}
            aria-pressed={s.crosshair && s.crosshairColor===c} onClick={()=>change({crosshair:true,crosshairColor:c})}
            style={{backgroundColor:'#'+c.toString(16).padStart(6,'0')}}/>)}</div>
        </div>
        {native&&<p className="tool-limit-note">{t('tools.limit')}</p>}
        </>}
      </div>
    </div>
    </div>}
  </Modal>
}
