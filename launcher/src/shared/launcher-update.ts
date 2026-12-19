export type UpdateProgress =
  | { stage: 'checking' }
  | { stage: 'downloading'; version: string; received: number; total?: number }
  | { stage: 'verifying' | 'preparing'; version: string }

export interface LauncherUpdateState {
  available: boolean
  version: string | null
  current: string
  newer: boolean
  justUpdated: boolean
  timedOut: string | null
  progress?: UpdateProgress
}
