import type { CSSProperties } from 'react'

export type LauncherIconName = keyof typeof paths
const paths = {
  play: <path fill="currentColor" stroke="none" d="M5 4.7a2 2 0 0 1 3-1.74l12.1 7.3a2 2 0 0 1 0 3.48L8 21.04a2 2 0 0 1-3-1.74Z"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  more: <g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>,
  star: <path d="m12 2.5 2.95 6 6.55.95-4.75 4.63 1.12 6.56L12 17.55l-5.87 3.09 1.12-6.56L2.5 9.45l6.55-.95Z"/>,
  plus: <path d="M12 4v16M4 12h16"/>,
  search: <><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></>,
  edit: <path d="M4 16 16.25 3.75a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1ZM14 6l4 4"/>,
  duplicate: <><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M4.5 15A2 2 0 0 1 3 13V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 1.5"/></>,
  trash: <path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v7m4-7v7"/>,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>,
  upload: <path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  monitor: <><rect x="2" y="4" width="20" height="14" rx="2"/><path d="M12 18v3m-4 0h8"/></>,
  cpu: <><rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 9h6v6H9zM9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/></>,
  landscape: <><rect x="2.5" y="4" width="19" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 5-6 4 5"/></>,
  tweaks: <path d="M3 7h3m4 0h11M3 17h11m4 0h3M8 4v6m8 4v6"/>,
  min: <path d="M5 12h14"/>,
  max: <rect x="5" y="5" width="14" height="14" rx="1"/>,
  account: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>,
  layers: <path d="m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5"/>,
  rotate: <path d="M11 7 7 4m4 3L7 10M11 7c-5 0-9 2-9 5s4 5 10 5 10-2 10-5c0-2-2-3-4-4M12 17l4 3m-4-3 4-3"/>,
  paw: <><ellipse cx="5" cy="10" rx="2" ry="2.5"/><ellipse cx="19" cy="10" rx="2" ry="2.5"/><ellipse cx="10" cy="6" rx="1.8" ry="2.5"/><ellipse cx="15" cy="6" rx="1.8" ry="2.5"/><path d="M6 17c0-2 4-6 6-6s6 4 6 6-1 4-3 3-4-1-6 0-3-1-3-3Z"/></>,
  profiles: <><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></>,
  mods: <><path d="M8 3v4H4v13h13v-4h4v-5h-4V7h-4V3Z" /></>,
  skin: <><path d="m8 3-5 4 3 5 2-1v10h8V11l2 1 3-5-5-4c-1 3-7 3-8 0Z" /></>,
  cape: <><path d="m9 3-3 3-3 14 9-3 9 3-3-14-3-3Z" /><path d="M9 3c0 4 6 4 6 0M12 8v9" /></>,
  settings: <><path d="m9 3-1 3-3 1-1 3 2 2-2 2 1 3 3 1 1 3h6l1-3 3-1 1-3-2-2 2-2-1-3-3-1-1-3Z" /><circle cx="12" cy="12" r="3" /></>,
  world: <><path d="m12 2 9 5v10l-9 5-9-5V7Z" /><path d="m3 7 9 5 9-5M12 12v10M7 4.8l9 5" /></>,
  arrow: <><path d="M4 12h16m-6-6 6 6-6 6" /></>,
  chevron: <path d="m9 5 7 7-7 7" />,
  refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M6 6a8 8 0 0 1 14 6M4 12a8 8 0 0 0 14 6" /></>,
  bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7Z" />,
  sparkles: <><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4" /></>,
  keyboard: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 15h10" /></>,
  folder: <path d="M3 7V4h6l2 3h10v13H3Z" />,
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M6 18 18 6" />
}
export default function LauncherIcon({ name, size = 20, style }: { name: LauncherIconName; size?: number; style?: CSSProperties }): JSX.Element {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>{paths[name]}</svg>
}
