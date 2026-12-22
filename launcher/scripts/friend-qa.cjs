// Isolated test harness. No profile, saved account or clipboard from the user.
const fs=require('node:fs'),path=require('node:path')
const {buildSync}=require('esbuild')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const {setTimeout:delay}=require('node:timers/promises')
const bundled=new Map()

function load(file,dir,safeStorage,appPath=root,stubs={}) {
  if (!bundled.has(file)) {
    const source=buildSync({
      entryPoints:[path.join(root,'src',file+'.ts')],bundle:true,format:'cjs',platform:'node',
      external:['electron','msmc'],write:false
    }).outputFiles[0].text
    bundled.set(file,new Function('require','module','exports','process',source))
  }
  const m={exports:{}}
  const scoped=Object.create(process)
  scoped.env={...process.env,VISUAL_CLIENT_DATA_DIR:dir}
  // A deliberate native run shares one verified executable across fixtures.
  const app={getAppPath:()=>appPath,getPath:key=>native && !stubs['node:child_process'] && key==='userData'?path.join(root,'node_modules','.cache','friend-qa'):dir}
  bundled.get(file)(k=>k==='electron'?{app,safeStorage}:k==='msmc'?{}:(stubs[k]??require(k)),m,m.exports,scoped)
  return m.exports
}

async function until(check,title,limit=12000){
  const before=Date.now()
  while(Date.now()-before<limit) {
    if(check())return
    await delay(50)
  }
  assert.fail('timeout '+title)
}

// Default tests never open a socket or request firewall permissions. This
// simulates control messages only. The optional native test covers game TCP.
const native=process.env.VISUAL_FRIEND_NETWORK_TEST==='1'
const memoryPeers=new Map()
let nextLink=0
function memoryTransport({id,mode},signal) {
  let stopped=false
  const routes=new Map()
  const send=event=>queueMicrotask(()=>{if(!stopped) signal(event)})
  const remove=link=>{
    const peer=routes.get(link)
    if(!peer) return
    routes.delete(link)
    peer.routes.delete(link)
    peer.send({event:'closed',link})
    send({event:'closed',link})
  }
  const self={routes,send,mode}
  memoryPeers.set(id,self)
  send({event:'ready',id,addresses:['127.0.0.1:31000']})
  if(mode==='internet')send({event:'relay',connected:true,index:0})
  return {
    send(cmd) {
      if(stopped) return
      if(cmd.op==='connect'){
        const peer=memoryPeers.get(cmd.id)
        if(!peer || peer.mode!==mode)return send({event:'failed',id:cmd.id})
        const link=++nextLink
        routes.set(link,peer)
        peer.routes.set(link,self)
        peer.send({event:'open',link,inbound:true,id})
        send({event:'open',link,inbound:false,id:cmd.id})
      }else if(cmd.op==='send') {
        routes.get(cmd.link)?.send({event:'message',link:cmd.link,payload:JSON.parse(JSON.stringify(cmd.payload))})
      }else if(cmd.op==='drop') remove(cmd.link)
      else if(cmd.op==='listen')send({event:'listening',link:cmd.link,port:46133})
    },
    close() {
      stopped=true
      if(memoryPeers.get(id)===self)memoryPeers.delete(id)
      for(const link of routes.keys())remove(link)
    }
  }
}

function client(dir,safeStorage,name,id=name,appPath=root) {
  const {FriendHub}=load('main/friend-hub',dir,safeStorage,appPath)
  const account={type:'offline',id,name}
  let code=''
  const hub=new FriendHub(state=>{
    assert(!JSON.stringify(state).match(/"(key|saved|addresses|token|signal|port|owner)"\s*:/))
  },text=>{code=text},native?undefined:memoryTransport)
  hub.activate(account)
  assert.equal(hub.state().status,'stopped')
  hub.act({action:'start'})
  return {
    dir,hub,account,
    state:()=>hub.state(),act:(action,more)=>hub.act({action,...more}),
    invite:()=>{code='';hub.act({action:'copy'});assert(/^VC1-/.test(code));return code},
    finish:()=>hub.shutdown()
  }
}

async function pair(a,b,mode='lan') {
  if (mode!=='lan') for(const user of [a,b]) user.act('mode',{mode})
  await until(()=>[a,b].every(c=>c.state().status==='ready' && (mode==='lan'||c.state().relay)),'native transports ready',30000).catch(e=>{
    console.error([a,b].map(c=>{const {status,relay,error}=c.state();return {status,relay,error}}))
    throw e
  })
  const code=a.invite()
  b.act('pair',{code})
  await until(()=>a.state().pending,'mutual approval',20000)
  assert.equal(a.state().pending.id,b.state().id)
  assert.equal(a.state().contacts.length,0)
  assert.equal(b.state().contacts.length,0)
  a.act('accept',{id:b.state().id})
  await until(()=>a.state().contacts[0]?.online && b.state().contacts[0]?.online,'saved contacts')
  return code
}
module.exports={load,root,client,until,pair,native,memoryTransport}
