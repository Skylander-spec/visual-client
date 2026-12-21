import type { CSSProperties } from 'react'
import type { Product } from '../lib/catalog'
import type { ClientPreferences } from '../../../shared/client-preferences'
import type { SkinModel } from '../../../shared/skin-layout'
import { useT } from '../lib/i18n'
import { useShopText } from '../lib/shopText'
import Icon from './LauncherIcon'
import { PetArt } from './PetArt'
import { SkinArt } from './SkinArt'
import SkinView from './SkinView'

export const kindText={pet:'looks.companion',skin:'skins.title',cape:'capes.title'}
export function ProductCard({item,selected,worn,favorite,skin,model,select,toggle}:{
  item:Product; selected:boolean; worn:boolean; favorite:boolean; skin:string; model:SkinModel
  select:()=>void;toggle:()=>void
}) {
  const t=useT(), l=useShopText()
  const label=t(kindText[item.kind])
  return <article className={'shop-card'+(selected?' selected':'')} style={{'--hue':item.hue} as CSSProperties}>
    <button className="shop-pick" aria-pressed={selected} title={item.name} onClick={select}>
      <span className={'shop-art show-'+item.kind} aria-hidden="true">
        {item.kind==='pet'?<PetArt id={item.id} skin={skin} model={model}/>
          :item.kind==='skin'?<SkinArt data={item.file.dataUrl} model={item.file.variant}/>
          :<span className="shop-cape"><img src={item.file.dataUrl} alt=""/></span>}
      </span>
      <span className="shop-card-info">
        <b>{item.name}</b>
        <span><span>{label}</span>{worn?<em className="shop-worn"><Icon name="check" size={14}/>{l('equipped')}</em>:<em>{l('free')}</em>}</span>
      </span>
    </button>
    <button className="shop-star" aria-pressed={favorite} title={l(favorite?'unfavorite':'favorite')}
      aria-label={l(favorite?'unfavorite':'favorite')+' · '+item.name} onClick={toggle}>
      <Icon name="star" size={16}/>
    </button>
  </article>
}

export function FittingRoom({title,skin,model,cape,pet,settings,back,turn,animate,paused}:{
  title:string;skin:string;model:SkinModel;cape:string|null;pet?:number;settings?:ClientPreferences
  back:boolean;turn:()=>void;animate:boolean;paused:boolean
}) {
  const t=useT(), l=useShopText()
  const pos=settings?.miniMePos ?? 3
  const size=(settings?.miniMeSize ?? 35)/35
  return <div className={'fitting-room'+(animate&&!paused?' alive':'')+(pet!==undefined && pos===0?' on-head':'')}>
    <span className="room-caption">{t('looks.preview')}</span>
    <div className="room-stage">
      <div className="room-base"/>
      <div className="room-model">
        <SkinView name={title} animate={animate} paused={paused} preview={skin} variant={model} cape={cape} back={back}/>
        {pet!==undefined && <div className={'room-pet pos-'+pos+(back?' behind':'')} style={{'--size':Math.min(1.38,Math.max(.65,size))} as CSSProperties}>
          <PetArt id={pet} skin={skin} model={model} hat={settings?.miniMeHut} scarf={settings?.miniMeScarf}
            wings={settings?.miniMeFluegel} shoes={settings?.miniMeShoes}/>
        </div>}
      </div>
    </div>
    <button className="room-turn" onClick={turn} title={l('rotation')} aria-label={l('rotation')} aria-pressed={back}>
      <Icon name="rotate" size={20}/>
    </button>
  </div>
}
