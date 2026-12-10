import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadConfig, logConfigError } from '../_lib/config.js'
import { SESSION_COOKIE, clearCookie, isSecureRedirect, parseCookies } from '../_lib/cookies.js'
import { revokeSession } from '../_lib/potato.js'
import { unseal } from '../_lib/seal.js'

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'POST', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ error: 'method_not_allowed' }))
    return
  }
  let secure = true
  try {
    const cfg = loadConfig(process.env)
    secure = isSecureRedirect(cfg.redirectUri)
    const s = unseal<{ accessToken?: unknown; refreshToken?: unknown }>(
      parseCookies(req.headers.cookie)[SESSION_COOKIE],
      cfg.sessionSecret,
    )
    if (s && typeof s.accessToken === 'string' && typeof s.refreshToken === 'string') {
      await revokeSession(cfg, s.accessToken, s.refreshToken)
    }
  } catch (e) {
    logConfigError(e)
    /* always clear the session */
  }
  res.writeHead(200, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Set-Cookie': [clearCookie(SESSION_COOKIE, secure)],
  })
  res.end(JSON.stringify({ success: true }))
}
