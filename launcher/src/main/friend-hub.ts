import type { Account } from './auth'
import type { Profile } from './profiles'
import type { FriendGame, FriendStart, HubAction, HubError, HubState } from '../shared/friends'
import { friendProfile, sameGame } from '../shared/friends'
import { openVault, ownerOf, saveVault, validId, validName, type Contact, type Vault } from './friend-vault'
import { decodeInvitation, invitation, localAddresses, ticket } from './friend-invite'
import { transport, type Signal, type Transport } from './friend-transport'
import { VError } from './errors'

type Offer = FriendGame & {room:string}
type Link = {
  link:number
  id:string
  inbound:boolean
  stage:'hello'|'request'|'approval'|'trusted'
  until:number
  seen:number
  invited?:string
  offer?:Offer
  playing?:boolean
}
type Request = NonNullable<ReturnType<typeof decodeInvitation>> & {deadline:number}
type Game = FriendGame & {
  role:'host'|'guest'
  profileId:string
  port?:number
  guest?:Link
  signal:string
  waiting?:(port?:number)=>void
}

// This object is created only in the main process. Rendering code can request
// a verified contact, never a port or the private transport commands.
export type FriendLaunch = {
  accountId:string
  signal?:string
  address?:string
  active:()=>boolean
  output:(chunk:string)=>void
  close:()=>void
}

const isTicket = (v:unknown):v is string => typeof v==='string' && /^[a-f0-9]{32}$/.test(v)
const validPort = (v:number) => Number.isInteger(v) && v>=1024 && v<=65535
const hint = (v:unknown) => typeof v==='number' && Number.isInteger(v) && v>=0 && v<4?v:undefined
const MAX_FRIENDS = 32
const MAX_GUESTS = 7

export class FriendHub {
  private account?:Account
  private vault?:Vault
  private status:HubState['status']='locked'
  private network?:Transport
  private relay=false
  private relayIndex?:number
  private tries=new Map<string,number>()
  private addresses:string[]=[]
  private error?:HubError
  private links = new Map<number,Link>()
  private dialing = new Map<string,number>()
  private retry = new Map<string,number>()
  private issued?:ReturnType<typeof invitation>
  private request?:Request
  private pending?:{link:Link; contact:Contact; expires:number}
  private game?:Game
  private timer?:ReturnType<typeof setInterval>
  private started=0
  private heartbeat=0

  constructor(private changed:(state:HubState)=>void, private copy:(value:string)=>void,
    private openTransport:typeof transport=transport) {}

  activate(account:Account|null) {
    if (account && this.vault?.owner===ownerOf(account) && this.account?.name===account.name) return
    this.shutdown()
    this.account=account?{id:account.id,name:account.name,type:account.type,uuid:account.uuid}:undefined
    this.vault=undefined
    this.status='locked'
    if (!account || !validName(account.name)) return this.fail('noAccount')
    try {
      this.vault=openVault(account)
    } catch { return this.fail('storage') }
    this.status='stopped'
    this.error=undefined
    this.update()
  }

  // Unlocking the vault and reading the roster never open network sockets.
  // Networking requires a fresh, explicit Connect action for each session.
  state():HubState {
    const game=this.game
    const vault=this.vault
    const pending=this.pending
    return {
      status:this.status,mode:vault?.mode??'lan',relay:this.relay,
      id:vault?.id,name:this.account?.name,error:this.error,
      expires:this.issued?.expires,requesting:this.request?.id,
      pending:pending && {id:pending.contact.id,name:pending.contact.name,expires:pending.expires},
      contacts:(vault?.contacts??[]).map(({id,name})=>{
        const item=this.friend(id)
        return {id,name,online:!!item,playing:!!item?.playing,invited:!!item?.invited,offer:item?.offer}
      }),
      game:game && {role:game.role, profileId:game.profileId, engine:game.engine,
        version:game.version,ready:!!game.port,id:game.guest?.id}
    }
  }

