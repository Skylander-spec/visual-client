import { useState } from 'react'
import type { ClientPreferences } from '../../../shared/client-preferences'
import { useT,useLang } from '../lib/i18n'
import { useShopText,options } from '../lib/shopText'
import { PetArt } from './PetArt'
import { Switch } from './Controls'
import Modal from './Modal'
import Icon from './LauncherIcon'
import type { SkinModel } from '../../../shared/skin-layout'

export default function PetSettings({settings,id,skin,model,close,save,busy,running,error}:{
  settings:ClientPreferences;id?:number;skin:string;model:SkinModel;close:()=>void
  save:(v:ClientPreferences)=>void;busy:boolean;running:boolean;error:string
}) {
  const t=useT(), l=useShopText(), labels=options[useLang()]
  const [values,set]=useState(id===undefined?settings:{...settings,miniMe:true,miniMeArt:id})
  const update=(patch:Partial<ClientPreferences>)=>set({...values,...patch})
  const toggle=(key:keyof ClientPreferences,label:string)=><Switch label={t('looks.'+label)}
    checked={!!values[key]} disabled={busy} onChange={value=>update({[key]:value})}/>
  const choice=(key:keyof ClientPreferences,label:string,items:string[])=><label className="field">{t('looks.'+label)}
    <select value={Number(values[key])} onChange={e=>update({[key]:Number(e.target.value)})} disabled={busy}>
      {items.map((s,i)=><option key={i} value={i}>{s}</option>)}
    </select>
  </label>
  return <Modal title={id===undefined?t('looks.general'):labels.companions[id]} width={id===undefined?450:750}
    onClose={()=>{if(!busy)close()}} className="pet-settings"
    footer={<>
      <span className="grow muted" role="status">{running?t('looks.closeGame'):t('looks.applies')}</span>
      <button className="btn" onClick={close} disabled={busy}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={busy||running} onClick={()=>save(values)}>
        <Icon name="check" size={16}/>{id===undefined||!values.miniMe?t('common.save'):l('equip')}
      </button>
    </>}>
    {error && <p className="error" role="alert">{error}</p>}
    {id===undefined ? <>
      {toggle('zoom','zoom')}{toggle('customTitle','menu')}{toggle('fps','fps')}{toggle('keystrokes','keys')}
    </> : <div className="pet-config">
      <div className="pet-pose">
        <PetArt id={id} skin={skin} model={model} hat={values.miniMeHut} scarf={values.miniMeScarf}
          shoes={values.miniMeShoes} wings={values.miniMeFluegel}/>
        {toggle('miniMe','choose')}
      </div>
      <div>
        <div className="form-grid">
          {choice('miniMePos','position',labels.positions)}
          {choice('miniMeFlight','motion',labels.motions)}
          {choice('miniMeHut','hat',labels.hats)}
          <label className="field">{t('looks.size')} · {values.miniMeSize}%
            <input type="range" min="15" max="70" value={values.miniMeSize} disabled={busy}
              onChange={e=>update({miniMeSize:Number(e.target.value)})}/>
          </label>
          {id===0 && <>{choice('miniMeScarf','scarf',labels.scarves)}{choice('miniMeShoes','shoes',labels.shoes)}</>}
        </div>
        {toggle('miniMeSitzt','sit')}{id===0 ? toggle('miniMeFluegel','wings') : <p className="muted">{l('morePet')}</p>}
      </div>
    </div>}
  </Modal>
}
