const test = require('node:test')
const assert = require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net')
const {once}=require('node:events')
const {setTimeout:delay}=require('node:timers/promises')
const {client,root,load,until,pair,native}=require('./friend-qa.cjs')
const fixture=t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'visual-friend-tests-'))
  const users=[]
  // In-memory stand-in for the OS for node:test. The Electron smoke test
  // separately exercises the real platform vault.
  const secrets=new Map()
  const keyring={
    isEncryptionAvailable:()=>true,getSelectedStorageBackend:()=>'kwallet6',
    encryptString:s=>{const key=String(secrets.size);secrets.set(key,s);return Buffer.from(key)},
    decryptString:buf=>{assert(secrets.has(buf.toString()));return secrets.get(buf.toString())}
  }
  const user=(folder,name=folder,id='local-123')=>{
    const c=client(path.join(dir,folder),keyring,name,id)
    users.push(c)
    return c
  }
  t.after(async()=>{
    users.forEach(c=>c.finish())
    await delay(120)
    fs.rmSync(dir,{recursive:true,force:true,maxRetries:4,retryDelay:120})
  })
  return {user,dir,keyring}
}

test('device key is per account and installation. Keyring failure and corrupt state fail closed',t=>{
  const {dir,keyring}=fixture(t)
  const {openVault,saveVault}=load('main/friend-vault',dir,keyring)
  const a={id:'a',name:'Sweet',type:'offline'}
  const v=openVault(a)
  assert.equal(openVault({...a,name:'Renamed'}).id,v.id)
  assert.notEqual(openVault({...a,id:'b'}).id,v.id)
  assert.notEqual(openVault({...a,type:'microsoft',uuid:'new'}).id,v.id)
  assert.notEqual(load('main/friend-vault',path.join(dir,'second'),keyring).openVault(a).id,v.id)
  const file=path.join(dir,'friend-hub',v.owner+'.vault')
  const bytes=fs.readFileSync(file)
  assert.ok(!bytes.includes(v.key))
  keyring.isEncryptionAvailable=()=>false
  assert.throws(()=>openVault(a))
  assert.throws(()=>saveVault(v))
  assert.deepEqual(fs.readFileSync(file),bytes)
  keyring.isEncryptionAvailable=()=>true
  fs.writeFileSync(file,'broken')
  assert.throws(()=>openVault(a))
  assert.equal(fs.readFileSync(file,'utf8'),'broken')
})

test('invitations carry a random ticket and only private addresses. No username lookup',()=>{
  const {invitation,decodeInvitation,localAddresses}=load('main/friend-invite',root)
  const id='aa'.repeat(32),addrs=['192.168.10.3:34030','127.0.0.1:33911']
  const lan=invitation(id,'lan',addrs)
  assert.deepEqual(decodeInvitation(lan.code).addresses,addrs)
  assert.equal(decodeInvitation(lan.code).token,lan.token)
  const wan=invitation(id,'internet',addrs)
  assert.deepEqual(decodeInvitation(wan.code).addresses,[])
  assert.notEqual(lan.token,wan.token)
  for(const a of ['Alice',null,'http://127.0.0.1','VC1-'+id,lan.code+'X','VC1-'.repeat(500),{},42]) assert.equal(decodeInvitation(a),undefined)
  assert.deepEqual(localAddresses(['192.168.100.1:80','203.0.113.1:8080','10.0.0.1:65536','bad','10.0.0.2:9090']),['10.0.0.2:9090'])
})

test('profiles require matching supported game and engine',()=>{
  const {friendProfile,sameGame}=load('shared/friends',root)
  const java=friendProfile({loader:'fabric',mcVersion:'1.21.11'})
  assert(sameGame(java,{engine:'java',version:'1.21.11'}))
  assert(!sameGame(java,friendProfile({loader:'vanilla',mcVersion:'1.21.2'})))
  assert(!sameGame(java,friendProfile({engine:'horizon',mcVersion:'26.3'})))
  assert(!friendProfile({loader:'forge',mcVersion:'1.21.11'}))
  assert(!friendProfile({engine:'horizon',mcVersion:'1.21.11'}))
  const blood=friendProfile({engine:'blood',mcVersion:'26.3'})
  assert(sameGame(blood,friendProfile({engine:'horizon',mcVersion:'26.3'})))
  assert(!sameGame(blood,java))
  assert(!friendProfile({engine:'blood',mcVersion:'1.21.11'}))
})

