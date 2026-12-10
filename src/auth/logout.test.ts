import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { randomBytes } from 'node:crypto'
import handler from '../../api/auth/logout'
import { seal } from '../../api/_lib/seal'
import { SESSION_COOKIE } from '../../api/_lib/cookies'

const BASE = 'https://potato.example.test'
const SECRET = 'k'.repeat(8) + randomBytes(24).toString('hex')
const ENV_KEYS = ['POTATO_BASE_URL', 'POTATO_CLIENT_ID', 'POTATO_CLIENT_SECRET', 'POTATO_REDIRECT_URI', 'SESSION_SECRET']
const saved: Record<string, string | undefined> = {}
const ACCESS = 'acc-' + randomBytes(8).toString('hex')
const REFRESH = 'ref-' + randomBytes(8).toString('hex')

function setEnv() {
  process.env.POTATO_BASE_URL = BASE
  process.env.POTATO_CLIENT_ID = 'client-x'
  process.env.POTATO_CLIENT_SECRET = 'cs-' + randomBytes(6).toString('hex')
  process.env.POTATO_REDIRECT_URI = 'https://app.example.test/api/auth/callback'
  process.env.SESSION_SECRET = SECRET
}
beforeAll(() => {
  for (const k of ENV_KEYS) saved[k] = process.env[k]
})
beforeEach(setEnv)
afterEach(() => {
  vi.unstubAllGlobals()
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k]
    else process.env[k] = saved[k]
  }
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mockRes(): any {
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
      if (!headers['content-type']) headers['content-type'] = 'application/json'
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
  return res
}

async function run(method: string, cookie?: string) {
  const res = mockRes()
  const req = { method, url: '/api/auth/x', query: {}, headers: { host: 'app.example.test', ...(cookie ? { cookie } : {}) } }
  await handler(req as never, res as never)
  const raw = res.headers['set-cookie']
  const cookies: string[] = raw === undefined ? [] : ([] as string[]).concat(raw)
  let json: unknown = null
  try {
    json = JSON.parse(res.body)
  } catch {
    json = null
  }
  return {
    status: res.statusCode as number,
    headers: res.headers as Record<string, string | string[]>,
    cookies,
    session: cookies.filter((c) => c.startsWith(SESSION_COOKIE + '=')),
    raw: res.body as string,
    json: json as Record<string, unknown> | null,
  }
}
const sess = (over: Record<string, unknown> = {}, secret = SECRET) =>
  `${SESSION_COOKIE}=${seal({ sub: 'u-1', email: 'a@coditas.com', name: 'Ann', picture: 'https://i.test/a.png', accessToken: ACCESS, refreshToken: REFRESH, ...over }, secret)}`
const tamper = (c: string) => {
  const i = c.indexOf('=')
  const buf = Buffer.from(c.slice(i + 1), 'base64url')
  buf[buf.length - 1] ^= 1
  return c.slice(0, i + 1) + buf.toString('base64url')
}

interface Call { url: string; method: string; auth: string; body: Record<string, unknown> }
let calls: Call[] = []
function mockFetch(mode: 'ok' | 'reject' | '500' = 'ok') {
  calls = []
  const f = vi.fn(async (url: unknown, init?: { method?: string; headers?: unknown; body?: unknown }) => {
    const h = init?.headers
    let auth = ''
    if (h instanceof Headers) auth = h.get('authorization') ?? ''
    else if (h && typeof h === 'object') {
      for (const [k, v] of Object.entries(h as Record<string, string>)) if (k.toLowerCase() === 'authorization') auth = v
    }
    let body: Record<string, unknown> = {}
    try {
      body = JSON.parse(String(init?.body))
    } catch {
      body = {}
    }
    calls.push({ url: String(url), method: String(init?.method ?? 'GET').toUpperCase(), auth, body })
    if (mode === 'reject') throw new Error('network down')
    if (mode === '500') return new Response('boom', { status: 500 })
    return new Response(JSON.stringify({ success: true }), { status: 200 })
  })
  vi.stubGlobal('fetch', f)
  return f
}
const revokes = () => calls.filter((c) => c.url === `${BASE}/auth/logout`)
const cleared = (r: { session: string[] }) => r.session.length >= 1 && r.session.every((c) => /Max-Age=0/i.test(c))

describe('logout', () => {
  it('revokes at Potato with bearer + refresh_token, returns success, clears cookie', async () => {
    mockFetch()
    const r = await run('POST', sess())
    expect(r.status).toBe(200)
    expect(r.json).toEqual({ success: true })
    expect(cleared(r)).toBe(true)
    expect(revokes()).toHaveLength(1)
    expect(revokes()[0].method).toBe('POST')
    expect(revokes()[0].auth).toBe(`Bearer ${ACCESS}`)
    expect(revokes()[0].body).toEqual({ refresh_token: REFRESH })
  })
  it('still succeeds when fetch rejects', async () => {
    mockFetch('reject')
    const r = await run('POST', sess())
    expect(r.status).toBe(200)
    expect(r.json).toEqual({ success: true })
    expect(cleared(r)).toBe(true)
  })
  it('still succeeds when Potato returns 500', async () => {
    mockFetch('500')
    const r = await run('POST', sess())
    expect(r.status).toBe(200)
    expect(cleared(r)).toBe(true)
  })
  it('no cookie: clears, 200, no revoke', async () => {
    mockFetch()
    const r = await run('POST')
    expect(r.status).toBe(200)
    expect(cleared(r)).toBe(true)
    expect(revokes()).toHaveLength(0)
  })
  it('tampered cookie: clears, 200, no revoke', async () => {
    mockFetch()
    const r = await run('POST', tamper(sess()))
    expect(r.status).toBe(200)
    expect(cleared(r)).toBe(true)
    expect(calls).toHaveLength(0)
  })
  it('405 with Allow: POST for GET, PUT, DELETE', async () => {
    mockFetch()
    for (const m of ['GET', 'PUT', 'DELETE']) {
      const r = await run(m, sess())
      expect(r.status).toBe(405)
      expect(String(r.headers['allow'])).toMatch(/POST/)
      expect(revokes()).toHaveLength(0)
    }
  })
})
