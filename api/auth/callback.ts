import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadConfig, logConfigError } from '../_lib/config.js'
import { SESSION_COOKIE, TX_COOKIE, clearCookie, isSecureRedirect, parseCookies, serializeCookie } from '../_lib/cookies.js'
import { exchangeCode, verifyIdToken } from '../_lib/potato.js'
import { seal, unseal } from '../_lib/seal.js'

const SESSION_MAX_AGE_SEC = 604800
const FAILED = '/?login=failed'

function redirect(res: ServerResponse, location: string, cookies: string[]): void {
  res.writeHead(302, { Location: location, 'Set-Cookie': cookies, 'Cache-Control': 'no-store' })
  res.end()
}

function queryOf(req: IncomingMessage): URLSearchParams {
  return new URL(req.url ?? '/', 'http://localhost').searchParams
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.writeHead(405)
    res.end()
    return
  }

  let cfg
  try {
    cfg = loadConfig(process.env)
  } catch (e) {
    logConfigError(e)
    redirect(res, FAILED, [clearCookie(TX_COOKIE, true)])
    return
  }
  const secure = isSecureRedirect(cfg.redirectUri)
  const fail = () => redirect(res, FAILED, [clearCookie(TX_COOKIE, secure)])

  try {
    const q = queryOf(req)
    const code = q.get('code')
    const state = q.get('state')
    const tx = unseal<{ state?: unknown; verifier?: unknown }>(
      parseCookies(req.headers.cookie)[TX_COOKIE],
      cfg.sessionSecret,
    )
    if (q.has('error') || !code || !state || !tx) return fail()
    if (typeof tx.state !== 'string' || typeof tx.verifier !== 'string' || tx.state !== state) return fail()

    const tokens = await exchangeCode(cfg, code, tx.verifier)
    const claims = await verifyIdToken(cfg, tokens.id_token, Math.floor(Date.now() / 1000))
    const session = seal(
      {
        sub: claims.sub,
        email: claims.email,
        name: claims.name,
        picture: claims.picture,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
      },
      cfg.sessionSecret,
    )
    redirect(res, '/', [
      serializeCookie(SESSION_COOKIE, session, { maxAgeSec: SESSION_MAX_AGE_SEC, secure }),
      clearCookie(TX_COOKIE, secure),
    ])
  } catch {
    fail()
  }
}