test('two actual endpoints, confirmation, identity restart, spoof rejection, world isolation and revocation',{skip:!native,timeout:65000},async t=>{
  const {user}=fixture(t)
  const a=user('Alice'),b=user('Bob')
  const code=await pair(a,b)
  const alice=a.state().id,bob=b.state().id
  assert.equal(a.act('pair',{code}).error,'self')
  assert.equal(b.act('pair',{code}).error,'duplicate')
  const impostor=user('NewPC','Bob')
  await until(()=>impostor.state().status==='ready','impostor ready')
  assert.notEqual(impostor.state().id,bob)
  assert.equal(impostor.state().contacts.length,0)
  impostor.act('pair',{code})
  await until(()=>!!impostor.state().error,'ticket cannot be replayed')
  assert(!a.state().pending)
  assert.equal(a.state().contacts.length,1)
  impostor.finish()
  const saved=b.state().id
  b.finish()
  await until(()=>!a.state().contacts[0].online,'disconnect')
  const other=user('Bob','Bob','different-local-id')
  assert.equal(other.state().contacts.length,0)
  other.finish()
  const c=user('Bob')
  assert.equal(c.state().id,saved)
  assert.equal(c.state().contacts[0].id,alice)
  await until(()=>c.state().contacts[0]?.online && a.state().contacts[0]?.online,'automatic reconnect',22000)
  const profile={id:'test',engine:'java',loader:'vanilla',mcVersion:'1.21.11'}
  const host=await a.hub.prepare(profile,{role:'host'})
  assert.equal(a.act('invite',{id:bob}).error,'busy')
  host.output('VISUAL_FRIEND_untrusted 12345\n')
  assert(!a.state().game.ready)
  let count=0,socket
  const server=net.createServer(s=>{
    socket=s
    count++
    s.on('error',()=>{})
    s.once('data',()=>s.write('ready'))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{socket?.destroy();server.close()})
  host.output('VISUAL_FRIEND_'+host.signal.slice(0,8))
  host.output(host.signal.slice(8)+' '+server.address().port+'\r\n')
  assert(a.state().game.ready)
  a.act('invite',{id:bob})
  await until(()=>!!c.state().contacts[0].offer,'game offer')
  const request={role:'guest',id:alice,room:c.state().contacts[0].offer.room}
  await assert.rejects(c.hub.prepare({...profile,mcVersion:'1.21.2'},request))
  await assert.rejects(c.hub.prepare(profile,{...request,room:'stale'}))
  const guest=await c.hub.prepare(profile,request)
  const login=name=>Buffer.concat([Buffer.from([16,0,255,6,9]),Buffer.from('127.0.0.1'),Buffer.from([99,221,2,18+name.length,0,name.length]),Buffer.from(name),Buffer.alloc(16)])
  const connect=name=>{
    const s=net.connect(+guest.address.split(':')[1],'127.0.0.1')
    s.on('error',()=>{})
    s.write(login(name))
    t.after(()=>s.destroy())
    return s
  }
  const bad=connect('Alice')
  await until(()=>bad.destroyed,'wrong name shut down')
  assert.equal(count,0)
  const good=connect('Bob')
  const [data]=await once(good,'data')
  assert.equal(data.toString(),'ready')
  assert.equal(count,1)
  assert.equal(a.state().contacts[0].playing,true)
  a.act('revoke',{id:bob})
  await until(()=>good.destroyed && !c.state().game && !c.state().contacts[0].offer,'revoke active game')
  assert(!guest.active())
  a.act('invite',{id:bob})
  await until(()=>c.state().contacts[0]?.offer,'invite again')
  host.output('VISUAL_FRIEND_'+host.signal+' END\n')
  await until(()=>!c.state().contacts[0].offer,'world end')
  assert(!host.active())
  assert.equal(a.state().game,undefined)
  a.act('remove',{id:bob})
  await until(()=>!c.state().contacts[0].online,'remove')
  assert.deepEqual(a.state().contacts,[])
  a.finish()
  assert.equal(user('Alice').state().contacts.length,0)
})

test('declining and cancelling a ticket give no access',{timeout:30000},async t=>{
  const {user}=fixture(t),a=user('A'),b=user('B')
  await until(()=>[a,b].every(c=>c.state().status==='ready'),'ready')
  const first=a.invite()
  a.act('cancel')
  b.act('pair',{code:first})
  await until(()=>!!b.state().error,'ticket revoked')
  const second=a.invite()
  assert.notEqual(first,second)
  b.act('pair',{code:second})
  await until(()=>!!a.state().pending,'new request')
  a.act('decline',{id:b.state().id})
  await until(()=>b.state().error==='declined','declined')
  assert(!a.state().contacts.length && !b.state().contacts.length)
})

test('preselect an authenticated friend, cancel a share, then re-pair after one-sided removal',{timeout:48000},async t=>{
  const {user}=fixture(t),a=user('Bee'),b=user('Bear')
  await pair(a,b)
  const id=b.state().id,profile={engine:'horizon',mcVersion:'26.3',id:'native'}
  await assert.rejects(a.hub.prepare(profile,{role:'host',invitees:['unknown']}))
  const host=await a.hub.prepare(profile,{role:'host',invitees:[id]})
  assert.equal(a.state().contacts[0].invited,true)
  assert(!b.state().contacts[0].offer)
  host.output('VISUAL_FRIEND_'+host.signal+' 50006\n')
  await until(()=>b.state().contacts[0].offer,'queued invite delivered')
  a.act('end')
  await until(()=>!b.state().contacts[0].offer,'ended before joining')
  a.act('remove',{id})
  await until(()=>!b.state().contacts[0].online,'forgotten')
  assert.equal(a.state().contacts.length,0)
  assert.equal(b.state().contacts.length,1)
  a.act('pair',{code:b.invite()})
  await until(()=>b.state().pending,'new approval')
  b.act('accept',{id:a.state().id})
  await until(()=>a.state().contacts[0]?.online,'restored contact')
  assert.equal(b.state().contacts.length,1)
  assert.equal(a.state().contacts[0].id,id)
})

test('unlock and every read stay local even after a restart with known contacts and Internet selected', async t=>{
  const {dir,keyring}=fixture(t)
  const {FriendHub}=load('main/friend-hub',dir,keyring)
  const {openVault,saveVault}=load('main/friend-vault',dir,keyring)
  const account={type:'offline',id:'active',name:'Player'}
  const original=openVault(account)
  saveVault({...original,mode:'internet',contacts:[{id:'ab'.repeat(32),name:'Friend',addresses:[]}]})
  let starts=0,stops=0,fail
  const hub=new FriendHub(()=>{},()=>assert.fail('unexpected clipboard'),(vault,event,error)=>{
    starts++;fail=error
    queueMicrotask(()=>event({event:'ready',id:vault.id,addresses:[]}))
    return {send(){},close(){stops++}}
  })
  t.after(()=>hub.shutdown())
  hub.activate(account)
  assert.equal(hub.state().name,'Player')
  assert.equal(hub.state().id,original.id)
  assert.equal(hub.state().contacts[0].name,'Friend')
  assert(!hub.state().contacts[0].online)
  for(let i=0;i<50;i++) assert.equal(hub.state(true).status,'stopped')
  assert.equal(hub.act({action:'copy'}).error,'offline')
  assert.equal(hub.act({action:'mode',mode:'lan'}).status,'stopped')
  assert.equal(hub.act({action:'mode',mode:'internet'}).status,'stopped')
  assert.equal(starts,0)
  hub.act({action:'start'})
  hub.act({action:'start'})
  await until(()=>hub.state().status==='ready','connected after click')
  hub.activate(account)
  assert.equal(starts,1)
  hub.activate({...account,id:'other'})
  assert.equal(stops,1)
  assert.deepEqual(hub.state().contacts,[])
  hub.activate(account)
  assert.equal(hub.state().status,'stopped')
  assert.equal(starts,1)
  hub.act({action:'start'})
  await until(()=>hub.state().status==='ready','explicit start')
  fail()
  hub.act({action:'dismiss'})
  assert.equal(hub.state(true).status,'stopped')
  assert.equal(starts,2)
  assert.equal(stops,2)
})

test('typing a saved offline name never switches accounts or opens the saved friends list',t=>{
  const {dir,keyring}=fixture(t)
  const auth=load('main/auth',dir,keyring)
  const {openVault,saveVault}=load('main/friend-vault',dir,keyring)
  const first=auth.loginOffline('Tester_123')
  const original=openVault(first)
  saveVault({...original,contacts:[{id:'cd'.repeat(32),name:'Buddy',addresses:[]}]})
  const second=auth.loginOffline('Second')
  assert.deepEqual(openVault(second).contacts,[])
  for(const name of ['Tester_123','TESTER_123','Tester_123!',null,'$%']){
    assert.throws(()=>auth.loginOffline(name))
    assert.equal(auth.getActiveAccount().id,second.id)
  }
  assert.equal(auth.listAccounts().length,2)
  const saved=auth.setActiveAccount(first.id)
  assert.equal(openVault(saved).contacts[0].name,'Buddy')
  auth.removeAccount(first.id)
  const next=auth.loginOffline(first.name)
  assert.notEqual(next.id,first.id)
  assert.notEqual(openVault(next).id,original.id)
  assert.deepEqual(openVault(next).contacts,[])
})

test('a guest needs the right active offer and loses access as soon as the host revokes it',async t=>{
  const {user}=fixture(t),a=user('North'),b=user('South')
  await pair(a,b)
  const p={id:'play',engine:'java',loader:'vanilla',mcVersion:'1.21.4'}
  const host=await a.hub.prepare(p,{role:'host',invitees:[b.state().id]})
  host.output('VISUAL_FRIEND_bad 20001\n')
  assert.equal(a.state().game.ready,false)
  host.output('VISUAL_FRIEND_'+host.signal.slice(0,8))
  host.output(host.signal.slice(8)+' 31001\r\n')
  await until(()=>b.state().contacts[0].offer,'share')
  const req={role:'guest',id:a.state().id,room:b.state().contacts[0].offer.room}
  await assert.rejects(b.hub.prepare({...p,mcVersion:'1.21.11'},req))
  await assert.rejects(b.hub.prepare(p,{...req,room:'expired'}))
  const guest=await b.hub.prepare(p,req)
  assert(guest.active())
  assert.match(guest.address,/^127\.0\.0\.1:\d+$/)
  a.act('revoke',{id:b.state().id})
  await until(()=>!b.state().game,'revoked')
  assert(!guest.active())
  await assert.rejects(b.hub.prepare(p,req))
  assert(b.state().contacts[0].online)
  host.output('VISUAL_FRIEND_'+host.signal+' END\n')
  assert(!host.active())
})

test('stable helper path across upgrades, no parallel restart, no automatic retry after exit',async t=>{
  const {dir,keyring}=fixture(t)
  const {createHash}=require('node:crypto')
  const {EventEmitter}=require('node:events')
  const {PassThrough}=require('node:stream')
  const appPath=path.join(dir,'package')
  const base=path.join(appPath,'build','friends')
  fs.mkdirSync(base,{recursive:true})
  const name=process.platform==='win32'?'visual-friends.exe':'visual-friends'
  const stage=(version,tamper=false)=>{
    const bytes=Buffer.from('test fixture, no executable. v'+version)
    const sha256=createHash('sha256').update(bytes).digest('hex')
    fs.writeFileSync(path.join(base,name),tamper?Buffer.from('bad'):bytes)
    fs.writeFileSync(path.join(base,'manifest.json'),JSON.stringify({
      protocol:1,platform:process.platform+'-'+process.arch,sha256
    }))
  }
  stage(1)
  const children=[]
  let running=0,peak=0,failures=0
  const fake={spawn(file,args,options){
    assert.equal(args.length,0)
    assert.equal(options.windowsHide,true)
    assert.equal(options.shell,false)
    const child=new EventEmitter()
    peak=Math.max(peak,++running)
    children.push({file,bytes:fs.readFileSync(file).toString(),child})
    child.stdout=new PassThrough()
    child.stdin=new PassThrough()
    child.stdin.resume()
    child.exitCode=null
    child.finish=()=>{
      if(child.exitCode!==null)return
      running--
      child.exitCode=0
      child.stdout.end()
      child.emit('exit',0)
      child.emit('close',0)
    }
    child.kill=child.finish
    child.stdin.on('end',()=>setTimeout(child.finish,100))
    return child
  }}
  const {transport}=load('main/friend-transport',dir,keyring,appPath,{'node:child_process':fake})
  const begin=()=>transport({mode:'lan',key:'unused'},()=>{},()=>{failures++})
  const a=begin()
  await until(()=>children.length===1,'first spawn')
  a.close()
  stage(2)
  const b=begin()
  b.close()
  const c=begin()
  await until(()=>children.length===2,'second spawn')
  assert.equal(peak,1)
  assert.equal(children[0].file,children[1].file)
  assert.equal(children[0].file,path.join(dir,'runtime','friends',name))
  assert.notEqual(children[0].bytes,children[1].bytes)
  children[1].child.finish()
  await delay(200)
  assert.equal(failures,1)
  assert.equal(running,0)
  c.close()
  stage(3,true)
  const d=begin()
  await until(()=>failures===2,'rejected invalid hash')
  d.close()
  assert.equal(children.length,2)
  assert.equal(fs.readFileSync(children[0].file).toString(),children[1].bytes)
})
