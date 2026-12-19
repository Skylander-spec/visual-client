import { useEffect, useState } from 'react'
import { companions, hats, type ClientPreferences } from '../../../shared/client-preferences'
import { useLang, useT } from '../lib/i18n'
import { errorText } from '../lib/fehler'
import { Switch } from '../components/Controls'
import Icon from '../components/LauncherIcon'
import Capes from './Capes'

// Position in these lists is the stable numeric ID used by existing profiles.
const options = {
  de: {
    companions, hats, positions: ['Auf dem Kopf','Linke Schulter','Rechte Schulter','Folgt mir'],
    motions: ['Passend zum Begleiter','Laufen','Fliegen'], scarves: ['Keiner','Rosa','Blau','Mint'],
    shoes: ['Keine','Rosa','Blau','Hasenpantoffeln']
  },
  en: {
    companions: ['Mini-Me','Kitten','Puppy','Fox cub','Bunny','Bird','Chick','Crystal dragon','Cloud spirit','Panda','Red panda','Penguin','Mochi','Forest spirit','Bumblebee','Axolotl','Turtle','Enderling'],
    hats: ['None','Gold','Turtle','Pumpkin','Cake','Flower','Dragon','Beanie','Cat ears','Bunny ears','Red cap'],
    positions: ['On my head','Left shoulder','Right shoulder','Follow me'],
    motions: ['Automatic','Walk','Fly'], scarves: ['None','Pink','Blue','Mint'],
    shoes: ['None','Pink','Blue','Bunny slippers']
  },
  ru: {
    companions: ['Мини-я','Котёнок','Щенок','Лисёнок','Зайчик','Птичка','Цыплёнок','Кристальный дракон','Дух облаков','Панда','Красная панда','Пингвин','Моти','Дух леса','Шмель','Аксолотль','Черепаха','Эндерлинг'],
    hats: ['Нет','Золото','Черепаха','Тыква','Торт','Цветок','Дракон','Шапка','Кошачьи ушки','Заячьи ушки','Красная шапка'],
    positions: ['На голове','Левое плечо','Правое плечо','Следовать за мной'],
    motions: ['Автоматически','Ходить','Летать'], scarves: ['Нет','Розовый','Синий','Мятный'],
    shoes: ['Нет','Розовые','Синие','Тапочки-зайцы']
  }
}
const tabs = [['companion','paw','looks.companion'],['capes','cape','capes.title'],['general','tweaks','looks.general']] as const

export default function ClientCosmetics({ running }: { running: boolean }): JSX.Element {
  const t = useT()
  const labels = options[useLang()]
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('companion')
  const [settings, setSettings] = useState<ClientPreferences>()
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    window.visual.clientPreferences.get().then(setSettings).catch(e => setError(errorText(e,t)))
  }, [])
  function update(patch: Partial<ClientPreferences>) {
    if (!settings || saving) return
    setSettings({ ...settings, ...patch })
    setDirty(true)
    setSaved(false)
    setError('')
  }
  async function save() {
    if (!settings || saving || running) return
    setSaving(true)
    try {
      setSettings(await window.visual.clientPreferences.save(settings))
      setDirty(false)
      setSaved(true)
      setError('')
    } catch (e) { setError(errorText(e,t)) }
    finally { setSaving(false) }
  }
  function toggle(key: keyof ClientPreferences, label: string) {
    return <Switch label={t('looks.'+label)} checked={!!settings?.[key]} disabled={saving} onChange={value => update({[key]:value})}/>
  }
  function choice(key: keyof ClientPreferences, title: string, values: string[]) {
    return <label className="field">{t('looks.'+title)}
      <select value={Number(settings?.[key])} onChange={e => update({[key]:Number(e.target.value)})} disabled={saving}>
        {values.map((text,i) => <option key={i} value={i}>{text}</option>)}
      </select>
    </label>
  }
  return <section className="client-wardrobe">
    <header className="page-head"><h1>{t('nav.capes')}</h1>
      <div className="option-row looks-tabs">{tabs.map(([id,icon,label]) =>
        <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon name={icon} size={16}/>{t(label)}</button>)}</div>
    </header>
    <p className="sub">{t('looks.local')}</p>
    {tab === 'capes' ? <Capes/> : <>
      {error && <p className="error" role="alert">{error}</p>}
      {!settings ? !error && <div className="loading-view">{t('common.loading')}</div>
        : tab === 'companion' ? <div className="wardrobe-layout">
          <div className="card">
            {toggle('miniMe','choose')}
            <div className="companion-list" role="group" aria-label={t('looks.companion')}>
              {labels.companions.map((name,i) => <button key={i} aria-pressed={settings.miniMeArt === i}
                disabled={saving} onClick={() => update({miniMeArt:i, miniMe:true})}>
                {name}{settings.miniMeArt === i && <Icon name="check" size={16}/>}
              </button>)}
            </div>
          </div>
          <div className="card">
            <h2>{labels.companions[settings.miniMeArt]}</h2>
            <div className="form-grid">
              {choice('miniMePos','position',labels.positions)}
              {choice('miniMeFlight','motion',labels.motions)}
              {choice('miniMeHut','hat',labels.hats)}
              {choice('miniMeScarf','scarf',labels.scarves)}
              {choice('miniMeShoes','shoes',labels.shoes)}
              <label className="field">{t('looks.size')} · {settings.miniMeSize}%
                <input type="range" min="15" max="70" value={settings.miniMeSize} disabled={saving}
                  onChange={e => update({miniMeSize:Number(e.target.value)})}/>
              </label>
            </div>
            {toggle('miniMeSitzt','sit')}{toggle('miniMeFluegel','wings')}
          </div>
        </div> : <div className="card look-options">
          {toggle('zoom','zoom')}{toggle('customTitle','menu')}{toggle('fps','fps')}{toggle('keystrokes','keys')}
        </div>}
      {settings && <div className="row wardrobe-save">
        <span className="grow muted" role="status">{running ? t('looks.closeGame') : (saved ? t('ui.saved') + ' · ' : '') + t('looks.applies')}</span>
        <button className="btn primary" disabled={!dirty || saving || running} onClick={save}>{saving ? t('common.loading') : t('common.save')}</button>
      </div>}
    </>}
  </section>
}
