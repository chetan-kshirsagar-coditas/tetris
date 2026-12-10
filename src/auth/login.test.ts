import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import handler from '../../api/auth/login'
import { unseal } from '../../api/_lib/seal'
import { buildAuthorizeUrl } from '../../api/_lib/potato'

const SECRET = 'v1-secret-0123456789abcdef0123456789abcdef'
const CLIENT_SECRET = 'cs-visible-9f8e7d6c'
const BASE = 'https://potato.example.test'
const CLIENT_ID = 'client-abc'
const REDIRECT = 'https://app.example.test/api/auth/callback'
const KEYS = ['POTATO_BASE_URL', 'POTATO_CLIENT_ID', 'POTATO_CLIENT_SECRET', 'POTATO_REDIRECT_URI', 'SESSION_SECRET']
const saved: Record<string, string | undefined> = {}

function setEnv(redirect = REDIRECT) {
  process.env.POTATO_BASE_URL = BASE
  process.env.POTATO_CLIENT_ID = CLIENT_ID
  process.env.POTATO_CLIENT_SECRET = CLIENT_SECRET
  process.env.POTATO_REDIRECT_URI = redirect
  process.env.SESSION_SECRET = SECRET
}
beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k]
  setEnv()
})
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k]
    else process.env[k] = saved[k]
  }
})

function mockRes() {
  const headers: Record<string, string | string[]> = {}
  const res: Record<string, unknown> = {
    statusCode: 200,
    body: '',
    headersSent: false,
    setHeader(k: string, v: string | string[]) {
      headers[k.toLowerCase()] = v
      return res
    },
    getHeader: (k: string) => headers[k.toLowerCase()],
    appendHeader(k: string, v: string) {
      const key = k.toLowerCase()
      const cur = headers[key]
      headers[key] = cur === undefined ? v : ([] as string[]).concat(cur, v)
      return res
    },
    removeHeader(k: string) {
      delete headers[k.toLowerCase()]
    },
    writeHead(code: number, h?: Record<string, string | string[]>) {
      res.statusCode = code
      for (const [k, v] of Object.entries(h ?? {})) headers[k.toLowerCase()] = v
      return res
    },
    status(code: number) {
      res.statusCode = code
      return res
    },
    json(o: unknown) {
      res.body += JSON.stringify(o)
      return res
    },
    send(s: unknown) {
      res.body += typeof s === 'string' ? s : JSON.stringify(s)
      return res
    },
    write(s: unknown) {
      res.body += String(s)
      return true
    },
    end(s?: unknown) {
      if (s) res.body += String(s)
      return res
    },
  }
  Object.defineProperty(res, 'headers', { get: () => headers })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return res as any
}

async function run(method = 'GET', extra: Record<string, string> = {}) {
  const res = mockRes()
  const req = { method, url: '/api/auth/login', query: {}, headers: { host: 'app.test', ...extra } }
  let threw: unknown = null
  try {
    await handler(req as never, res as never)
  } catch (e) {
    threw = e
  }
  const raw = res.headers['set-cookie']
  const cookies: string[] = raw === undefined ? [] : ([] as string[]).concat(raw)
  return {
    status: res.statusCode as number,
    headers: res.headers as Record<string, string | string[]>,
    cookies,
    body: res.body as string,
    threw,
  }
}
const txOf = (cookies: string[]) => cookies.find((c) => c.startsWith('potato_tx='))
const txValue = (cookies: string[]) => txOf(cookies)!.split(';')[0].slice('potato_tx='.length)
const attrsOf = (c: string) => c.split(';').map((s) => s.trim().toLowerCase())
const s256 = (v: string) => createHash('sha256').update(v).digest('base64url')

