import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSign, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto'
import handler from '../../api/auth/callback'
import { seal, unseal } from '../../api/_lib/seal'
import { SESSION_COOKIE, TX_COOKIE } from '../../api/_lib/cookies'

const BASE = 'https://potato.example.test'
const CLIENT_ID = 'client-abc'
const CLIENT_SECRET = 'cs-' + randomBytes(8).toString('hex')
const SESSION_SECRET = 's'.repeat(8) + randomBytes(24).toString('hex')
const REDIRECT = 'https://app.example.test/api/auth/callback'
const KID = 'kid-t4'
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url')
const nowSec = () => Math.floor(Date.now() / 1000)

let priv: KeyObject
let otherPriv: KeyObject
let jwk: Record<string, unknown>
const ENV_KEYS = ['POTATO_BASE_URL', 'POTATO_CLIENT_ID', 'POTATO_CLIENT_SECRET', 'POTATO_REDIRECT_URI', 'SESSION_SECRET']
const savedEnv: Record<string, string | undefined> = {}

function setEnv(over: Record<string, string | undefined> = {}) {
  const e: Record<string, string | undefined> = {
    POTATO_BASE_URL: BASE,
    POTATO_CLIENT_ID: CLIENT_ID,
    POTATO_CLIENT_SECRET: CLIENT_SECRET,
    POTATO_REDIRECT_URI: REDIRECT,
    SESSION_SECRET,
    ...over,
  }
  for (const k of ENV_KEYS) {
    if (e[k] === undefined) delete process.env[k]
    else process.env[k] = e[k]
  }
}

function signJwt(claims: Record<string, unknown>, key?: KeyObject) {
  const h = { alg: 'RS256', typ: 'JWT', kid: KID }
  const input = `${b64u(JSON.stringify(h))}.${b64u(JSON.stringify(claims))}`
  return `${input}.${b64u(createSign('RSA-SHA256').update(input).sign(key ?? priv))}`
}
const claimsFor = (over: Record<string, unknown> = {}) => ({
  iss: BASE,
  aud: CLIENT_ID,
  sub: 'user-42',
  email: 'dev@coditas.com',
  name: 'Dev Eloper',
  picture: 'https://img.example.test/p.png',
  exp: nowSec() + 3600,
  ...over,
})

interface FetchOpts {
  idToken?: string
  tokenStatus?: number
  tokenReject?: boolean
}
const ACCESS = 'access-tok-' + randomBytes(6).toString('hex')
const REFRESH = 'refresh-tok-' + randomBytes(6).toString('hex')
let tokenBodies: Array<Record<string, unknown>> = []

function mockFetch(o: FetchOpts = {}) {
  tokenBodies = []
  const f = vi.fn(async (url: unknown, init?: { body?: unknown }) => {
    const u = String(url)
    if (u === `${BASE}/auth/token`) {
      if (o.tokenReject) throw new Error('down')
      try {
        tokenBodies.push(JSON.parse(String(init?.body)))
      } catch {
        tokenBodies.push({})
      }
      if (o.tokenStatus && o.tokenStatus >= 300) {
        return new Response(JSON.stringify({ error: 'bad', error_description: 'SECRET-DETAIL' }), { status: o.tokenStatus })
      }
      return new Response(
        JSON.stringify({
          access_token: ACCESS,
          id_token: o.idToken ?? signJwt(claimsFor()),
          refresh_token: REFRESH,
          token_type: 'Bearer',
          expires_in: 604800,
        }),
        { status: 200 },
      )
    }
    if (u === `${BASE}/.well-known/jwks.json`) {
      return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 })
    }
    if (u === `${BASE}/auth/userinfo`) {
      return new Response(
        JSON.stringify({ sub: 'user-42', email: 'dev@coditas.com', name: 'Dev Eloper', picture: 'https://img.example.test/p.png' }),
        { status: 200 },
      )
    }
    return new Response('nope', { status: 404 })
  })
  vi.stubGlobal('fetch', f)
  return f
}

