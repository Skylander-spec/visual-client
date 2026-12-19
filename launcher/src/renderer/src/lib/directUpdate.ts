import type { UpdateProgress } from '../../../shared/launcher-update'

export type DirectUpdateView = UpdateProgress | { stage: 'current' | 'busy' | 'checkFailed' | 'installFailed' }

// Only an actual button click can create a restart request. A startup check,
// a remount or a late result after "Later" can never create one.
export function directUpdate(
  api: Window['visual']['update'], show: (view: DirectUpdateView) => void,
  candidate: (version: string | null) => void, gameBusy: () => boolean
) {
  let active: { applying: boolean; unsubscribe: () => void } | undefined
  function cancel(): boolean {
    if (active?.applying) return false
    active?.unsubscribe()
    active = undefined
    return true
  }
  async function start(readyVersion?: string): Promise<void> {
    if (active) return
    if (gameBusy()) { show({ stage: 'busy' }); return }
    const request = { applying: false, unsubscribe: api.onProgress(show) }
    active = request
    show({ stage: 'checking' })
    try {
      // Supersede an earlier "install on close" before allowing postponement.
      await api.onQuit(false)
      if (active !== request) return
      const state = await api.check(readyVersion)
      if (active !== request) return
      candidate(state.newer ? state.version : null)
      if (!state.newer || !state.version || !state.available) {
        show({ stage: state.failed ? 'checkFailed' : 'current' })
        return
      }
      if (gameBusy()) { show({ stage: 'busy' }); return }
      request.applying = true
      show({ stage: 'preparing', version: state.version })
      await api.apply(state.version)
      // The verified handoff succeeded. Stay locked until Electron quits.
    } catch (error) {
      if (active !== request) return
      const busy = gameBusy() || String(error).includes('update.gameRunning')
      show({ stage: busy ? 'busy' : request.applying ? 'installFailed' : 'checkFailed' })
      request.applying = false
    } finally {
      if (active === request) {
        request.unsubscribe()
        if (!request.applying) active = undefined
      }
    }
  }
  return { start, cancel }
}
