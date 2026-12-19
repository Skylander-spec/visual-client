import path from 'node:path'

/** Kept free of Electron for verifying the Windows/Linux data contract. */
export function dataDirectory(platform: string, home: string, appData: string, windowsAppData?: string, override?: string): string {
  if (override) {
    if (!path.isAbsolute(override)) throw new Error('VISUAL_CLIENT_DATA_DIR muss ein absoluter Pfad sein.')
    return override
  }
  return path.join(platform === 'linux' ? home : windowsAppData ?? appData, '.visualclient')
}