  private update() { this.changed(this.state()) }
  private fail(error:HubError) { this.error=error; this.update() }
  private friend(id:string) {
    return [...this.links.values()].find(c=>c.id===id && c.stage==='trusted')
  }
  private contact(id:string) { return this.vault?.contacts.find(c=>c.id===id) }
  private persist(change:Partial<Pick<Vault,'contacts'|'mode'>>) {
    if (!this.vault) return false
    const updated={...this.vault,...change}
    try {
      saveVault(updated)
      this.vault=updated
      if (change.contacts) this.refreshBeacon()
      return true
    } catch {
      this.shutdown()
      this.status='locked'
      this.fail('storage')
      return false
    }
  }
  private refreshBeacon() {
    if (this.status==='ready' && this.vault?.mode==='lan')
      this.network?.send({op:'discover',ids:this.vault.contacts.map(c=>c.id)})
  }
  private found(id:string,values:unknown) {
    if (this.status!=='ready' || this.vault?.mode!=='lan') return
    const address=localAddresses(values)[0]
    const c=this.contact(id)
    if (!address || !c || this.dialing.has(id) || [...this.links.values()].some(l=>l.id===id)) return
    if (c.addresses.includes(address) && (this.retry.get(id)??0)>Date.now()) return
    this.dial({...c,addresses:[address,...c.addresses.filter(a=>a!==address)].slice(0,6)})
  }
  private start() {
    if (!this.vault || this.network) return
    this.started=Date.now()
    this.heartbeat=0
    this.status='starting'
    this.network=this.openTransport(this.vault,s=>this.receive(s),()=>this.failure())
    this.timer=setInterval(()=>this.tick(),1000)
    this.timer.unref()
    this.update()
  }
  private failure() { this.shutdown(); this.fail('helper') }
  shutdown() {
    clearInterval(this.timer)
    this.timer=undefined
    const game=this.game
    this.game=undefined
    game?.waiting?.()
    this.network?.close()
    this.network=undefined
    this.links.clear()
    this.dialing.clear()
    this.retry.clear()
    this.tries.clear()
    this.relayIndex=undefined
    this.addresses=[]
    this.relay=false
    this.issued=undefined
    this.pending=undefined
    this.request=undefined
    this.status='stopped'
  }
  private tell(item:Link,payload:object) {
    this.network?.send({op:'send',link:item.link,payload})
  }
  private drop(item:Link,local=true) {
    if (!this.links.delete(item.link)) return
    if (local) this.network?.send({op:'drop',link:item.link})
    if (this.pending?.link===item) this.pending=undefined
    if (this.game?.guest===item) {
      this.end()
      this.error='lost'
    }
    if (this.request?.id===item.id && item.stage==='request') {
      this.request=undefined
      this.error='declined'
    }
    if (this.contact(item.id)) this.retry.set(item.id,Date.now()+5000)
    this.update()
  }
  private dial(contact:Pick<Contact,'id'|'addresses'|'relay'>) {
    const addresses=this.vault?.mode==='lan'?contact.addresses:[]
    if (this.vault?.mode==='lan' && !addresses.length) return
    this.dialing.set(contact.id,Date.now()+18000)
    // A returning friend may have moved. If the saved relay no longer
    // answers, try the other built-in regions on subsequent reconnects.
    const n=this.tries.get(contact.id)??0
    const relay=this.vault?.mode==='internet'?((hint(contact.relay)??this.relayIndex??0)+n)%4:undefined
    this.network?.send({op:'connect',id:contact.id,addresses,relay})
  }
  private tick() {
    const now=Date.now()
    if (this.status==='starting' && now-this.started>20000) return this.failure()
    if (this.status!=='ready' || !this.vault) return
    if (this.issued && this.issued.expires<=now) {this.issued=undefined;this.update()}
    if (this.request && this.request.deadline<=now) {
      const id=this.request.id
      this.request=undefined
      this.dialing.delete(id)
      for (const l of this.links.values()) if (l.id===id && l.stage!=='trusted') this.drop(l)
      this.fail('expired')
    }
    for (const [id,until] of this.dialing) if (until<=now) this.dialFailed(id)
    const pulse=now-this.heartbeat>=10000
    if (pulse) this.heartbeat=now
    for (const item of this.links.values()) {
      if (item.stage==='trusted') {
        if (now-item.seen>40000) this.drop(item)
        else if (pulse) this.tell(item,{type:'ping'})
      } else if (item.until<=now) this.drop(item)
      else if (pulse && item.stage!=='hello') this.tell(item,{type:'ping'})
    }
    if (this.vault.mode==='internet' && !this.relay) return
    for (const c of this.vault.contacts) {
      if (this.dialing.size>=5) break
      if (this.dialing.has(c.id) || (this.retry.get(c.id)??0)>now) continue
      if (![...this.links.values()].some(l=>l.id===c.id)) this.dial(c)
    }
  }
  private dialFailed(id:string) {
    this.dialing.delete(id)
    if (this.friend(id)) return
    if (this.contact(id)) {
      this.retry.set(id,Date.now()+25000)
      if (this.vault?.mode==='internet') this.tries.set(id,((this.tries.get(id)??0)+1)%4)
    }
    if (this.request?.id===id) { this.request=undefined; this.fail('network') }
  }

