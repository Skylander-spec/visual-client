// From launcher/ after npm run build:friends: npx electron scripts/smoke-friends.cjs
// No network by default. To run native tests deliberately, explicitly opt in
// with VISUAL_FRIEND_NETWORK_TEST=1. Only then is --internet available.
const {app,safeStorage}=require('electron')
const {client,pair,until,root,native}=require('./friend-qa.cjs')
if(process.argv.includes('--internet') && !native)throw Error('Network smoke tests require explicit opt-in')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'visual-vault-'))
app.setPath('userData',temp)
app.disableHardwareAcceleration()
app.whenReady().then(async()=>{
  const users=[]
  try {
    const make=(folder,name)=>{
      const user=client(path.join(temp,folder),safeStorage,name,'12345678',process.env.VISUAL_FRIEND_ASAR||root)
      users.push(user)
      return user
    }
    const a=make('a','Snow'),b=make('b','Flake')
    const mode=process.argv.includes('--internet')?'internet':'lan'
    await pair(a,b,mode)
    for (const c of [a,b]) {
      const storage=path.join(c.dir,'friend-hub')
      const files=fs.readdirSync(storage)
      assert.equal(files.length,1)
      const bytes=fs.readFileSync(path.join(storage,files[0]))
      const v=JSON.parse(safeStorage.decryptString(bytes))
      assert.equal(v.id,c.state().id)
      assert.equal(v.contacts.length,1)
      for (const secret of [v.id,v.key,v.contacts[0].name,v.contacts[0].id]) assert.ok(!bytes.includes(secret))
    }
    const id=b.state().id
    b.finish()
    await until(()=>!a.state().contacts[0].online,'closed')
    const c=make('b','Flake')
    assert.equal(c.state().id,id)
    await until(()=>c.state().contacts[0]?.online && a.state().contacts[0]?.online,'reconnected',45000)
    if(mode==='internet') {
      for (const user of [a,c]) user.act('mode',{mode:'lan'})
      await until(()=>c.state().contacts[0]?.online && a.state().contacts[0]?.online,'LAN rediscovery',32000)
      assert(!c.state().relay && !a.state().relay)
      console.log('PASS moved from Internet to LAN without a new code')
    }
    c.hub.activate({id:'2',type:'offline',name:'Snow'})
    assert.equal(c.state().contacts.length,0)
    assert.notEqual(c.state().id,a.state().id)
    await until(()=>!a.state().contacts[0].online,'switched')
    console.log('PASS',native?mode:'simulated','OS safeStorage, pair, encrypted files, automatic reconnect and account isolation')
  } finally {users.forEach(c=>c.finish())}
}).then(()=>app.quit()).catch(err=>{console.error(err.message);app.exit(1)})
