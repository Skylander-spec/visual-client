import { useState } from 'react'
import { studioPages, type GameTools } from '../../../shared/game-tools'
import { useT } from '../lib/i18n'
import Icon from './LauncherIcon'

const palette=['#50fdca','#ffba3f','#b589ff','#ff6890','#6cd6ff']
const limit=(v:number)=>Math.min(.94,Math.max(.06,v))

/** A local training surface. No pointer capture or changes to the system mouse. */
export default function UtilityPreview({s,page,locale}:{s:GameTools;page:number;locale:number}){
  const t=useT()
  const [pointer,setPointer]=useState({x:.68,y:.39,alt:false})
  const [mode,setMode]=useState(0)
  const map=page===5
  const factor=mode===2||pointer.alt?s.focusPrecision/100:mode===1?s.focusZoom/100:1
  const gain=s.focusBase/100*factor
  const x=limit(.5+(pointer.x-.5)*(map?1:gain))
  const y=limit(.5+(pointer.y-.5)*(map?1:gain*s.focusVertical/100))
  const color=palette[s.navColor]
  const labels=studioPages[5].items
  const half=Math.round(s.navSpan/128*82)+12
  const id=map?'map':'focus'
  return <>
    <div className={'game-preview studio-demo studio-utility '+id} aria-label={t('tools.preview')}
      onPointerMove={event=>{
        const r=event.currentTarget.getBoundingClientRect()
        setPointer({x:(event.clientX-r.left)/r.width,y:(event.clientY-r.top)/r.height,alt:event.altKey})
      }} onPointerLeave={()=>setPointer({x:.68,y:.39,alt:false})}>
      <div className="utility-grid"/>
      {map&&s.navBoundary>0&&<div className="utility-boundary" style={{width:half*2,height:half*1.52}}/>}
      <span className="utility-origin"/>
      {map?s.navTracker>0&&<span className="utility-pin" style={{left:x*100+'%',top:y*100+'%',color}}>
        <Icon name="star" size={18}/></span>:
        <span className={'utility-target shape-'+s.focusIndicator} style={{left:x*100+'%',top:y*100+'%'}}/>}
      <span className="utility-label">{t('tools.preview')}</span>
      <span className="preview-label">{map?
        (s.navTracker?labels[1].labels[s.navKind][locale]:labels[0].labels[0][locale]) + (s.navBoundary?'  ·  '+s.navSpan+' m':''):
        'X '+Math.round(gain*100)+'%  ·  Y '+Math.round(gain*s.focusVertical)+'%'}</span>
    </div>
    {!map&&<div className="studio-actions">
      {[t('tools.preview'), 'C · '+t('tools.zoom'), 'Alt'].map((v,i)=>
        <button key={i} aria-pressed={i===mode} onClick={()=>setMode(i)}>{v}</button>)}
    </div>}
  </>
}