  private receive(s:Signal) {
    if (!this.vault) return
    switch (s.event) {
      case 'error':return this.failure()
      case 'ready':
        if (s.id!==this.vault.id) return this.failure()
        this.addresses=localAddresses(s.addresses)
        this.status='ready'
        this.refreshBeacon()
        this.update()
        return this.tick()
      case 'addresses':
        this.addresses=localAddresses(s.addresses)
        if (this.vault.mode==='lan') {
          this.refreshBeacon()
          this.issued=undefined
          for (const l of this.links.values()) if (l.stage==='trusted') this.tell(l,{type:'lan',addresses:this.addresses})
          this.update()
        }
        return
      case 'relay':
        this.relay=s.connected
        this.relayIndex=hint(s.index)
        if (this.issued) this.issued=undefined
        if (this.relay) for (const l of this.links.values()) if (l.stage==='trusted') this.tell(l,{type:'region',relay:this.relayIndex})
        this.update()
        return this.tick()
      case 'found':return this.found(s.id,s.addresses)
      case 'failed':return this.dialFailed(s.id)
      case 'open':return this.open(s)
    }
    const l=this.links.get(s.link)
    if (!l) return
    if (s.event==='closed') return this.drop(l,false)
    if (s.event==='message') return this.message(l,s.payload)
    if (s.event==='listening' && this.game?.guest===l && this.game.waiting && validPort(s.port)) this.game.waiting(s.port)
    if ((s.event==='playing'||s.event==='idle') && l.invited) {
      l.playing=s.event==='playing'
      this.update()
    }
  }

  private open({link,id,inbound}:Signal) {
    const vault=this.vault!
    const reject=()=>this.network?.send({op:'drop',link})
    if (!inbound) this.dialing.delete(id)
    if (!validId(id) || id===vault.id || this.links.size>=40) return reject()
    const known=this.contact(id)
    const request=!inbound && this.request?.id===id ? this.request:undefined
    if (!known && !request && !(inbound && this.issued)) return reject()
    const old=[...this.links.values()].find(c=>c.id===id)
    // With simultaneous reconnects both peers keep the same physical link.
    if (old) {
      if (old.stage!=='hello' || old.inbound===inbound || (id<vault.id)!==inbound) return reject()
      this.drop(old)
    }
    const l:Link={link,id,inbound,seen:Date.now(),stage:'hello',until:Date.now()+10000}
    this.links.set(link,l)
    const addresses=vault.mode==='lan'?this.addresses:[]
    if (request) {
      l.stage='request'
      l.until=request.deadline
      this.tell(l,{type:'request',name:this.account!.name,token:request.token,addresses,relay:this.relayIndex})
    } else if (known && !inbound) this.tell(l,{type:'hello',name:this.account!.name,addresses,relay:this.relayIndex})
  }

