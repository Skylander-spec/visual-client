import { useEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n'
import { selectLibraryProfiles } from '../lib/profileLibrary'
import type { Profile } from '../env'
import Modal from './Modal'
import { Search } from './Controls'
import Icon from './LauncherIcon'
import { ProfileArt, profileDetails } from './ProfileArt'

export default function QuickSearch({ profiles, favorites, activeId, onSelect, onCreate, onClose }: {
  profiles: Profile[]; favorites: string[]; activeId: string | null
  onSelect: (id: string) => void; onCreate: () => void; onClose: () => void
}) {
  const t = useT()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const filtered = selectLibraryProfiles(profiles, { query, favorites, loader: 'all', sort: 'favorites', favoritesOnly: false })
  useEffect(() => { list.current?.children[index]?.scrollIntoView({block: 'nearest'}) }, [index, query])
  return <Modal title={t('ui.search')} width={530} onClose={onClose} className="finder">
    <div onKeyDown={e => {
      if (!(e.target instanceof HTMLInputElement) || !filtered.length) return
      if (e.key === 'Enter' && filtered[index]) onSelect(filtered[index].id)
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      e.preventDefault()
      setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + filtered.length) % filtered.length)
    }}>
      <Search value={query} onChange={v => { setIndex(0); setQuery(v) }} label={t('ui.searchHint')}/>
      <div className="result-list" ref={list}>
        {filtered.map((p,i) => <button key={p.id} className={index === i ? 'highlight' : ''} onClick={() => onSelect(p.id)}>
          <ProfileArt profile={p}/>
          <span className="grow"><b>{p.name}</b><small>{profileDetails(p)}</small></span>
          {favorites.includes(p.id) && <Icon name="star" size={16}/>}
          {activeId === p.id && <Icon name="check" size={18}/>}
        </button>)}
        {!filtered.length && <p className="sub">{t('profiles.noMatch')}</p>}
      </div>
      <button className="btn ghost" onClick={onCreate}><Icon name="plus" size={17}/>{t('ui.create')}</button>
    </div>
  </Modal>
}
