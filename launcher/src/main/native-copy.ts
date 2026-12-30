import fs from 'fs'
import path from 'path'
import { isNativeEngine } from '../shared/engines'
import { VError } from './errors'
import { bloodAvailable, withIdleNativeProfile } from './horizon'
import { INSTANCES_DIR } from './paths'
import { getProfile, HORIZON_PORTABLE_PATHS, registerNativeCopy, type Profile } from './profiles'

// Copy only the user's portable world data. In particular, never copy a
// runtime, login data, control files or executable mods into another profile.
const portable = [...HORIZON_PORTABLE_PATHS, 'horizon-graphics.txt', 'visual-tools.json', '.visual-clear-distance-v2']
async function regularPath(file: string): Promise<boolean> {
  const stat = await fs.promises.lstat(file)
  if (stat.isSymbolicLink() || !(stat.isFile() || stat.isDirectory())) throw new VError('engine.copyLink')
  return path.basename(file) !== 'session.lock'
}

export async function copyNativeProfile(id: string): Promise<Profile> {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]+$/.test(id)) throw new VError('engine.invalid')
  return withIdleNativeProfile(id, async () => {
    const source = getProfile(id)
    if (!source || !isNativeEngine(source.engine) || source.mcVersion !== '26.3') throw new VError('engine.invalid')
    if (source.engine === 'horizon' && !bloodAvailable()) throw new VError('blood.unavailable')
    const from = path.join(INSTANCES_DIR, id, 'horizon')
    let created: string | undefined
    try {
      // The new folder is private to this operation until every file is ready.
      // No synchronous recursive copies on Electron's main thread.
      created = await fs.promises.mkdtemp(path.join(INSTANCES_DIR, 'native-'))
      const to = path.join(created, 'horizon')
      await fs.promises.mkdir(to)
      if (fs.existsSync(path.dirname(from))) await regularPath(path.dirname(from))
      if (fs.existsSync(from)) await regularPath(from)
      for (const name of portable) {
        const file = path.join(from, name)
        if (!fs.existsSync(file)) continue
        await fs.promises.cp(file, path.join(to, name), {
          recursive: true, force: false, errorOnExist: true, filter: regularPath
        })
      }
      return registerNativeCopy(source, path.basename(created))
    } catch (error) {
      // Only a directory made by the mkdtemp above can be rolled back.
      if (created && path.dirname(created) === INSTANCES_DIR && /^native-[a-zA-Z0-9]{6}$/.test(path.basename(created))) {
        await fs.promises.rm(created, {recursive: true, force: true}).catch(() => {})
      }
      if (error instanceof VError) throw error
      throw new VError((error as NodeJS.ErrnoException)?.code === 'ENOSPC' ? 'engine.copySpace' : 'engine.copyFailed')
    }
  })
}
