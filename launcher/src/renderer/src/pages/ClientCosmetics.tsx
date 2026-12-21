import { useEffect, useMemo, useRef, useState } from 'react'
import type { Account,CosmeticFile } from '../env'
import { clientDefaults,type ClientPreferences } from '../../../shared/client-preferences'
import { detectModel,fitArms,type SkinModel } from '../../../shared/skin-layout'
import { useLang, useT } from '../lib/i18n'
import { errorText } from '../lib/fehler'
import { catalog, clothes, copyName, type Clothes, type Product, type Shelf } from '../lib/catalog'
import { options,useShopText } from '../lib/shopText'
import { paintTile,skinPixels,starterSkins } from '../lib/skinArt'
import { Confirm,Search,useDismiss } from '../components/Controls'
import Icon from '../components/LauncherIcon'
import Modal from '../components/Modal'
import { mannequinUrl } from '../components/SkinView'
import { FittingRoom, ProductCard,kindText } from '../components/ShopDisplay'
import { petHues } from '../components/PetArt'
import PetSettings from '../components/PetSettings'
import SkinStudio from '../components/SkinStudio'
import Capes from './Capes'
import '../shop.css'

type Dialog='cape'|'pet'|'studio'|'rename'|'delete'|'general'|'online'|'info'
type SkinItem = Extract<Product,{file:CosmeticFile}>
const sites = [['NameMC','https://namemc.com/minecraft-skins'],['MinecraftSkins','https://www.minecraftskins.com/'],
  ['Planet MC','https://www.planetminecraft.com/skins/']]
const empty:Clothes={skins:[],capes:[],local:null,cape:null}
function stars(key:string):string[] {
  try {
    const value=JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(value)?value.filter(v=>typeof v==='string'):[]
  } catch {return []}
}

export type ShopProps = {account:Account; running:boolean; animate:boolean; skinsOnly?:boolean}

