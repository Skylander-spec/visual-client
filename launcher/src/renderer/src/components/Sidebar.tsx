import { useT } from '../lib/i18n'
import Icon, { type LauncherIconName } from './LauncherIcon'

export type Page = 'home' | 'profiles' | 'mods' | 'skins' | 'capes' | 'friends'
export const NAV: { id: Page; key: string; icon: LauncherIconName }[] = [
  { id: 'home', key: 'nav.play', icon: 'play' },
  { id: 'profiles', key: 'nav.profiles', icon: 'profiles' },
  { id: 'mods', key: 'nav.mods', icon: 'mods' },
  { id: 'skins', key: 'nav.skins', icon: 'skin' },
  { id: 'capes', key: 'nav.capes', icon: 'cape' },
  { id: 'friends', key: 'nav.friends', icon: 'friends' }
]

export default function Navigation({ page, onNavigate, notices = 0 }: {
  notices?:number
  page: Page
  onNavigate: (page: Page) => void
}): JSX.Element {
  const t = useT()
  return <nav className="navigation" aria-label="Visual Client">
    {NAV.map(({ id, key, icon }) =>
      <button key={id} onClick={() => onNavigate(id)} aria-current={page === id ? 'page' : undefined}>
        <Icon name={icon} size={17} />{t(key)}
        {id==='friends' && notices>0 && <span className="hub-badge">{notices}</span>}
      </button>)}
  </nav>
}
