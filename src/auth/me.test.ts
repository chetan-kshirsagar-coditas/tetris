import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { randomBytes } from 'node:crypto'
import handler from '../../api/auth/me'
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

describe('me', () => {
  it('returns exactly the profile for a valid session', async () => {
    const r = await run('GET', sess())
    expect(r.status).toBe(200)
    expect(String(r.headers['content-type'])).toMatch(/application\/json/)
    expect(r.json).toEqual({ sub: 'u-1', email: 'a@coditas.com', name: 'Ann', picture: 'https://i.test/a.png' })
    expect(Object.keys(r.json!).sort()).toEqual(['email', 'name', 'picture', 'sub'])
  })
  it('never leaks tokens', async () => {
    const r = await run('GET', sess())
    expect(r.raw).not.toContain(ACCESS)
    expect(r.raw).not.toContain(REFRESH)
    expect(r.raw).not.toMatch(/accessToken|refreshToken/)
  })
  it('sets Cache-Control no-store', async () => {
    const r = await run('GET', sess())
    expect(String(r.headers['cache-control'])).toMatch(/no-store/)
  })
  it('401 json without cookie', async () => {
    const r = await run('GET')
    expect(r.status).toBe(401)
    expect(r.json).not.toBeNull()
  })
  it('401 for tampered cookie', async () => {
    expect((await run('GET', tamper(sess()))).status).toBe(401)
  })
  it('401 for cookie sealed with another secret', async () => {
    expect((await run('GET', sess({}, 'z'.repeat(40)))).status).toBe(401)
  })
  it('401 when sub or email missing', async () => {
    expect((await run('GET', sess({ sub: undefined }))).status).toBe(401)
    expect((await run('GET', sess({ email: undefined }))).status).toBe(401)
  })
  it('405 for non-GET', async () => {
    for (const m of ['POST', 'PUT', 'DELETE']) expect((await run(m, sess())).status).toBe(405)
  })
})