function txCookie(state = 'state-1', verifier = 'verifier-' + 'v'.repeat(40), secret = SESSION_SECRET) {
  return seal({ state, verifier, codeVerifier: verifier, code_verifier: verifier }, secret)
}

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
    getHeader(k: string) {
      return headers[k.toLowerCase()]
    },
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
    redirect(a: number | string, b?: string) {
      if (typeof a === 'number') {
        res.statusCode = a
        headers.location = b as string
      } else {
        res.statusCode = 302
        headers.location = a
      }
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
  return res
}

function mockReq(query: Record<string, string>, cookie?: string, method = 'GET') {
  const qs = new URLSearchParams(query).toString()
  return {
    method,
    url: `/api/auth/callback${qs ? '?' + qs : ''}`,
    query,
    headers: { host: 'app.example.test', ...(cookie ? { cookie } : {}) },
  }
}

async function run(query: Record<string, string>, cookie?: string, method = 'GET') {
  const res = mockRes()
  await handler(mockReq(query, cookie, method) as never, res as never)
  const raw = res.headers['set-cookie']
  const cookies: string[] = raw === undefined ? [] : ([] as string[]).concat(raw)
  const byName = (n: string) => cookies.filter((c: string) => c.startsWith(n + '='))
  return {
    status: res.statusCode as number,
    location: String(res.headers.location ?? ''),
    cookies,
    session: byName(SESSION_COOKIE),
    tx: byName(TX_COOKIE),
    all: JSON.stringify({ h: res.headers, b: res.body }),
  }
}
const cookieValue = (c: string) => c.split(';')[0].slice(c.indexOf('=') + 1)

function expectFailure(r: Awaited<ReturnType<typeof run>>) {
  expect(r.status).toBe(302)
  expect(r.location).toBe('/?login=failed')
  expect(r.session).toHaveLength(0)
  expect(r.tx.length).toBeGreaterThanOrEqual(1)
  expect(r.tx.every((c) => /Max-Age=0/i.test(c))).toBe(true)
}

beforeAll(() => {
  const kp = generateKeyPairSync('rsa', { modulusLength: 2048 })
  jwk = { ...kp.publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' }
  priv = kp.privateKey
  otherPriv = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k]
})
beforeEach(() => {
  setEnv()
  mockFetch()
})
afterEach(() => {
  vi.unstubAllGlobals()
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k]
    else process.env[k] = savedEnv[k]
  }
})

