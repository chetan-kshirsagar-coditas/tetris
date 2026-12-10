import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadConfig, logConfigError } from '../_lib/config.js'
import { TX_COOKIE, isSecureRedirect, serializeCookie } from '../_lib/cookies.js'
import { codeChallengeS256, generateCodeVerifier, generateState } from '../_lib/pkce.js'
import { buildAuthorizeUrl } from '../_lib/potato.js'
import { seal } from '../_lib/seal.js'

const TX_MAX_AGE_SEC = 600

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
    res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ error: 'server_error' }))
    return
  }
  const verifier = generateCodeVerifier()
  const state = generateState()
  const tx = seal({ state, verifier }, cfg.sessionSecret)
  res.writeHead(302, {
    Location: buildAuthorizeUrl(cfg, state, codeChallengeS256(verifier)),
    'Set-Cookie': serializeCookie(TX_COOKIE, tx, {
      maxAgeSec: TX_MAX_AGE_SEC,
      secure: isSecureRedirect(cfg.redirectUri),
    }),
    'Cache-Control': 'no-store',
  })
  res.end()
}