  private addressesFor(l:Link,value:unknown) {
    if (this.vault!.mode!=='lan') return []
    const incoming=localAddresses(value)
    // Do not store arbitrary destinations from the control stream.
    return incoming.length ? incoming : this.contact(l.id)?.addresses ?? []
  }

  private trusted(l:Link,contact:Contact) {
    const vault=this.vault!
    const old=this.contact(l.id)
    if (!old && (vault.contacts.length>=MAX_FRIENDS || this.nameConflict(contact.name))) {
      this.drop(l)
      return this.fail(vault.contacts.length>=MAX_FRIENDS?'full':'name')
    }
    if (!old || old.relay!==contact.relay || JSON.stringify(contact.addresses)!==JSON.stringify(old.addresses)) {
      if (!this.persist({contacts:[...vault.contacts.filter(c=>c.id!==l.id),contact]})) return
    }
    l.stage='trusted'
    l.seen=Date.now()
    this.retry.delete(l.id)
    this.tries.delete(l.id)
    if (this.request?.id===l.id) this.request=undefined
    if (this.pending?.link===l) this.pending=undefined
    this.error=undefined
    this.update()
  }
  private nameConflict(name:string) {
    const lower=name.toLowerCase()
    return lower===this.account?.name.toLowerCase() || this.vault?.contacts.some(c=>c.name.toLowerCase()===lower)
  }

  private message(l:Link,payload:unknown) {
    if (!payload || typeof payload!=='object' || Array.isArray(payload)) return this.drop(l)
    const p=payload as Record<string,unknown>
    const now=Date.now()
    const vault=this.vault!
    const known=this.contact(l.id)
    if (l.stage!=='hello' && p.type==='ping') {l.seen=now;return}
    if (l.stage==='hello') {
      if (!validName(p.name)) return this.drop(l)
      if (known && known.name!==p.name) return this.drop(l)
      if (known && p.type==='hello') {
        if (l.inbound) this.tell(l,{type:'hello',name:this.account!.name,
          addresses:vault.mode==='lan'?this.addresses:[],relay:this.relayIndex})
        const addresses=vault.mode==='lan'? this.addressesFor(l,p.addresses):known.addresses
        return this.trusted(l,{...known,addresses,relay:vault.mode==='internet'?hint(p.relay):known.relay})
      }
      if (!l.inbound || p.type!=='request' || !this.issued || this.issued.expires<=now ||
          p.token!==this.issued.token || this.pending || this.request) return this.drop(l)
      const expires=this.issued.expires
      this.issued=undefined // A ticket cannot be raced or reused, even after rejection.
      if (!known && (this.nameConflict(p.name) || vault.contacts.length>=MAX_FRIENDS)) {
        this.drop(l)
        return this.fail(this.nameConflict(p.name)?'name':'full')
      }
      l.stage='approval'
      l.until=expires
      this.pending={link:l,expires,contact:{id:l.id,name:p.name,addresses:this.addressesFor(l,p.addresses),relay:hint(p.relay)}}
      return this.update()
    }
    if (l.stage==='request') {
      if (!this.request || l.id!==this.request.id || this.request.deadline<=now ||
          p.type!=='accepted' || !validName(p.name) || (known && known.name!==p.name)) return this.drop(l)
      return this.trusted(l,{id:l.id,name:p.name,addresses:this.request.addresses,relay:this.request.relay})
    }
    if (l.stage!=='trusted' || !known) return this.drop(l)
    l.seen=now
    switch (p.type) {
      case 'offer':{
        if (!isTicket(p.room) || (p.engine!=='java' && p.engine!=='rust') || typeof p.version!=='string') return this.drop(l)
        const game=friendProfile({engine:p.engine==='rust'?'horizon':'java',loader:'vanilla',mcVersion:p.version})
        if (!game || l.invited || this.game?.guest===l) return
        l.offer={...game,room:p.room}
        break
      }
      case 'cancel':
        l.offer=undefined
        if (this.game?.guest===l) {this.end();this.error='lost'}
        break
      case 'ignore':
        if (l.invited && l.invited===p.room) this.revoke(l)
        break
      case 'region':
        if (vault.mode==='internet' && hint(p.relay)!==undefined) this.trusted(l,{...known,relay:hint(p.relay)})
        return
      case 'lan':
        if (vault.mode==='lan') this.trusted(l,{...known,addresses:this.addressesFor(l,p.addresses)})
        return
      default: return this.drop(l)
    }
    this.update()
  }

