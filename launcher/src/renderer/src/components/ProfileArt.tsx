import type { Profile } from '../env'
import { loaderInfo } from '../lib/loaders'
import { useT } from '../lib/i18n'
import ferris from '../assets/rust-ferris.png'

// Original 8×8 tiles, projected on the three sides of a block.
const palette = {
  fabric: ['#9cdf66','#80be54','#5f9e48','#a26a43','#855537','#75452b'],
  vanilla: ['#95ce4b','#73ae33','#529231','#99603b','#7b5034','#6c402b'],
  forge: ['#e1e9fa','#afbcd5','#8696b2','#76859d','#5e687d','#505770'],
  neoforge: ['#faab66','#e6834d','#c45e35','#9a5142','#813e3b','#633434'],
  quilt: ['#efb1ff','#ca88ed','#a060d0','#965dc0','#784598','#683575']
}

function face(shades: string[], side: number) {
  const values = ['','','','','','']
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const n = (x * 19 + y * 31 + (x * y * 7) + side * 11) % 17
    const base = (side && y > 1 + (x % 3 === 0 ? 1 : 0)) ? 3 : 0
    values[base + (n < 4 ? 0 : n < 13 ? 1 : 2)] += 'M' + x + ' ' + y + 'h1v1h-1Z'
  }
  return <g>
    <rect width="8" height="8" fill={shades[1]}/>
    {values.map((d,i) => d && <path key={i} d={d} fill={shades[i]}/>)}
    {side > 0 && <rect width="8" height="8" fill="#14101d" opacity={side === 2 ? .28 : .09}/>}
  </g>
}

export function ProfileArt({ profile }: { profile: Pick<Profile, 'engine' | 'loader'> }) {
  if (profile.engine === 'horizon') return <span className="profile-art rust-art"><img alt="" src={ferris} /></span>
  const shades = palette[profile.loader] || palette.forge
  return <span className="profile-art">
    <svg viewBox="0 0 52 54" aria-hidden="true">
      <g transform="matrix(3 1.55 -3 1.55 26 2)">{face(shades,0)}</g>
      <g transform="matrix(3 1.55 0 3.1 2 14.4)">{face(shades,1)}</g>
      <g transform="matrix(3 -1.55 0 3.1 26 26.8)">{face(shades,2)}</g>
    </svg>
  </span>
}
export function profileDetails(p: Profile): string {
  return p.mcVersion + ' · ' + (p.engine === 'horizon' ? 'Rust Beta' : loaderInfo(p.loader).label)
}

export function LastPlayed({ profile }: { profile: Profile }) {
  const t = useT()
  const seconds = profile.lastPlayed ? (Date.now() - Date.parse(profile.lastPlayed)) / 1000 : NaN
  if (!Number.isFinite(seconds)) return <>{t('profiles.never')}</>
  const [unit, width] = seconds < 3600 ? ['minutes',60] as const : seconds < 86400 ? ['hours',3600] as const
    : seconds < 2592000 ? ['days',86400] as const : ['months',2592000] as const
  return <time dateTime={profile.lastPlayed}>{t('time.' + unit, { n: Math.max(1, Math.floor(seconds/width)) })}</time>
}
