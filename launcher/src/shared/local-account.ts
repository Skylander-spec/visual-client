// Normalise once before checking a name, both in the account picker and in IPC.
// A newly entered name is never a credential for an existing local account.
export function offlineNameOf(value:unknown):string {
  return typeof value==='string'?value.replace(/[^A-Za-z0-9_]/g,'').slice(0,16):''
}

export function existingOfflineAccount(accounts:{name:string;type:string}[],name:string) {
  const clean=offlineNameOf(name).toLowerCase()
  return accounts.some(a=>a.type==='offline' && a.name.toLowerCase()===clean)
}