  private publish(l:Link,game:Game) {
    if (!l.invited || !game.port || game.role!=='host' || !this.contact(l.id)) return
    this.network?.send({op:'share',link:l.link,port:game.port,name:this.contact(l.id)!.name})
    this.tell(l,{type:'offer',room:l.invited,engine:game.engine,version:game.version})
  }

  private revoke(l:Link) {
    l.invited=undefined
    l.playing=false
    this.network?.send({op:'revoke',link:l.link})
    this.tell(l,{type:'cancel'})
  }

  private end() {
    const game=this.game
    if (!game) return
    this.game=undefined
    game.waiting?.()
    if (game.guest) {
      this.network?.send({op:'revoke',link:game.guest.link})
    } else {
      for (const l of this.links.values()) if (l.invited) this.revoke(l)
    }
    this.update()
  }

  act(a:HubAction):HubState {
    try {
      if (a && typeof a==='object') this.perform(a)
    } catch { this.fail('helper') }
    this.update()
    return this.state()
  }

  private perform(a:HubAction) {
    const vault=this.vault
    if (a.action==='dismiss') {this.error=undefined;return}
    if (!vault || this.status==='locked') {
      if (a.action==='start' && this.account) {
        this.vault=undefined
        this.activate(this.account)
        return
      }
      return this.fail(this.account?'storage':'noAccount')
    }
    this.error=undefined
    if (a.action==='end') return this.end()
    if (a.action==='mode' || a.action==='stop' || a.action==='start') {
      if (this.game) return this.fail('busy')
      if (a.action==='stop') return this.shutdown()
      if (a.action==='start') return this.start()
      const mode='mode' in a?a.mode:undefined
      if ((mode!=='lan' && mode!=='internet') || mode===vault.mode) return
      const connected=this.status==='ready'
      this.shutdown()
      if (this.persist({mode}) && connected) this.start()
      return
    }
    if (a.action==='remove') {
      if (!this.contact(a.id)) return
      for (const l of this.links.values()) if (l.id===a.id) this.drop(l)
      this.retry.delete(a.id)
      this.dialing.delete(a.id)
      this.persist({contacts:vault.contacts.filter(c=>c.id!==a.id)})
      return
    }
    if (this.status!=='ready') return this.fail('offline')
    if (a.action==='cancel') {
      this.issued=undefined
      this.request=undefined
      for (const l of this.links.values()) if (l.stage==='request' || l.stage==='approval') this.drop(l)
      return
    }
    if (a.action==='copy' || a.action==='pair') {
      if (vault.contacts.length>=MAX_FRIENDS) return this.fail('full')
      if (this.request || this.pending) return this.fail('busy')
      if (vault.mode==='internet' && !this.relay) return this.fail('network')
      if (a.action==='copy') {
        if (vault.mode==='lan' && !this.addresses.length) return this.fail('network')
        if (!this.issued || this.issued.expires<=Date.now()) this.issued=invitation(vault.id,vault.mode,this.addresses,this.relayIndex)
        this.copy(this.issued.code)
        return
      }
      const code=decodeInvitation('code' in a ? a.code : null)
      if (!code) return this.fail('badCode')
      if (code.id===vault.id) return this.fail('self')
      if (code.mode!==vault.mode) return this.fail('wrongMode')
      if (this.friend(code.id)) return this.fail('duplicate')
      if (code.expires<Date.now()-30000) return this.fail('expired')
      this.issued=undefined
      this.request={...code,deadline:Math.min(Date.now()+10*60*1000,code.expires+30000)}
      this.dial(code)
      return
    }
    if (a.action==='accept' || a.action==='decline') {
      const current=this.pending
      if (!current || current.contact.id!==a.id) return this.fail('expired')
      const l=current.link
      if (a.action==='decline' || current.expires<=Date.now()) return this.drop(l)
      this.trusted(l,current.contact)
      if (l.stage==='trusted') this.tell(l,{type:'accepted',name:this.account!.name})
      return
    }
    if (!('id' in a)) return
    const l=this.friend(a.id)
    if (!l) return this.fail('offline')
    if (a.action==='invite') {
      const game=this.game
      if (!game || game.role!=='host' || !game.port || l.invited || l.offer) return this.fail('busy')
      if ([...this.links.values()].filter(c=>c.invited).length>=MAX_GUESTS) return this.fail('full')
      l.invited=ticket()
      this.publish(l,game)
    } else if (a.action==='revoke' && l.invited) this.revoke(l)
    else if (a.action==='ignore' && l.offer && this.game?.guest!==l) {
      this.tell(l,{type:'ignore',room:l.offer.room})
      l.offer=undefined
    }
  }

