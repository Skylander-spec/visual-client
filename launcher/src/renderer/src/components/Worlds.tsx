import { useEffect, useState } from 'react'
import type { Profile } from '../env'
import type { LocalWorld } from '../../../main/worlds'
import { translate, useLang, useT } from '../lib/i18n'
import { errorText } from '../lib/fehler'
import { Search } from './Controls'
import Modal from './Modal'
import Icon from './LauncherIcon'

export default function Worlds({ profile, onStart, onClose, busy }: {
  profile: Profile; onStart: (id: string) => void; onClose: () => void; busy: boolean
}) {
  const t = useT()
  const lang = useLang()
  const [list, setList] = useState<LocalWorld[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let current = true
    setList(null)
    setError('')
    window.visual.listWorlds(profile.id).then(result => {
      if (current) setList(result.worlds)
    }).catch(e => { if (current) setError(errorText(e, (key, vars) => translate(lang, key, vars))) })
    return () => { current = false }
  }, [profile.id, retry, lang])
  const shown = list?.filter(world => world.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <Modal title={t('ui.worlds') + ' · ' + profile.name} width={600} onClose={onClose}
    footer={<><button className="btn" onClick={() => window.visual.profiles.openFolder(profile.id)}>
      <Icon name="folder" size={16}/>{t('profiles.openFolder')}</button>
      <div className="grow"/><button className="btn" onClick={() => setRetry(retry+1)}><Icon name="refresh" size={16}/>{t('engine.refreshMods')}</button></>}>
    <p className="sub">{t('ui.worldHint')}</p>
    {!!list?.length && <Search label={t('common.search')} value={query} onChange={setQuery}/>}
    {error ? <p className="error">{error}</p> : !list ? <p>{t('common.loading')}</p>
      : !shown?.length ? <div className="empty"><Icon name="world" size={40}/><p>{t(list.length ? 'profiles.noMatch' : 'ui.worldEmpty')}</p></div>
      : <div className="world-list">{shown.map(world => <div key={world.id} className="row">
        {world.iconDataUrl ? <img alt="" src={world.iconDataUrl}/> : <Icon name="world" size={33}/>}
        <div className="grow"><b>{world.name}</b><small>{world.versionName || t('ui.missingWorld')} · {new Date(world.lastModified).toLocaleDateString(lang)}</small></div>
        {world.canQuickPlay ? <button className="btn primary" disabled={busy} onClick={() => onStart(world.id)}>
          <Icon name="play" size={16}/>{t('ui.worldStart')}</button> : <span className="muted">{t('ui.worldBlocked')}</span>}
      </div>)}</div>}
  </Modal>
}
