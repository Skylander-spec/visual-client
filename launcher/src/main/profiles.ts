import { isNativeEngine, engineName, type Engine } from '../shared/engines'
import fs from 'fs'
import crypto from 'crypto'
import path from 'path'
import { PROFILES_FILE, instanceDir } from './paths'

export interface InstalledMod {
  projectId: string
  versionId: string
  fileName: string
  name: string
  iconUrl?: string
  /** 'mod' (Standard) | 'resourcepack' | 'shader' */
  kind?: string
}

export type Loader = 'forge' | 'fabric' | 'neoforge' | 'quilt' | 'vanilla'

// Never copy account/session state or installed runtimes into another profile/export.
export const HORIZON_PORTABLE_PATHS = ['saves', 'resourcepacks', 'shaderpacks', 'options.txt'] as const

export interface Profile {
  engine?: Engine
  id: string
  name: string
  mcVersion: string
  loader: Loader
  forgeVersion?: string // leer = neueste empfohlene wird beim Start ermittelt
  ramGb: number
  ramMb?: number // feinere Einstellung; hat Vorrang vor ramGb
  javaPath?: string
  javaArgs?: string
  winWidth?: number
  winHeight?: number
  fullscreen?: boolean
  group?: string
  autoVisuals?: boolean
  lastPlayed?: string
  mods: InstalledMod[]
  createdAt: string
}

function readAll(): Profile[] {
  try {
    const profiles: Profile[] = JSON.parse(fs.readFileSync(PROFILES_FILE, 'utf8'))
    // Older launchers opted every Fabric profile in. Reading a profile must
    // never reactivate that flag, or rewrite the user's files on startup.
    return profiles.map(profile => ({ ...profile, autoVisuals: false }))
  } catch {
    return []
  }
}

function writeAll(profiles: Profile[]): void {
  fs.writeFileSync(PROFILES_FILE, JSON.stringify(profiles, null, 2))
}

export function listProfiles(): Profile[] {
  return readAll()
}

export function getProfile(id: string): Profile | undefined {
  return readAll().find((p) => p.id === id)
}

export function saveProfile(profile: Partial<Profile> & { name: string; mcVersion: string }): Profile {
  if (profile.engine !== undefined && profile.engine !== 'java' && !isNativeEngine(profile.engine)) {
    throw new Error('Unsupported game engine')
  }
  const profiles = readAll()
  let existing = profile.id ? profiles.find((p) => p.id === profile.id) : undefined
  if (existing) {
    if (profile.engine && profile.engine !== (existing.engine ?? 'java')) {
      throw new Error('Create a new profile to change its game engine.')
    }
    Object.assign(existing, profile)
  } else {
    const { id: _ignored, ...rest } = profile
    existing = {
      id: crypto.randomUUID().slice(0, 8),
      loader: 'forge',
      ramGb: 4,
      mods: [],
      createdAt: new Date().toISOString(),
      ...rest
    } as Profile
    profiles.push(existing)
  }
  // Ignore legacy auto-install flags even when an older profile is duplicated.
  existing.autoVisuals = false
  if (isNativeEngine(existing.engine)) {
    if (existing.mcVersion !== '26.3') throw new Error('The native game requires Minecraft 26.3.')
    existing.loader = 'vanilla'
    existing.mods = []
  }
  writeAll(profiles)
  instanceDir(existing.id)
  return existing
}

export function deleteProfile(id: string): void {
  writeAll(readAll().filter((p) => p.id !== id))
}

/** Profil samt Instanz-Ordner (mods/resourcepacks/…) duplizieren. */
export function duplicateProfile(id: string): Profile | null {
  const src = getProfile(id)
  if (!src) return null
  const copy = saveProfile({
    ...src,
    id: undefined,
    name: src.name + ' (Kopie)',
    lastPlayed: undefined
  } as never)
  if (isNativeEngine(src.engine)) {
    const from = path.join(instanceDir(id), 'horizon')
    const to = path.join(instanceDir(copy.id), 'horizon')
    fs.mkdirSync(to, { recursive: true })
    for (const name of HORIZON_PORTABLE_PATHS) {
      const source = path.join(from, name)
      if (fs.existsSync(source)) fs.cpSync(source, path.join(to, name), { recursive: true })
    }
  } else fs.cpSync(instanceDir(id), instanceDir(copy.id), { recursive: true })
  return copy
}

export function touchLastPlayed(id: string): void {
  const profiles = readAll()
  const p = profiles.find((x) => x.id === id)
  if (p) {
    p.lastPlayed = new Date().toISOString()
    writeAll(profiles)
  }
}

export function updateMods(id: string, mods: InstalledMod[]): void {
  const profiles = readAll()
  const p = profiles.find((x) => x.id === id)
  if (p) {
    p.mods = mods
    writeAll(profiles)
  }
}

// Publish the completed copy in one step, preserving edits made while it ran.
export function registerNativeCopy(source: Profile, id: string): Profile {
  const all = readAll()
  const current = all.find(p => p.id === source.id)
  if (!current || !isNativeEngine(current.engine) || current.engine !== source.engine ||
      current.mcVersion !== '26.3' || all.some(p => p.id === id)) throw new Error('Profile changed')
  const engine = current.engine === 'horizon' ? 'blood' : 'horizon'
  const base = current.name.replace(/ · (?:Blood|Rust)(?: \(\d+\))?$/, '') + ' · ' + engineName(engine)
  let name = base
  for (let i = 2; all.some(p => p.name === name); i++) name = base + ' (' + i + ')'
  const copy: Profile = {
    id, name, engine, mcVersion: '26.3', group: current.group, loader: 'vanilla',
    ramGb: 4, autoVisuals: false, mods: [], createdAt: new Date().toISOString()
  }
  const temp = PROFILES_FILE + '.' + crypto.randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temp, JSON.stringify([...all, copy], null, 2), {flag: 'wx'})
    fs.renameSync(temp, PROFILES_FILE)
  } catch (error) {
    fs.rmSync(temp, { force: true })
    throw error
  }
  return copy
}