describe('callback happy path', () => {
  it('sets one session cookie, clears tx, redirects to /', async () => {
    const r = await run({ code: 'code-1', state: 'state-1' }, `${TX_COOKIE}=${txCookie()}`)
    expect(r.status).toBe(302)
    expect(r.location).toBe('/')
    expect(r.session).toHaveLength(1)
    const c = r.session[0]
    expect(c).toMatch(/Max-Age=604800/)
    expect(c).toMatch(/HttpOnly/i)
    expect(c).toMatch(/SameSite=Lax/i)
    expect(c).toMatch(/Secure/i)
    const data = unseal<Record<string, unknown>>(cookieValue(c), SESSION_SECRET)
    expect(data).toMatchObject({
      sub: 'user-42',
      email: 'dev@coditas.com',
      name: 'Dev Eloper',
      picture: 'https://img.example.test/p.png',
      accessToken: ACCESS,
      refreshToken: REFRESH,
    })
    expect(r.tx.length).toBeGreaterThanOrEqual(1)
    expect(r.tx.every((t) => /Max-Age=0/i.test(t))).toBe(true)
  })

  it('omits Secure when redirectUri is localhost', async () => {
    setEnv({ POTATO_REDIRECT_URI: 'http://localhost:5173/api/auth/callback' })
    const r = await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${txCookie()}`)
    expect(r.session).toHaveLength(1)
    expect(r.session[0]).not.toMatch(/Secure/i)
    expect(r.location).toBe('/')
  })
})

describe('code exchange', () => {
  it('uses the tx verifier, code and configured redirect_uri', async () => {
    const f = mockFetch()
    const verifier = 'my-verifier-' + 'q'.repeat(30)
    await run({ code: 'the-code', state: 'state-1' }, `${TX_COOKIE}=${txCookie('state-1', verifier)}`)
    expect(f).toHaveBeenCalled()
    expect(tokenBodies).toHaveLength(1)
    expect(tokenBodies[0]).toMatchObject({
      grant_type: 'authorization_code',
      code: 'the-code',
      redirect_uri: REDIRECT,
      code_verifier: verifier,
    })
  })
})

describe('callback failures', () => {
  const tx = () => `${TX_COOKIE}=${txCookie()}`
  it('missing code', async () => expectFailure(await run({ state: 'state-1' }, tx())))
  it('missing state', async () => expectFailure(await run({ code: 'c' }, tx())))
  it('state mismatch', async () => expectFailure(await run({ code: 'c', state: 'other' }, tx())))
  it('missing tx cookie', async () => expectFailure(await run({ code: 'c', state: 'state-1' })))
  it('tampered tx cookie', async () => {
    const v = txCookie()
    const bad = v.slice(0, -3) + (v.endsWith('AAA') ? 'BBB' : 'AAA')
    expectFailure(await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${bad}`))
  })
  it('tx sealed with another secret', async () => {
    expectFailure(await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${txCookie('state-1', 'v', 'x'.repeat(40))}`))
  })
  it('error param even with code', async () => {
    expectFailure(await run({ error: 'access_denied', code: 'c', state: 'state-1' }, tx()))
  })
  it('error param alone', async () => {
    expectFailure(await run({ error: 'access_denied', state: 'state-1' }, tx()))
  })
  it('exchange non-2xx', async () => {
    mockFetch({ tokenStatus: 400 })
    expectFailure(await run({ code: 'c', state: 'state-1' }, tx()))
  })
  it('bad signature', async () => {
    mockFetch({ idToken: signJwt(claimsFor(), otherPriv) })
    expectFailure(await run({ code: 'c', state: 'state-1' }, tx()))
  })
  it('wrong aud', async () => {
    mockFetch({ idToken: signJwt(claimsFor({ aud: 'someone-else' })) })
    expectFailure(await run({ code: 'c', state: 'state-1' }, tx()))
  })
  it('expired id_token', async () => {
    mockFetch({ idToken: signJwt(claimsFor({ exp: nowSec() - 60 })) })
    expectFailure(await run({ code: 'c', state: 'state-1' }, tx()))
  })
})

describe('no leaks', () => {
  it('does not echo error_description', async () => {
    const r = await run(
      { error: 'access_denied', error_description: 'LEAK-ME-<script>', state: 'state-1' },
      `${TX_COOKIE}=${txCookie()}`,
    )
    expectFailure(r)
    expect(r.all).not.toContain('LEAK-ME')
    expect(r.all).not.toContain('access_denied')
  })
  it('does not leak tokens or secrets on exchange failure', async () => {
    mockFetch({ tokenStatus: 500 })
    const r = await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${txCookie()}`)
    expectFailure(r)
    for (const s of [CLIENT_SECRET, SESSION_SECRET, ACCESS, REFRESH, 'SECRET-DETAIL']) expect(r.all).not.toContain(s)
  })
})

describe('method and config', () => {
  it.each(['POST', 'PUT', 'DELETE'])('%s returns 405', async (m) => {
    const r = await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${txCookie()}`, m)
    expect(r.status).toBe(405)
    expect(r.session).toHaveLength(0)
  })
  it('config error is a safe failure', async () => {
    setEnv({ SESSION_SECRET: undefined })
    const r = await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${txCookie()}`)
    expect([302, 500]).toContain(r.status)
    if (r.status === 302) expect(r.location).toBe('/?login=failed')
    expect(r.session).toHaveLength(0)
    for (const s of [CLIENT_SECRET, SESSION_SECRET]) expect(r.all).not.toContain(s)
  })
})

describe('replay', () => {
  it('fails once the tx cookie is cleared', async () => {
    const first = await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${txCookie()}`)
    expect(first.location).toBe('/')
    const cleared = first.tx[0]
    expectFailure(await run({ code: 'c', state: 'state-1' }, `${TX_COOKIE}=${cookieValue(cleared)}`))
    expectFailure(await run({ code: 'c', state: 'state-1' }))
  })
})
