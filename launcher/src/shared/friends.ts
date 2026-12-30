import { isNativeEngine } from './engines'
export type HubMode = 'lan' | 'internet'
export type HubError = 'noAccount' | 'storage' | 'helper' | 'badCode' | 'expired' | 'self' | 'duplicate' | 'full' | 'network' | 'declined' | 'busy' | 'offline' | 'profile' | 'name' | 'lost' | 'wrongMode' | 'launch'
export type FriendGame = {engine:'rust'|'java'; version:string}
export type FriendStart = {role:'host'; invitees?:string[]} | {role:'guest'; id:string; room:string}
export type FriendCard = {
  id:string
  name:string
  online:boolean
  invited:boolean
  playing:boolean
  offer?:FriendGame & { room:string }
}
export type HubState = {
  status:'locked'|'starting'|'ready'|'stopped'
  mode:HubMode
  relay:boolean
  id?:string
  name?:string
  error?:HubError
  expires?:number
  pending?:{ id:string; name:string; expires:number }
  requesting?:string
  contacts:FriendCard[]
  game?:(FriendGame & {role:'host'|'guest'; profileId:string; ready:boolean; id?:string})
}
export type HubAction =
  | {action:'start'|'stop'|'copy'|'paste'|'cancel'|'end'|'dismiss'}
  | {action:'mode'; mode:HubMode}
  | {action:'pair'; code:string}
  | {action:'accept'|'decline'|'remove'|'invite'|'revoke'|'ignore'; id:string}

export function friendProfile(profile: {engine?:string; loader?:string; mcVersion:string}): FriendGame|undefined {
  const version = profile.mcVersion
  // Keep the established 'rust' wire ID for cross-play with existing clients.
  if (isNativeEngine(profile.engine)) return version === '26.3' ? {engine:'rust', version} : undefined
  if ((profile.loader === 'fabric' || profile.loader === 'vanilla') && /^1\.21\.(?:[2-9]|10|11)$/.test(version))
    return {engine:'java',version}
}

export function sameGame(a?:FriendGame, b?:FriendGame) {
  return !!a && !!b && a.engine === b.engine && a.version === b.version
}
