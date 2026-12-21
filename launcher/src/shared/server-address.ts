/** The same parser is used before IPC and again when building the engine arguments. */
export function serverAddress(input: unknown): string | undefined {
  if (typeof input !== 'string' || input.length > 300) return
  const raw = input.trim()
  if (!raw || /[^\p{L}\p{N}.\-:[\]]/u.test(raw)) return
  const ipv6 = raw.startsWith('[') || raw.split(':').length > 2
  const match = ipv6 && !raw.startsWith('[')
    ? [raw, '[' + raw + ']', '']
    : /^(\[[^\]]+\]|[^:]+)(?::([0-9]{1,5}))?$/.exec(raw)
  if (!match) return
  const [, host, port] = match
  if (port && (Number(port) < 1 || Number(port) > 65535)) return
  try {
    const name = new URL('http://' + host).hostname
    if (!name || name.length > 253) return
    if (ipv6) {
      if (!name.startsWith('[')) return
    } else {
      if (name.split('.').some(s => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s))) return
      // Avoid implicit changes such as 127.1, octal and hexadecimal IPs.
      if (/^[0-9.]+$/.test(name) && name !== host) return
    }
    return port ? name + ':' + Number(port) : name
  } catch { return }
}