export default function ClientCosmetics({account,running,animate,skinsOnly=false}:ShopProps): JSX.Element {
  const t=useT(), l=useShopText(), labels=options[useLang()]
  const offline=account.type==='offline', favoriteKey='visual.favorites.'+account.id
  const [inventory,setInventory]=useState<Clothes>()
  const [settings,setSettings]=useState<ClientPreferences>()
  const [accountSkin,setAccountSkin]=useState<CosmeticFile>()
  const [favorites,setFavorites]=useState(()=>stars(favoriteKey))
  const [filter,setFilter]=useState<Shelf>(skinsOnly?'skin':'all')
  const [search,query]=useState('')
  const [focus,focusOn]=useState('')
  const [back,turn]=useState(false)
  const [manual,setManual]=useState<SkinModel>()
  const [decoded,decode]=useState<{url:string;pixels:Uint8ClampedArray;model:SkinModel}>()
  const [modal,open]=useState<Dialog>()
  const [editing,edit]=useState<CosmeticFile>()
  const [busy,lock]=useState(false)
  const [message,tell]=useState('')
  const [error,warn]=useState('')
  const [draft,setDraft]=useState('')
  const [more,setMore]=useState(false)
  const [web,setWeb]=useState(false)
  const actions=useDismiss(more,()=>setMore(false))
  const sources=useDismiss(web,()=>setWeb(false))
  const browser=useRef<HTMLDivElement>(null)
  const api=window.visual
  const items=inventory ?? empty
  const active=offline ? items.local : accountSkin
  const skin=active?.dataUrl || mannequinUrl(), model=active?.variant || 'classic'
  const wornCape=items.capes.find(c=>c.name===items.cape)?.dataUrl ?? null
  const products=useMemo(()=>catalog(items,labels.companions,petHues),[items,labels])
  const isWorn=(p:Product)=>p.kind==='pet'?!!settings?.miniMe && settings.miniMeArt===p.id
    :p.kind==='cape'?!p.stock && p.name===items.cape
    :active?.dataUrl===p.file.dataUrl && (!offline || p.name===active?.name)
  const show=(p:Product)=>{
    if (skinsOnly && p.kind!=='skin') return false
    if (filter==='favorites' && !favorites.includes(p.key)) return false
    if (filter==='mine' && !(p.kind==='skin'&&!p.stock)) return false
    if (filter!=='all' && filter!=='favorites' && filter!=='mine' && p.kind!==filter) return false
    return (p.name+' '+t(kindText[p.kind])).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  }
  const visible=products.filter(show)
  const selected=visible.find(p=>p.key===focus) ?? visible.find(isWorn) ?? visible[0]
  const picked=selected?.kind==='skin'?selected:undefined
  const ready=picked && decoded?.url===picked.file.dataUrl ? decoded : undefined
  const variant=manual ?? ready?.model ?? picked?.file.variant ?? 'classic'
  const adjusted=useMemo(()=>ready && variant!==ready.model
    ?paintTile(fitArms(ready.pixels,ready.model,variant)).toDataURL():undefined,[ready,variant])
  const pet=selected?.kind==='pet'?selected.id:settings?.miniMe?settings.miniMeArt:undefined
  const worn=selected && isWorn(selected)
  const cape=selected?.kind==='cape'?selected.file.dataUrl:wornCape
  const tabs:Shelf[]=skinsOnly?['skin','mine','favorites']:['all','skin','cape','pet','favorites']
  const resultLabel=(id:Shelf)=>id==='mine'?l('library'):id==='skin'&&skinsOnly?l('all'):
    id==='all'||id==='favorites'?l(id):t(kindText[id])

  useEffect(()=>{
    let live=true
    void clothes(account.id).then(c=>{if(live)setInventory(c)}).catch(e=>{if(live)warn(errorText(e,t))})
    void api.clientPreferences.get().then(c=>{if(live)setSettings(c)}).catch(e=>{if(live)warn(errorText(e,t))})
    if (!offline) void api.skins.textures().then(tex=>{
      if(live && tex.skin) setAccountSkin({name:account.name,dataUrl:tex.skin,variant:tex.slim?'slim':'classic'})
    }).catch(()=>{})
    return ()=>{live=false}
  },[account.id])
  useEffect(()=>{
    let live=true
    turn(selected?.kind==='cape')
    setMore(false)
    setManual(undefined)
    if (picked) {
      const url=picked.file.dataUrl
      void skinPixels(url).then(pixels=>{
        if(live) decode({url,pixels,model:picked.file.variant ?? detectModel(pixels)})
      }).catch(()=>{if(live)warn(t('error.invalidSkin'))})
    }
    return ()=>{live=false}
  },[selected?.key,picked?.file.dataUrl])
  useEffect(()=>{
    const id=setTimeout(()=>tell(''),3600)
    return ()=>clearTimeout(id)
  },[message])
  const reset=()=>{warn('');tell('')}
  const choose=(key:string)=>{reset();focusOn(key)}
  const go=(id:Shelf)=>{setFilter(id);choose('');query('');browser.current?.scrollTo(0,0)}
  function favorite(key:string) {
    const next=favorites.includes(key)?favorites.filter(k=>k!==key):[...favorites,key]
    setFavorites(next)
    try {localStorage.setItem(favoriteKey,JSON.stringify(next))} catch(e){warn(errorText(e,t))}
  }
  async function reload(skinName?:string) {
    const data=await clothes(account.id)
    setInventory(data)
    if (skinName) {
      const file=catalog(data,labels.companions,petHues).find(p=>p.kind==='skin'&&p.name===skinName&&!p.stock)
      go('skin');focusOn(file?.key || '')
    }
    window.dispatchEvent(new Event('visual-skin-changed'))
  }
  async function run(task:()=>Promise<void>) {
    if (busy) return
    lock(true);reset();setMore(false)
    try {await task()} catch(e){warn(errorText(e,t))}
    finally {lock(false)}
  }
  function close() { if(!busy) {open(undefined);warn('')} }
  function studio(file:CosmeticFile) {
    reset();edit({...file,name:copyName(file.name,items.skins)});open('studio')
  }
  async function saveCopy(title:string, data:string, shape:SkinModel, wear:boolean) {
    await run(async()=>{
      const next=await api.skins.save(copyName(title,items.skins),data,shape)
      if (wear&&offline) await api.skins.select(account.id,next.name,shape)
      await reload(next.name)
      open(undefined)
      tell(wear? t('looks.skinSaved',{name:next.name}):l('saved')+' · '+next.name)
    })
  }
  function add() {
    void run(async()=>{
      const item=await api.skins.add(t('skins.pickFile'))
      if (!item) return
      await reload(item.name)
      tell(t('skins.added',{name:item.name}))
    })
  }
  function modelName(name:string,model:SkinModel) {
    const suffix=' ('+t('skins.'+model)+')'
    return name.slice(0,40-suffix.length).trimEnd()+suffix
  }
  async function equipSkin(item:SkinItem) {
    if (!ready) return
    const file=adjusted
      ? items.skins.find(f=>f.dataUrl===adjusted&&f.variant===variant) ?? await api.skins.save(modelName(item.name,variant),adjusted,variant)
      : item.stock ? await api.skins.save(item.name,item.file.dataUrl,variant) : item.file
    if (offline) await api.skins.select(account.id,file.name,variant)
    else {
      await api.skins.apply(account.id,file.name,variant)
      setAccountSkin({...file,variant})
    }
    await reload(adjusted ? file.name : undefined)
    open(undefined)
    tell(t('looks.skinSaved',{name:file.name}))
  }
  function resetSkin() {
    void run(async()=>{
      await api.skins.select(account.id,null,'classic')
      await reload()
      tell(l('clear'))
    })
  }
  async function saveSettings(next:ClientPreferences) {
    if (running) throw Error(t('looks.closeGame'))
    setSettings(await api.clientPreferences.save(next))
    open(undefined);tell(t('ui.saved')+' · '+t('looks.applies'))
  }
  function equip() {
    if (!selected) return
    focusOn(selected.key)
    if (selected.kind==='skin') {
      if (!offline) {reset();open('online')}
      else if (worn && variant===model) resetSkin()
      else void run(()=>equipSkin(selected))
    } else if (selected.kind==='cape') {
      void run(async()=>{
        const name=worn?null:selected.stock?await api.capes.savePreset(selected.name,selected.file.dataUrl):selected.name
        await api.capes.setActive(name)
        await reload()
        tell(name?t('looks.active',{name}):t('capes.deactivated'))
      })
    } else if (settings && selected.kind==='pet') void run(()=>saveSettings({...settings,miniMe:!worn,miniMeArt:selected.id}))
  }
  const resetVariant=worn && variant===model
  const equipLabel=picked?offline?resetVariant?l('unequip'):l('applyLocal'):l('applyOnline'):l(worn?'unequip':'equip')
  const petLocked=selected?.kind==='pet' && (!settings||running)
  const duplicated=items.skins.some(s=>s.name!==picked?.name && s.name.toLowerCase()===draft.toLowerCase().trim())
  const rename=()=>void run(async()=>{
    if(!picked || !draft.trim() || duplicated) return
    const name=await api.skins.rename(picked.name,draft.trim())
    await reload(name);open(undefined);tell(t('ui.saved'))
  })
  const errorBox=error && <div role="alert" className="error">{error}</div>
  const hero= adjusted || picked?.file.dataUrl || skin
  const shape=picked?variant:model
  const chosen=selected?.kind==='pet'?selected.id:undefined
  return <section className="boutique">
    <header className="shop-head">
      <h1>{skinsOnly?t('skins.title'):l('shop')}</h1>
      <span className="free-label"><Icon name="sparkles" size={15}/>{l('allFree')}</span>
      <div className="grow"/>
      {skinsOnly ? <>
        <div className="searchdrop" ref={sources}>
          <button className="btn" aria-expanded={web} onClick={()=>setWeb(!web)}><Icon name="search" size={16}/>{t('skins.search')}</button>
          {web && <div className="popover actions-menu searchmenu">
            {sites.map(([label,url])=><button key={url} onClick={()=>{setWeb(false);void api.openExternal(url)}}>{t('skins.openSite',{name:label})}</button>)}
          </div>}
        </div>
        <button className="btn" onClick={()=>studio(active || starterSkins()[0])} disabled={busy}>
          <Icon name="edit" size={16}/>{active?l('editProfile'):l('blank')}
        </button>
      </> : <>
        <button className="icon-btn" title={t('looks.general')} aria-label={t('looks.general')} disabled={busy||!settings}
          onClick={()=>{ reset();open('general') }}><Icon name="tweaks" size={18}/></button>
        <button className="btn" disabled={busy} onClick={()=>{reset();open('cape')}}><Icon name="cape" size={17}/>{l('capeStudio')}</button>
      </>}
      <button className="btn primary" disabled={busy} onClick={add}><Icon name="upload" size={16}/>{skinsOnly?t('skins.import'):l('importSkin')}</button>
    </header>
    {!inventory && (error? errorBox : <div className="loading-view">{t('common.loading')}</div>)}
    {inventory && <div className="shop-layout">
      <div className="shop-browser">
        <div className="shop-filter">
          <div className="shop-tabs" role="group" aria-label={l('shop')}>
            {tabs.map(id=><button key={id} title={resultLabel(id)} aria-label={resultLabel(id)} aria-pressed={filter===id} onClick={()=>go(id)}>
              {id==='favorites'?<Icon name="star" size={18}/>:resultLabel(id)}
            </button>)}
          </div>
          <Search label={l('find')} value={search} onChange={v=>{query(v);choose('');browser.current?.scrollTo(0,0)}}/>
        </div>
        <div className="shop-scroll" ref={browser}>
          <div className="shop-grid">
            {visible.map(p=><ProductCard key={p.key} item={p} worn={isWorn(p)} favorite={favorites.includes(p.key)}
              selected={p.key===selected?.key} skin={skin} model={model} select={()=>choose(p.key)} toggle={()=>favorite(p.key)}/>)}
          </div>
          {!visible.length && <div className="empty-shelf">
            <Icon name={filter==='favorites'?'star':'search'} size={34}/>
            <p>{!search && filter==='favorites'?l('emptyStars'):!search && filter==='mine'?l('emptyMine'):l('nothing')}</p>
            <button className="btn" onClick={()=>go(skinsOnly?'skin':'all')}>{l('tryAgain')}</button>
          </div>}
        </div>
      </div>
      <aside className="shop-detail">
        <FittingRoom title={selected?.name??account.name} skin={hero} model={shape} cape={cape} pet={pet} settings={settings}
          back={back} turn={()=>turn(!back)} animate={animate} paused={!!modal}/>
        <div className="product-panel">
          <div className="row">
            <div className="grow">
              <small>{selected?t(kindText[selected.kind]):l('current')}</small>
              <h2 title={selected?.name??account.name}>{selected?.name??account.name}</h2>
            </div>
            {picked && <div className="searchdrop" ref={actions}>
              <button className="icon-btn" aria-label={l('more')} title={l('more')} aria-expanded={more} disabled={busy} onClick={()=>setMore(!more)}><Icon name="more"/></button>
              {more && <div className="popover actions-menu shop-more">
                <button onClick={()=>void run(async()=>{await api.skins.export(picked.name,hero)})}><Icon name="download" size={16}/>{l('export')}</button>
                {offline && items.local && <button onClick={resetSkin}><Icon name="refresh" size={16}/>{l('clear')}</button>}
                {!picked.stock && <>
                  <button onClick={()=>{setMore(false);setDraft(picked.name);open('rename')}}><Icon name="edit" size={16}/>{t('looks.rename')}</button>
                  <button className="danger" onClick={()=>{setMore(false);open('delete')}}><Icon name="trash" size={16}/>{t('common.delete')}</button>
                </>}
              </div>}
            </div>}
            {!picked && selected && <span className={'shop-state'+(worn?' equipped':'')}>{l(worn?'equipped':'free')}</span>}
          </div>
          {picked && <div className="option-row" role="group" aria-label={t('looks.variant')}>
            {(['classic','slim'] as const).map(v=><button key={v} disabled={busy||!ready}
              aria-pressed={variant===v} onClick={()=>setManual(v)}>{t('skins.'+v)}</button>)}
          </div>}
          {!modal && errorBox}
          {selected && <div className="product-buy">
            <button className={'btn grow'+(!worn||picked&&!resetVariant?' primary':'')} disabled={busy||petLocked||Boolean(picked&&(!ready||(!offline&&resetVariant)))} onClick={equip}>
              {busy?t('common.loading'):picked&&!offline&&resetVariant?l('equipped'):equipLabel}
            </button>
            {selected.kind!=='cape' && <button className="btn" disabled={busy||(picked?!ready:!settings)} onClick={()=>{
              reset()
              if (picked) studio({...picked.file,name:adjusted?modelName(picked.name,variant):picked.name,dataUrl:hero,variant})
              else open('pet')
            }}><Icon name={picked?'edit':'tweaks'} size={16}/>{l(picked?'edit':'configure')}</button>}
          </div>}
          <button className="shop-info" onClick={()=>{reset();open('info')}} title={l('help')}>
            <span>i</span>{selected?.kind==='pet' && running?t('looks.closeGame'):picked?offline?l('localHint'):l('helpAccount'):l('java')}
          </button>
        </div>
      </aside>
    </div>}
    {message && !modal && <div className="shop-toast" role="status"><Icon name="check" size={16}/>{message}</div>}
    {modal==='info' && <Modal title={l('help')} width={510} onClose={close} className="shop-explain">
      <h3>{t('skins.title')}</h3><p>{l('helpSkin')}</p><p>{l('helpAccount')}</p>
      <h3>{t('capes.title')} · {t('looks.companion')}</h3><p>{l('helpCape')} {t('looks.local')}</p>
    </Modal>}
    {modal==='cape' && <Modal title={l('capeStudio')} width={950} onClose={()=>{close();void run(()=>reload())}} className="cape-studio">
      <Capes/>
    </Modal>}
    {(modal==='pet'||modal==='general') && <PetSettings settings={settings??clientDefaults} id={modal==='pet'?chosen:undefined}
      skin={skin} model={model} close={close} running={running} busy={busy} error={error} save={v=>void run(()=>saveSettings(v))}/>}
    {modal==='studio' && editing && <SkinStudio source={editing} offline={offline} busy={busy} error={error} close={close} save={saveCopy}/>}
    {modal==='online' && picked && <Confirm title={l('applyOnline')} confirm={l('applyOnline')} onClose={close}
      onConfirm={()=>{open(undefined);void run(()=>equipSkin(picked))}}>
      {l('onlineHint')} <strong>{account.name} · {picked.name}</strong>
    </Confirm>}
    {modal==='delete' && picked && <Confirm danger title={t('common.delete')} confirm={t('common.delete')} onClose={close}
      onConfirm={()=>{open(undefined);void run(async()=>{await api.skins.remove(picked.name);focusOn('');await reload()})}}>
      {t('looks.remove',{name:picked.name})} {l('removeWarning')}
    </Confirm>}
    {modal==='rename' && <Modal title={t('looks.rename')} width={420} onClose={close} footer={<>
      <button className="btn" onClick={close} disabled={busy}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={busy||!draft.trim()||duplicated} onClick={rename}>{t('common.save')}</button>
    </>}>
      <input className="full" aria-label={t('looks.rename')} data-initial-focus maxLength={40} value={draft} onChange={e=>setDraft(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter')rename()}}/>
      {duplicated && <p className="error">{t('looks.used')}</p>}{errorBox}
    </Modal>}
  </section>
}
