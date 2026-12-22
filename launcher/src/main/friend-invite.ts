import { isIPv4 } from 'node:net'
import { randomBytes } from 'node:crypto'
import type { HubMode } from '../shared/friends'

export const lifetime = 10*60*1000
export const ticket = () => randomBytes(16).toString('hex')

function split(address:string) {
  const [ip,port,...extra] = address.split(':')
  if (extra.length || !isIPv4(ip) || !/^\d{4,5}$/.test(port) || +port < 1024 || +port > 65535) return
  const parts = ip.split('.').map(Number)
  if (ip==='127.0.0.1' || parts[0]===10 || (parts[0]===192 && parts[1]===168) ||
      (parts[0]===172 && parts[1]>=16 && parts[1]<=31)) return {parts,port:+port}
}

export function localAddresses(value:unknown) {
  if (!Array.isArray(value) || value.length>6) return []
  return [...new Set<string>(value.filter(a=>typeof a === 'string' && a.length<=21 && split(a)))]
}

export function invitation(id:string, mode:HubMode, addresses:string[], relay=0) {
  const token = ticket()
  const expires = Date.now()+lifetime
  const list = mode==='lan'? localAddresses(addresses):[]
  const data = Buffer.alloc(53+6*list.length)
  data[0] = mode==='lan'?0:1+relay
  data.write(id,1,32,'hex')
  data.write(token,33,16,'hex')
  data.writeUInt32BE(Math.floor(expires/1000),49)
  list.forEach((s,i)=>{
    const address = split(s)!
    data.set(address.parts,53+6*i)
    data.writeUInt16BE(address.port,57+6*i)
  })
  return {token,expires,code:'VC1-'+data.toString('base64url')}
}

export function decodeInvitation(code:unknown) {
  if (typeof code !== 'string' || code.length>160) return
  const text = code.trim()
  if (!/^VC1-[A-Za-z0-9_-]+$/.test(text)) return
  const data = Buffer.from(text.slice(4),'base64url')
  if (data.toString('base64url')!==text.slice(4) || data.length<53 || data.length>89 ||
      (data.length-53)%6 || data[0]>4 || (data[0]!==0)!==(data.length===53)) return
  const mode:HubMode = data[0]===0?'lan':'internet'
  const id = data.toString('hex',1,33)
  const token = data.toString('hex',33,49)
  const expires = data.readUInt32BE(49)*1000
  const addresses:string[]=[]
  for(let i=53;i<data.length;i+=6) {
    const address = [...data.subarray(i,i+4)].join('.')+':'+data.readUInt16BE(i+4)
    if (!split(address)) return
    addresses.push(address)
  }
  return {mode,id,token,expires,addresses,relay:mode==='lan'?undefined:data[0]-1}
}
