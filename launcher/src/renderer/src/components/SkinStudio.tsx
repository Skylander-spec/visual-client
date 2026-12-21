import { useEffect,useMemo,useRef,useState, type PointerEvent } from 'react'
import type { CosmeticFile } from '../env'
import { faces,parts,offset,uv,fitArms, type Face,type Part,type SkinModel } from '../../../shared/skin-layout'
import { pixel,stroke,palette,baseOnly,type Brush,type Point,type Frame } from '../lib/skinPaint'
import { paintTile,skinPixels } from '../lib/skinArt'
import { useShopText } from '../lib/shopText'
import { useT } from '../lib/i18n'
import SkinView from './SkinView'
import Modal from './Modal'
import Icon from './LauncherIcon'
import { Confirm } from './Controls'

const swatches=['#ffffff','#dddef2','#9c98b6','#464360','#151425','#ffabad','#ff456e','#eb6334','#ffcb64','#f7a4ec','#a07fff','#607bff','#36ceff','#4fdfb8','#abe962']
const tools=[['draw','edit'],['fill','fill'],['pick','pick'],['erase','eraser'],['replace','swap']] as const
const pos=(p:Point,r:{x:number;y:number})=>offset(r.x+p.x,r.y+p.y)

export default function SkinStudio({source,offline,save,close,busy,error}:{
  source:CosmeticFile;offline:boolean;save:(title:string,data:string,model:SkinModel,wear:boolean)=>Promise<void>
  close:()=>void;busy:boolean;error:string
}) {
  const t=useT(), l=useShopText()
  const [name,title]=useState(source.name.slice(0,40))
  const [part,selectPart]=useState<Part>('head')
  const [face,selectFace]=useState<Face>('front')
  const [layer,selectLayer]=useState(false)
  const [cursor,setCursor]=useState(0)
  const [brush,tool]=useState<Brush>('draw')
  const [color,setColor]=useState('#ff456e')
  const [hide,hideLayer]=useState(false)
  const [discard,confirm]=useState(false)
  const [failed,fail]=useState(false)
  const [frames,history]=useState<Frame[]>([])
  const [index,seek]=useState(0)
  const [draft,drawing]=useState<Frame>()
  const [back,turn]=useState(false)
  const drag=useRef<{last:Point;frame:Frame;pointer:number}>()
  const frame=draft ?? frames[index]
  const model=frame?.model??source.variant??'classic'
  const r=uv(part,face,layer,model), base=uv(part,face,false,model)
  const colors=useMemo(()=>frame ? palette(frame.pixels):[],[frame])
  const preview=useMemo(()=>frame?paintTile(!layer&&hide?baseOnly(frame):frame.pixels).toDataURL():source.dataUrl,[frame,layer,hide])
  const switchFace=(next:Face)=>{selectFace(next);if(next==='front'||next==='back')turn(next==='back')}
  useEffect(()=>{
    let live=true
    void skinPixels(source.dataUrl).then(pixels=>{
      if(live) history([{pixels,model:source.variant??'classic'}])
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[source])
  const canUndo=index>0, canRedo=index<frames.length-1
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if (discard||busy||drag.current||(!e.ctrlKey&&!e.metaKey)||e.target instanceof HTMLInputElement) return
      const k=e.key.toLowerCase()
      if(k!=='z'&&k!=='y')return
      e.preventDefault()
      if(k==='y'||e.shiftKey){if(canRedo)seek(i=>i+1)}
      else if(canUndo)seek(i=>i-1)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[canUndo,canRedo,discard,busy])
  function commit(next:Frame) {
    if(!frame||next===frames[index] || (next.pixels===frames[index].pixels && next.model===frames[index].model))return
    const list=[...frames.slice(0,index+1),next].slice(-65)
    history(list);seek(list.length-1)
  }
  function mark(end:Point,pointer?:number,pick=false) {
    if(!frame||busy)return
    if(brush==='pick'||pick) {
      const current=pixel(frame.pixels,pos(end,r))||pixel(frame.pixels,pos(end,base))
      if(current){setColor(current);tool('draw')}
      return
    }
    const previous=drag.current
    const initial=previous?.frame??frame
    const pixels=stroke(initial.pixels,r,brush,color,end,previous?.last)
    const next={pixels,model}
    if(pointer===undefined||brush==='fill'||brush==='replace') commit(next)
    else { drag.current={last:end,frame:next,pointer};drawing(next) }
  }
  function paint(e:PointerEvent<HTMLDivElement>,start:boolean) {
    if (busy||!frame||!e.isPrimary||(!start&&drag.current?.pointer!==e.pointerId))return
    const box=e.currentTarget.getBoundingClientRect()
    const x=Math.floor((e.clientX-box.left)*r.w/box.width),y=Math.floor((e.clientY-box.top)*r.h/box.height)
    if(x<0||y<0||x>=r.w||y>=r.h)return
    if(start)e.currentTarget.setPointerCapture(e.pointerId)
    else if(drag.current?.last.x===x && drag.current.last.y===y)return
    mark({x,y},e.pointerId,e.button===2||e.altKey)
  }
  function end(e:PointerEvent<HTMLDivElement>) {
    if(drag.current?.pointer!==e.pointerId)return
    commit(drag.current.frame);drag.current=undefined;drawing(undefined)
  }
  const done=(wear:boolean)=>{if(frame&&name.trim()&&!busy) void save(name.trim(),paintTile(frame.pixels).toDataURL(),model,wear)}
  const exit=()=>{ if(!busy) { if(canUndo||draft||frames.length===65||name!==source.name.slice(0,40))confirm(true);else close() } }
  const pick=(c:string)=>{setColor(c);if(brush==='pick'||brush==='erase')tool('draw')}
  const swatch=(c:string)=><button key={c} className="paint-color" title={c} aria-label={c}
    aria-pressed={color===c} style={{background:c}} onClick={()=>pick(c)}/>
  return <Modal title={l('studio')} width={960} className="skin-studio" onClose={exit}
    footer={<>
      <input className="grow" maxLength={40} aria-label={l('skinName')} placeholder={l('skinName')} value={name}
        onChange={e=>title(e.target.value)} disabled={busy}/>
      <button className="btn" onClick={exit} disabled={busy}>{t('common.cancel')}</button>
      <button className={'btn'+(offline?'':' primary')} disabled={busy||!frame||!name.trim()} onClick={()=>done(false)}>
        <Icon name="duplicate" size={16}/>{l('copy')}
      </button>
      {offline && <button className="btn primary" disabled={busy||!frame||!name.trim()} onClick={()=>done(true)}>{l('wearCopy')}</button>}
    </>}>
    {(error||failed) && <p className="error" role="alert">{error||t('error.invalidSkin')}</p>}
    {frame && <div className="studio-columns">
      <div className="studio-preview">
        <div className="paint-model">
          <SkinView name={name} preview={preview} variant={model} animate={false} back={back}/>
          <button className="room-turn" onClick={()=>turn(!back)} aria-label={l('rotation')} title={l('rotation')}><Icon name="rotate" size={21}/></button>
        </div>
        <div className="option-row" role="group" aria-label={t('looks.variant')}>
          {(['classic','slim'] as const).map(v=><button key={v} disabled={busy} aria-pressed={model===v}
            onClick={()=>{if(model!==v)commit({pixels:fitArms(frame.pixels,model,v),model:v})}}>{t('skins.'+v)}</button>)}
        </div>
      </div>
      <div className="studio-board">
        <div className="row paint-face">
          <select aria-label={l('part')} className="grow" value={part} onChange={e=>selectPart(e.target.value as Part)}>{parts.map(v=><option key={v} value={v}>{l(v)}</option>)}</select>
          <select aria-label={l('side')} value={face} onChange={e=>switchFace(e.target.value as Face)}>{faces.map(v=><option key={v} value={v}>{l(v)}</option>)}</select>
        </div>
        <div className="paint-grid-wrap">
          <div className="paint-grid" role="group" aria-label={l('paint')} onContextMenu={e=>e.preventDefault()}
            style={{gridTemplateColumns:'repeat('+r.w+',1fr)',gridTemplateRows:'repeat('+r.h+',1fr)',aspectRatio:r.w+'/'+r.h,width:100*Math.min(1,r.w/r.h)+'%'}}
            onPointerDown={e=>paint(e,true)} onPointerMove={e=>paint(e,false)} onPointerUp={end} onPointerCancel={end}
            onLostPointerCapture={end}>
            {Array.from({length:r.w*r.h},(_,i)=>{
              const pt={x:i%r.w,y:Math.floor(i/r.w)}
              const value=pixel(frame.pixels,pos(pt,r))
              return <button key={i} style={{backgroundColor:value||pixel(frame.pixels,pos(pt,base)),opacity:layer && !value ? .42 : 1}}
                aria-label={l(part)+' '+(pt.x+1)+' × '+(pt.y+1)+' '+value}
                tabIndex={Math.min(cursor,r.w*r.h-1)===i?0:-1}
                onFocus={()=>setCursor(i)}
                onKeyDown={e=>{
                  const keys:Record<string,number>={
                    ArrowUp:i-r.w, ArrowDown:i+r.w, ArrowLeft:i-Number(pt.x>0), ArrowRight:i+Number(pt.x<r.w-1),
                    Home:i-pt.x, End:i-pt.x+r.w-1
                  }
                  if(!Object.hasOwn(keys,e.key))return
                  e.preventDefault()
                  const target=e.currentTarget.parentElement?.children[keys[e.key]]
                  if(target instanceof HTMLButtonElement)target.focus()
                }}
                onClick={e=>{if(e.detail===0)mark(pt)}}/>
            })}
          </div>
        </div>
        <div className="paint-help">{l(brush==='replace'?'replaceHint':layer?'helpPaint':'changeHint')}</div>
      </div>
      <div className="studio-tools">
        <div className="row">
          <h3 className="grow">{l(brush)}</h3>
          <button className="icon-btn" disabled={!canUndo||busy} title={l('undo')} aria-label={l('undo')} onClick={()=>seek(index-1)}><Icon name="undo" size={17}/></button>
          <button className="icon-btn" disabled={!canRedo||busy} title={l('redo')} aria-label={l('redo')} onClick={()=>seek(index+1)}><Icon name="redo" size={17}/></button>
        </div>
        <div className="paint-brushes">
          {tools.map(([key,icon])=><button key={key} aria-label={l(key)} title={l(key)} aria-pressed={brush===key}
            disabled={key==='erase'&&!layer} onClick={()=>tool(key)}><Icon name={icon} size={19}/></button>)}
        </div>
        <div className="option-row layer-switch">
          {[false,true].map(v=><button key={String(v)} aria-pressed={layer===v} onClick={()=>{selectLayer(v);if(!v&&brush==='erase')tool('draw')}}>
            {l(v?'overlay':'base')}</button>)}
        </div>
        <label className="hide-paint-layer"><input type="checkbox" checked={!layer && hide} disabled={layer} onChange={e=>hideLayer(e.target.checked)}/>{l('hideLayer')}</label>
        <label className="paint-selected"><input type="color" aria-label={l('custom')} value={color} onChange={e=>pick(e.target.value)}/>
          <b>{color.toUpperCase()}</b><Icon name="edit" size={14}/></label>
        <div className="paint-palette">{swatches.map(swatch)}</div>
        <small>{l('skinColors')}</small>
        <div className="paint-palette">{colors.map(swatch)}</div>
      </div>
    </div>}
    {discard && <Confirm danger title={l('discard')} confirm={l('discardBtn')} onClose={()=>confirm(false)} onConfirm={close}>
      {l('lose')}
    </Confirm>}
  </Modal>
}
