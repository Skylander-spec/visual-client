import { useState, type CSSProperties } from 'react'
import { studioPages, type GameTools } from '../../../shared/game-tools'
import grades from '../../../shared/art/visual-grades.png'

const markers = Array.from({length: 9}, (_, i) => i)
const specks = Array.from({length: 16}, (_, i) => ({
  left: (6 + i * 37 % 91)+'%', top: (15 + i * 29 % 70)+'%',
  animationDelay: -(i * 3.21 % 4)+'s', animationDuration: (3 + i % 4)+'s'
}))

/** Same original scene and colour transforms as the two in-game Studio renderers.
 * Dragging the comparison never changes the profile's actual intensity. */
export default function WorldPreview({s,locale}:{s:GameTools;locale:number}) {
  const [split,setSplit] = useState(43)
  const [picked,setPicked] = useState(3)
  const grade = studioPages[8].items[0].labels[s.worldGrade][locale]
  const compare = s.worldGrade!==0 && s.worldStrength>0
  const label = ['Original und Vorschau vergleichen','Compare original and preview','Сравнить оригинал и результат'][locale]
  const original = studioPages[8].presets[1].name[locale]
  const style = {
    '--split': split+'%', '--selection': picked, '--art': 'url("'+grades+'")',
    '--dust': ['transparent','#fffa87','#ff8239','#d6c6ff'][s.worldAura]
  } as CSSProperties
  return <>
    <div className="game-preview world-example" style={style}>
      <div className="world-grade" />
      {compare&&<>
        <div className="world-grade" style={{backgroundPosition: s.worldGrade * 25+'% center',
          clipPath:'inset(0 0 0 var(--split))', opacity: s.worldStrength/100}}/>
        <span className="world-divider" aria-hidden="true"><b>‹ ›</b></span>
        <input type="range" min="5" max="95" value={split} aria-label={label}
          aria-valuetext={original+' '+split+'%'} onChange={e=>setSplit(+e.target.value)}/>
      </>}
      {!!s.worldAura && <div className="world-specks" aria-hidden="true">{specks.map((pos,i)=><i key={i} style={pos}/>)}</div>}
      <span className="preview-label world-before">{original}</span>
      {compare&&<span className="preview-label">{grade} · {s.worldStrength}%</span>}
      {!!s.worldStatus&&<span className="world-status">Visual{s.worldStatus===2?' · FPS · Ping':''}</span>}
      <div className={'world-slots bar-'+s.worldHotbar+' glide-'+s.worldGlide} role="group"
        aria-label={studioPages[8].items[3].name[locale]}>
        {markers.map(i=><button type="button" key={i} aria-pressed={i===picked} onClick={()=>setPicked(i)}
          aria-label={studioPages[8].items[3].name[locale]+' '+(i+1)}>{i+1}</button>)}
      </div>
    </div>
    <p className="studio-caption">{(compare?
      ['Trennlinie ziehen oder einen Slot anklicken.','Drag the divider or click a slot.','Перетащи границу или выбери ячейку.']:
      ['Wähle eine Farbwelt zum Vergleichen. Die Slots kannst du direkt testen.','Pick a colour style to compare. Click a slot to try it.','Выбери цветовой стиль для сравнения. Ячейки можно проверить сразу.'])[locale]}</p>
  </>
}
