import fs from 'node:fs'
import path from 'node:path'
import { generateKeyPairSync, createHash, randomUUID, createPrivateKey } from 'node:crypto'
import { safeStorage } from 'electron'
import type { Account } from './auth'
import { DATA_DIR } from './paths'
import type { HubMode } from '../shared/friends'

export interface Contact {id:string; name:string; addresses:string[]; relay?:number}
export interface Vault {
  version:1
  owner:string
  id:string
  key:string
  mode:HubMode
  contacts:Contact[]
}
export const validId = (id:unknown):id is string => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)
export const validName = (name:unknown):name is string => typeof name === 'string' && /^[A-Za-z0-9_]{1,16}$/.test(name)
export const ownerOf = (account:Account) => createHash('sha256')
  .update(JSON.stringify([account.id, account.type, account.uuid || ''])).digest('hex')

function requireKeyring() {
  if (!safeStorage.isEncryptionAvailable() ||
      (process.platform === 'linux' && ['basic_text','unknown'].includes(safeStorage.getSelectedStorageBackend()))) {
    throw new Error('storage')
  }
}

function fileFor(owner:string) {
  if (!validId(owner)) throw new Error('storage')
  return path.join(DATA_DIR,'friend-hub',owner+'.vault')
}

export function saveVault(vault:Vault) {
  requireKeyring()
  const file = fileFor(vault.owner)
  const tmp = file+'.'+randomUUID()+'.tmp'
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
  try {
    fs.writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(vault)), {flag:'wx',mode:0o600})
    fs.renameSync(tmp,file)
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
  }
}

export function openVault(account:Account):Vault {
  requireKeyring()
  const owner = ownerOf(account)
  const file = fileFor(owner)
  const stat = fs.lstatSync(file,{throwIfNoEntry:false})
  if (stat) {
    if (!stat.isFile() || stat.size > 128*1024) throw new Error('storage')
    const data:Vault = JSON.parse(safeStorage.decryptString(fs.readFileSync(file)))
    if (data.version !== 1 || data.owner !== owner || !validId(data.key) || !validId(data.id) ||
        !['lan','internet'].includes(data.mode) ||
        !Array.isArray(data.contacts) || data.contacts.length > 32 ||
        !data.contacts.every(c=>validId(c.id) && c.id !== data.id && validName(c.name) &&
          Array.isArray(c.addresses) && c.addresses.length <= 6 && c.addresses.every(a=>typeof a === 'string'))) throw new Error('storage')
    const privateKey = createPrivateKey({format:'jwk',key:{
      kty:'OKP', crv:'Ed25519',
      x:Buffer.from(data.id,'hex').toString('base64url'),
      d:Buffer.from(data.key,'hex').toString('base64url')
    }})
    if (privateKey.export({format:'jwk'}).x !== Buffer.from(data.id,'hex').toString('base64url')) throw new Error('storage')
    return data
  }
  const jwk = generateKeyPairSync('ed25519').privateKey.export({format:'jwk'})
  const vault:Vault = {
    version:1, owner, mode:'lan',contacts:[],
    id:Buffer.from(jwk.x!,'base64url').toString('hex'),
    key:Buffer.from(jwk.d!,'base64url').toString('hex')
  }
  saveVault(vault)
  return vault
}
