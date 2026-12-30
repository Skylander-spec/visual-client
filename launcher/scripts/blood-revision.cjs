const {createHash} = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../..')
const source = path.join(root,'blood-engine')
const version = '0.0.26'
const libraries = {
  'win32-x64':'visual_blood.dll',
  'darwin-arm64':'libvisual_blood.dylib',
  'linux-x64':'libvisual_blood.so',
  'linux-arm64':'libvisual_blood.so'
}
// Track executable source and the pinned integration together. Normalize for cross-OS checkouts.
function revision() {
  const hash = createHash('sha256')
  hash.update(version+'\0')
  for (const file of [...fs.readdirSync(source).filter(s=>s.endsWith('.blood')).sort(),'../rust-engine/visual-blood.patch','../rust-engine/visual-clarity.patch']) {
    hash.update(file+'\0').update(fs.readFileSync(path.resolve(source,file),'utf8').replace(/\r\n/g,'\n')).update('\0')
  }
  return hash.digest('hex')
}
module.exports = {source, version, revision, libraries}
