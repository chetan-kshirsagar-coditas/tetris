import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createSign, generateKeyPairSync, randomBytes, type KeyObject } from 'node:crypto'
import {
  PotatoError,
  buildAuthorizeUrl,
  exchangeCode,
  revokeSession,
  verifyIdToken,
} from '../../api/_lib/potato'

const SECRET = 'sekret-' + randomBytes(8).toString('hex')
const cfg = {
  baseUrl: 'https://potato.example.test',
  clientId: 'client-abc',
  clientSecret: SECRET,
  redirectUri: 'https://app.example.test/api/auth/callback?x=1&y=2',
  sessionSecret: 'z'.repeat(40),
}
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url')
const nowSec = () => Math.floor(Date.now() / 1000)

let priv: KeyObject
let jwk: Record<string, unknown>
let otherPriv: KeyObject
const KID = 'kid-1'

function sign(claims: Record<string, unknown>, opts: { key?: KeyObject; kid?: string; alg?: string } = {}) {
  const header = { alg: opts.alg ?? 'RS256', typ: 'JWT', kid: opts.kid ?? KID }
  const input = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(claims))}`
  const s = createSign('RSA-SHA256').update(input).sign(opts.key ?? priv)
  return `${input}.${b64u(s)}`
}
const goodClaims = (over: Record<string, unknown> = {}) => ({
  iss: cfg.baseUrl,
  aud: cfg.clientId,
  sub: 'user-1',
  email: 'a@coditas.com',
  exp: nowSec() + 3600,
  ...over,
})
function mockJwks(res?: { status?: number; reject?: boolean }) {
  const f = vi.fn(async (url: string) => {
    if (res?.reject) throw new Error('network down')
    expect(String(url)).toBe(`${cfg.baseUrl}/.well-known/jwks.json`)
    return new Response(JSON.stringify({ keys: [jwk] }), { status: res?.status ?? 200 })
  })
  vi.stubGlobal('fetch', f)
  return f
}

beforeAll(() => {
  const kp = generateKeyPairSync('rsa', { modulusLength: 2048 })
  jwk = { ...kp.publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' }
  priv = kp.privateKey
  otherPriv = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey
})
afterEach(() => vi.unstubAllGlobals())

describe('PotatoError', () => {
  it('is an Error', () => {
    const e = new PotatoError('x')
    expect(e).toBeInstanceOf(Error)
    expect(e).toBeInstanceOf(PotatoError)
  })
})

describe('buildAuthorizeUrl', () => {
  it('builds the authorize url', () => {
    const url = buildAuthorizeUrl(cfg, 'st ate&1', 'chal+/=lenge')
    expect(url.startsWith(`${cfg.baseUrl}/auth?`)).toBe(true)
    const q = new URL(url).searchParams
    expect([...q.keys()].sort()).toEqual(
      ['client_id', 'code_challenge', 'code_challenge_method', 'redirect_uri', 'response_type', 'scope', 'state'].sort(),
    )
    expect(q.get('response_type')).toBe('code')
    expect(q.get('client_id')).toBe(cfg.clientId)
    expect(q.get('redirect_uri')).toBe(cfg.redirectUri)
    expect(q.get('scope')).toBe('openid profile email')
    expect(q.get('code_challenge')).toBe('chal+/=lenge')
    expect(q.get('code_challenge_method')).toBe('S256')
    expect(q.get('state')).toBe('st ate&1')
    expect(url).not.toContain(SECRET)
    expect(url).toContain(encodeURIComponent(cfg.redirectUri))
  })
})

describe('exchangeCode', () => {
  const tokens = { access_token: 'at', id_token: 'it', refresh_token: 'rt', token_type: 'Bearer', expires_in: 604800 }
  it('posts JSON and returns tokens', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(tokens), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const r = await exchangeCode(cfg, 'the-code', 'the-verifier')
    expect(r).toMatchObject(tokens)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(String(url)).toBe(`${cfg.baseUrl}/auth/token`)
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('content-type')).toBe('application/json')
    expect(JSON.parse(init.body as string)).toEqual({
      grant_type: 'authorization_code',
      code: 'the-code',
      redirect_uri: cfg.redirectUri,
      client_id: cfg.clientId,
      client_secret: SECRET,
      code_verifier: 'the-verifier',
    })
  })
  const bad: Array<[string, () => Response]> = [
    ['500', () => new Response('{}', { status: 500 })],
    ['401 with json', () => new Response(JSON.stringify(tokens), { status: 401 })],
    ['no access_token', () => new Response(JSON.stringify({ ...tokens, access_token: undefined }), { status: 200 })],
    ['no id_token', () => new Response(JSON.stringify({ ...tokens, id_token: undefined }), { status: 200 })],
    ['no refresh_token', () => new Response(JSON.stringify({ ...tokens, refresh_token: undefined }), { status: 200 })],
    ['non-json', () => new Response('<html>oops</html>', { status: 200 })],
  ]
  it.each(bad)('throws PotatoError on %s without leaking', async (_n, make) => {
    vi.stubGlobal('fetch', vi.fn(async () => make()))
    const err = await exchangeCode(cfg, 'code-XYZ-123', 'ver').catch((e) => e)
    expect(err).toBeInstanceOf(PotatoError)
    expect(err.message).not.toContain(SECRET)
    expect(err.message).not.toContain('code-XYZ-123')
  })
  it('throws PotatoError when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error(`boom ${SECRET} code-XYZ-123`) }))
    const err = await exchangeCode(cfg, 'code-XYZ-123', 'ver').catch((e) => e)
    expect(err).toBeInstanceOf(PotatoError)
    expect(err.message).not.toContain(SECRET)
    expect(err.message).not.toContain('code-XYZ-123')
  })
})

describe('verifyIdToken', () => {
  it('returns claims for a valid token', async () => {
    mockJwks()
    const c = await verifyIdToken(cfg, sign(goodClaims()), nowSec())
    expect(c).toMatchObject({ sub: 'user-1', email: 'a@coditas.com', iss: cfg.baseUrl })
  })
  it('accepts aud as array', async () => {
    mockJwks()
    const c = await verifyIdToken(cfg, sign(goodClaims({ aud: ['other', cfg.clientId] })), nowSec())
    expect(c.sub).toBe('user-1')
  })
  const none = () =>
    `${b64u(JSON.stringify({ alg: 'none', typ: 'JWT', kid: KID }))}.${b64u(JSON.stringify(goodClaims()))}.`
  const tok: Array<[string, () => string]> = [
    ['bad signature', () => { const t = sign(goodClaims()); return t.slice(0, -8) + (t.endsWith('AAAAAAAA') ? 'BBBBBBBB' : 'AAAAAAAA') }],
    ['other key same kid', () => sign(goodClaims(), { key: otherPriv })],
    ['unknown kid', () => sign(goodClaims(), { kid: 'nope' })],
    ['alg none', none],
    ['alg HS256', () => sign(goodClaims(), { alg: 'HS256' })],
    ['wrong iss', () => sign(goodClaims({ iss: 'https://evil.test' }))],
    ['wrong aud', () => sign(goodClaims({ aud: 'someone-else' }))],
    ['wrong aud array', () => sign(goodClaims({ aud: ['a', 'b'] }))],
    ['expired', () => sign(goodClaims({ exp: nowSec() - 10 }))],
    ['two parts', () => 'abc.def'],
    ['four parts', () => 'a.b.c.d'],
    ['bad json', () => `${b64u('{not json')}.${b64u('{}')}.${b64u('x')}`],
    ['missing sub', () => sign(goodClaims({ sub: undefined }))],
    ['missing email', () => sign(goodClaims({ email: undefined }))],
  ]
  it.each(tok)('rejects %s', async (_n, make) => {
    mockJwks()
    await expect(verifyIdToken(cfg, make(), nowSec())).rejects.toBeInstanceOf(PotatoError)
  })
  it('rejects on jwks non-2xx', async () => {
    mockJwks({ status: 500 })
    await expect(verifyIdToken(cfg, sign(goodClaims()), nowSec())).rejects.toBeInstanceOf(PotatoError)
  })
  it('rejects on jwks fetch failure', async () => {
    mockJwks({ reject: true })
    await expect(verifyIdToken(cfg, sign(goodClaims()), nowSec())).rejects.toBeInstanceOf(PotatoError)
  })
  it('uses the now param for expiry', async () => {
    mockJwks()
    const t = sign(goodClaims({ exp: nowSec() + 100 }))
    await expect(verifyIdToken(cfg, t, nowSec() + 1000)).rejects.toBeInstanceOf(PotatoError)
  })
})

describe('revokeSession', () => {
  it('posts logout with bearer and refresh token', async () => {
    const f = vi.fn(async () => new Response('{"success":true}', { status: 200 }))
    vi.stubGlobal('fetch', f)
    await expect(revokeSession(cfg, 'acc-tok', 'ref-tok')).resolves.not.toThrow()
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(String(url)).toBe(`${cfg.baseUrl}/auth/logout`)
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer acc-tok')
    expect(JSON.parse(init.body as string)).toEqual({ refresh_token: 'ref-tok' })
  })
  it('never throws on non-2xx', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', { status: 401 })))
    await expect(revokeSession(cfg, 'a', 'r')).resolves.toBeUndefined()
  })
  it('never throws on fetch rejection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down') }))
    await expect(revokeSession(cfg, 'a', 'r')).resolves.toBeUndefined()
  })
})