  async prepare(profile:Profile, request:FriendStart):Promise<FriendLaunch> {
    const kind=friendProfile(profile)
    if (this.status!=='ready' || !this.account || !kind || this.game ||
        !request || !['host','guest'].includes(request.role)) throw new VError('friends.invalid')
    const guest=request.role==='guest'?this.friend(request.id):undefined
    if (request.role==='guest' && (!guest?.offer || guest.offer.room!==request.room || !sameGame(guest.offer,kind))) {
      throw new VError('friends.invalid')
    }
    const invitees=request.role==='host'?request.invitees??[]:[]
    if (!Array.isArray(invitees) || invitees.length>MAX_GUESTS ||
        invitees.some(id=>!validId(id) || !this.friend(id) || this.friend(id)?.offer)) throw new VError('friends.invalid')
    // Keep consent on these particular authenticated links. A reconnect
    // during launch never silently inherits access to the world.
    for (const id of invitees) this.friend(id)!.invited=ticket()
    const game:Game={...kind,profileId:profile.id,signal:ticket(),role:request.role,guest}
    this.error=undefined
    this.game=game
    this.update()
    if (guest) {
      game.port=await new Promise<number|undefined>(resolve=>{
        const timer=setTimeout(()=>resolve(undefined),6000)
        game.waiting=port=>{clearTimeout(timer);resolve(port)}
        this.network?.send({op:'listen',link:guest.link})
      })
      game.waiting=undefined
      if (this.game!==game || !game.port) {
        if (this.game===game) this.end()
        throw new VError('friends.invalid')
      }
      this.update()
    }
    const active=()=>this.game===game
    let tail=''
    return {
      accountId:this.account.id,
      address:guest?'127.0.0.1:'+game.port:undefined,
      signal:guest?undefined:game.signal,
      active,
      output:chunk=>{
        if (!active() || guest) return
        const lines=(tail+chunk).split(/\r?\n/)
        tail=lines.pop()!.slice(-256)
        for (const s of lines) {
          const prefix='VISUAL_FRIEND_'+game.signal+' '
          if (!s.startsWith(prefix)) continue
          const value=s.slice(prefix.length)
          if (value==='END' || value==='ERROR') {
            this.end()
            if (value==='ERROR') this.fail('launch')
            return
          }
          if (!game.port && /^\d{4,5}$/.test(value) && validPort(+value)) {
            game.port=+value
            for (const l of this.links.values()) if (l.invited) this.publish(l,game)
            this.update()
          }
        }
      },
      close:()=>{if (active()) this.end()}
    }
  }
}
