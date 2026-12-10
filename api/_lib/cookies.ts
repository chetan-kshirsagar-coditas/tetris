export const TX_COOKIE = 'potato_tx'
export const SESSION_COOKIE = 'potato_session'

export function isSecureRedirect(redirectUri: string): boolean {
  try {
    const { hostname } = new URL(redirectUri)
    return !(hostname === 'localhost' || hostname === '127.0.0.1')
  } catch {
    return true
  }
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAgeSec: number; secure: boolean },
): string {
  const parts = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${opts.maxAgeSec}`]
  if (opts.secure) parts.push('Secure')
  return parts.join('; ')
}

export function clearCookie(name: string, secure: boolean): string {
  return serializeCookie(name, '', { maxAgeSec: 0, secure })
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=')
    if (idx < 0) continue
    const k = pair.slice(0, idx).trim()
    if (!k) continue
    out[k] = pair.slice(idx + 1).trim()
  }
  return out
}
