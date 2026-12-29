import type { CSSProperties } from 'react'
import { studioPages, type GameTools } from '../../../shared/game-tools'

const light=['#50fdca','#ffba3f','#b589ff','#ff6890','#6cd6ff']
const names=['Luna','Kai','Nova','Oslo','Pico']

// Five fictional contacts, never profile or server data. Use the same heading convention as in-game.
export default function NearPreview({s,locale,change}:{s:GameTools;locale:number;change:(v:Partial<GameTools>)=>void}){
  const mode=s.nearMode||3
  const rows=names.map((name,i)=>{
    const horizontal=s.nearRadius*(.20+i*.15), elevation=i%2?-1:2
    const d=Math.hypot(horizontal,elevation)
    return {name,team:i%2===1, d:(d<10?d.toFixed(1):Math.round(d))+' m',
      height:elevation===2?'+2':'', angle:i*2.35+.75, radius:6+horizontal/s.nearRadius*30}
  }).filter(p=>s.nearFilter===0||p.team===(s.nearFilter===1)).slice(0,s.nearLimit)
  const corner=['tl','tr','bl','br'][s.nearCorner]
  const style={'--near-color':light[s.motionColor],'--near-time':(4.1*100/s.motionSpeed)+'s',
    '--near-light':s.motionGlow/100} as CSSProperties
  return <>
    <div className={'game-preview near-sample corner-'+corner+(s.motionMenu?'':' near-still')} style={style}>
      <span className="near-demo-label">{['Beispiel','Example','Пример'][locale]}</span>
      <div className={'near-tile near-mode-'+mode}>
        <strong><i/>{studioPages[6].title[locale]}<span>{s.nearRadius} m</span></strong>
        {!!(mode&2)&&<div className="near-dial" aria-hidden="true">
          <div className="near-dial-beam"/><b>▲</b>
          {rows.map((r,i)=><i key={r.name} className={r.team?'ally':i?'other':''}
            style={{transform:'translate(-50%, -50%) rotate('+r.angle+'rad) translateY(-'+r.radius+'px)'}}/>)}
        </div>}
        {!!(mode&1)&&rows.map((r,i)=><div className="near-entry" key={r.name}>
          <i className="near-face" aria-hidden="true">{s.nearDetail===2?'•':r.name[0]}</i>
          <b>{s.nearDetail===2?'#0'+(i+1):r.name}</b>
          <small>{s.nearDetail===1?r.height:''}</small><strong>{r.d}</strong>
          <span className={'near-direction'+(r.team?' ally':'')} style={{transform:'rotate('+r.angle+'rad)'}}>↑</span>
        </div>)}
      </div>
    </div>
    <div className="studio-actions">
      <button onClick={()=>change({nearMode:s.nearMode?0:3})}>
        {(s.nearMode?['Ausschalten','Turn off','Выключить']:['Nähe aktivieren','Enable Near','Включить радар'])[locale]}
      </button>
    </div>
  </>
}
