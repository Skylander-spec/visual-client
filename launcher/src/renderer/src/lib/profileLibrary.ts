import { isNativeEngine, edition } from '../../../shared/engines'
import type { Loader, Profile } from '../env'

export const PROFILE_FAVORITES_KEY = 'visual.profileFavorites.v1'
export type ProfileSort = 'favorites' | 'recent' | 'name' | 'created'
export type ProfileLoaderFilter = Loader | 'all' | 'java' | 'horizon' | 'blood'

type FavoriteStorage = Pick<Storage, 'getItem' | 'setItem'>

function validFavorites(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 256))]
}

/** Favorites are device-local UI preferences; no profile files or account data are changed. */
export function readProfileFavorites(storage?: FavoriteStorage): string[] {
  try {
    const source = storage ?? window.localStorage
    return validFavorites(JSON.parse(source.getItem(PROFILE_FAVORITES_KEY) ?? '[]'))
  } catch {
    return []
  }
}

export function writeProfileFavorites(ids: string[], storage?: FavoriteStorage): boolean {
  try {
    const target = storage ?? window.localStorage
    target.setItem(PROFILE_FAVORITES_KEY, JSON.stringify(validFavorites(ids)))
    return true
  } catch {
    return false
  }
}

function searchText(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function timestamp(value?: string): number {
  const time = value ? Date.parse(value) : 0
  return Number.isFinite(time) ? time : 0
}

export function selectLibraryProfiles(
  profiles: readonly Profile[],
  options: {
    query: string
    loader: ProfileLoaderFilter
    favoritesOnly: boolean
    favorites: readonly string[]
    sort: ProfileSort
  }
): Profile[] {
  const favorites = new Set(options.favorites)
  const terms = searchText(options.query.trim()).split(/\s+/).filter(Boolean)
  return profiles.filter((profile) => {
    const native = isNativeEngine(profile.engine)
    if (options.loader !== 'all' && options.loader !== (profile.engine ?? 'java') && (native || profile.loader !== options.loader)) return false
    if (options.favoritesOnly && !favorites.has(profile.id)) return false
    const text = searchText([profile.name, profile.mcVersion, native ? edition(profile.engine, ' ') : 'Java ' + profile.loader, profile.group ?? ''].join(' '))
    return terms.every((term) => text.includes(term))
  }).sort((a, b) => {
    if (options.sort === 'favorites') {
      const favoriteOrder = Number(favorites.has(b.id)) - Number(favorites.has(a.id))
      if (favoriteOrder !== 0) return favoriteOrder
    }
    if (options.sort === 'name') return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    const dateOrder = options.sort === 'created'
      ? timestamp(b.createdAt) - timestamp(a.createdAt)
      : timestamp(b.lastPlayed) - timestamp(a.lastPlayed)
    return dateOrder || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  })
}
