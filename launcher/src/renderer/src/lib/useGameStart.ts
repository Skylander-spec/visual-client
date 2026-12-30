import { isNativeEngine } from '../../../shared/engines'
import type { FriendStart } from '../../../shared/friends'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Profile } from '../env'
import { gameAppearance } from './gameAppearance'
import { builtInVersions } from '../../../shared/game-tools'
import { errorText } from './fehler'
import { translate, type Lang } from './i18n'

type Status = { key: string; vars?: Record<string, string | number>; progress: number }
export type Activity = { id: string; engine?:Profile['engine']; name: string; status: Status; error?: string; done?: boolean }
export type Start = (profile: Profile, worldId?: string, setup?: boolean, server?: string, friend?: FriendStart) => void

// Keep start progress above the page router. Leaving Home must never unlock a second start.
export function useGameStart(lang: Lang, reloadProfiles: () => Promise<void>) {
  const [activity, setActivity] = useState<Activity | null>(null)
  const [instances, setInstances] = useState(0)
  const sequence = useRef(0)
  const starting = useRef(false)
  const refresh = useRef(reloadProfiles)
  refresh.current = reloadProfiles
  const finish = useCallback((status: Status) => {
    starting.current = false
    setActivity(current => current && { ...current, status, done: true })
    void refresh.current()
  }, [])
  useEffect(() => {
    void window.visual.launch.instances().then(setInstances)
    const offCount = window.visual.launch.onInstances(info => setInstances(info.count))
    const offStatus = window.visual.launch.onStatus(status => {
      if (!starting.current) return
      if (status.key === 'launch.started') finish(status)
      else setActivity(current => current && { ...current, status })
    })
    return () => { offCount(); offStatus() }
  }, [finish])
  useEffect(() => {
    if (!activity?.done || activity.error) return
    const timeout = setTimeout(() => setActivity(null), 3000)
    return () => clearTimeout(timeout)
  }, [activity])

  const start: Start = async (profile, worldId, setup = false, server, friend) => {
    if (starting.current) return
    starting.current = true
    const request = ++sequence.current
    const tr = (key: string, vars?: Status['vars']) => translate(lang, key, vars, profile.engine)
    const initial = { id: profile.id, engine: profile.engine, name: profile.name, status: { key: setup ? 'engine.installing' : 'play.starting', progress: 0 }}
    setActivity(initial)
    const fail = (error: string) => {
      if (request !== sequence.current) return
      starting.current = false
      setActivity({ ...initial, done: true, error })
    }
    try {
      if (setup) {
        await window.visual.horizon.setup(profile.id, (key, vars) => {
          if (request === sequence.current) setActivity({ ...initial, status: { key, vars, progress: Number(vars?.pct ?? 0) } })
        })
        finish({ key: 'engine.setupOpened', progress: 100 })
      } else {
        const supportsLook = isNativeEngine(profile.engine) ||
          ((profile.loader === 'vanilla' || profile.loader === 'fabric') && builtInVersions.includes(profile.mcVersion))
        const look = supportsLook ? await gameAppearance() : undefined
        const res = await window.visual.launch.start(profile.id, lang, worldId, server, look, friend)
        if (!res.ok) fail(tr(res.errorKey ?? 'home.launchFailed', res.errorVars))
        else if (starting.current && request === sequence.current) finish({ key: 'launch.started', progress: 100 })
      }
    } catch (e) { fail(errorText(e, tr)) }
  }
  return { start, activity, busy: !!activity && !activity.done, instances, dismiss: () => setActivity(null) }
}
