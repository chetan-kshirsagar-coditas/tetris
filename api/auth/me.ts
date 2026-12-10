import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadConfig, logConfigError } from '../_lib/config.js'
import { SESSION_COOKIE, parseCookies } from '../_lib/cookies.js'
import { unseal } from '../_lib/seal.js'

function send(res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra })
  res.end(JSON.stringify(body))
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    send(res, 405, { error: 'method_not_allowed' }, { Allow: 'GET' })
    return
  }
  let secret: string
  try {
    secret = loadConfig(process.env).sessionSecret
  } catch (e) {
    logConfigError(e)
    send(res, 401, { error: 'unauthorized' })
    return
  }
  const s = unseal<{ sub?: unknown; email?: unknown; name?: unknown; picture?: unknown }>(
    parseCookies(req.headers.cookie)[SESSION_COOKIE],
    secret,
  )
  if (!s || typeof s !== 'object' || typeof s.sub !== 'string' || !s.sub || typeof s.email !== 'string' || !s.email) {
    send(res, 401, { error: 'unauthorized' })
    return
  }
  send(res, 200, { sub: s.sub, email: s.email, name: s.name ?? null, picture: s.picture ?? null })
}