describe('login handler (https redirect)', () => {
  it('redirects 302 to the authorize URL; challenge is S256 of the sealed verifier', async () => {
    const r = await run()
    expect(r.threw).toBeNull()
    expect(r.status).toBe(302)
    const loc = String(r.headers['location'])
    const u = new URL(loc)
    const state = u.searchParams.get('state')!
    const challenge = u.searchParams.get('code_challenge')!
    expect(state.length).toBeGreaterThan(8)
    expect(loc).toBe(buildAuthorizeUrl({ baseUrl: BASE.replace(/\/+$/, ''), clientId: CLIENT_ID, redirectUri: REDIRECT }, state, challenge))
    expect(txOf(r.cookies)).toBeTruthy()
    const data = unseal<{ verifier: string; state: string }>(txValue(r.cookies), SECRET)!
    expect(data.state).toBe(state)
    expect(s256(data.verifier)).toBe(challenge)
    expect(u.searchParams.get('code_challenge_method')).toBe('S256')
  })

  it('uses fresh state and verifier on every call', async () => {
    const a = await run()
    const b = await run()
    expect(new URL(String(a.headers['location'])).searchParams.get('state')).not.toBe(
      new URL(String(b.headers['location'])).searchParams.get('state'),
    )
    expect(txValue(a.cookies)).not.toBe(txValue(b.cookies))
  })

  it('cookie has Max-Age=600, HttpOnly, SameSite=Lax', async () => {
    const r = await run()
    const attrs = attrsOf(txOf(r.cookies)!)
    expect(attrs).toContain('max-age=600')
    expect(attrs).toContain('httponly')
    expect(attrs).toContain('samesite=lax')
  })

  it('Secure present for https redirect even when forwarded proto says http', async () => {
    setEnv('https://prod.example.test/api/auth/callback')
    const r = await run('GET', { 'x-forwarded-proto': 'http' })
    expect(attrsOf(txOf(r.cookies)!)).toContain('secure')
  })

  it('Secure absent for http://localhost despite spoofed x-forwarded-proto', async () => {
    setEnv('http://localhost:5173/api/auth/callback')
    const r = await run('GET', { 'x-forwarded-proto': 'https', 'x-forwarded-ssl': 'on' })
    expect(r.status).toBe(302)
    expect(attrsOf(txOf(r.cookies)!)).not.toContain('secure')
  })

  it('does not leak the verifier or client secret', async () => {
    const r = await run()
    const data = unseal<{ verifier: string }>(txValue(r.cookies), SECRET)!
    const loc = String(r.headers['location'])
    expect(loc).not.toContain(data.verifier)
    expect(loc).not.toContain(CLIENT_SECRET)
    expect(r.body).not.toContain(data.verifier)
    expect(r.body).not.toContain(CLIENT_SECRET)
  })

  it.each(['POST', 'PUT', 'DELETE', 'PATCH'])('%s returns 405 with Allow and no cookie', async (m) => {
    const r = await run(m)
    expect(r.status).toBe(405)
    expect(String(r.headers['allow'])).toMatch(/GET/)
    expect(r.cookies).toEqual([])
    expect(r.headers['location']).toBeUndefined()
  })

  it.each(KEYS)('missing %s gives a generic 500 without throwing', async (k) => {
    delete process.env[k]
    const r = await run()
    expect(r.threw).toBeNull()
    expect(r.status).toBe(500)
    expect(r.cookies).toEqual([])
    expect(r.headers['location']).toBeUndefined()
    for (const v of [SECRET, CLIENT_SECRET, BASE, CLIENT_ID, k]) expect(r.body).not.toContain(v)
  })

  it('invalid (too short) SESSION_SECRET gives a generic 500', async () => {
    process.env.SESSION_SECRET = 'short'
    const r = await run()
    expect(r.threw).toBeNull()
    expect(r.status).toBe(500)
    expect(r.body).not.toContain('short')
    expect(r.body).not.toContain(CLIENT_SECRET)
  })

  it('vercel.json rewrites the auth routes', () => {
    const p = resolve(__dirname, '../../vercel.json')
    expect(existsSync(p)).toBe(true)
    const cfg = JSON.parse(readFileSync(p, 'utf8'))
    for (const n of ['login', 'callback', 'me', 'logout']) {
      const rule = cfg.rewrites.find((x: { source: string }) => x.source === '/auth/' + n)
      expect(rule?.destination).toBe('/api/auth/' + n)
    }
  })
})
