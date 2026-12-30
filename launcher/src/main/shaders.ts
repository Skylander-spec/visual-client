import { isNativeEngine } from '../shared/engines'
import fs from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { VError } from './errors'
import { instanceDir } from './paths'
import { getProfile } from './profiles'

function shaderDirectory(id: string): string {
  const profile = getProfile(id)
  if (!profile) throw new VError('error.profileMissing')
  const root = instanceDir(id)
  return isNativeEngine(profile.engine) ? path.join(root, 'horizon', 'shaderpacks') : path.join(root, 'shaderpacks')
}

export async function listShaderZips(id: string): Promise<string[]> {
  try {
    const entries = await fs.promises.readdir(shaderDirectory(id), { withFileTypes: true })
    return entries.filter(entry => entry.isFile() && /\.zip$/i.test(entry.name))
      .map(entry => entry.name).sort((a, b) => a.localeCompare(b))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

export async function copyShaderZip(from: string, to: string, name: string): Promise<void> {
  if (from === to || typeof name !== 'string' || path.basename(name) !== name ||
      /[\\/:]/.test(name) || !/\.zip$/i.test(name)) throw new VError('shaderShare.invalid')
  const source = path.join(shaderDirectory(from), name)
  const targetDir = shaderDirectory(to)
  try {
    if (!(await fs.promises.lstat(source)).isFile()) throw new VError('shaderShare.invalid')
    const archive = new AdmZip(source)
    if (!archive.getEntries().some(entry => {
      const filename = entry.entryName.replaceAll('\\', '/')
      return !entry.isDirectory && filename.startsWith('shaders/') && /\.(vsh|fsh|gsh|csh)$/i.test(filename)
    })) {
      throw new VError('shaderShare.invalid')
    }
  } catch {
    throw new VError('shaderShare.invalid')
  }
  await fs.promises.mkdir(targetDir, { recursive: true })
  try {
    await fs.promises.copyFile(source, path.join(targetDir, name), fs.constants.COPYFILE_EXCL)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new VError('shaderShare.exists')
    throw error
  }
}
