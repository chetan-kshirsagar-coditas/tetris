import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import viteConfig from '../../vite.config'

/* eslint-disable @typescript-eslint/no-explicit-any */
const handlerCalls: Array<{ name: string; url?: string; method?: string }> = []
let meImpl: ((req: any, res: any) => unknown) | null = null

vi.mock('../../api/auth/me', async (orig) => {
  const real = (await orig()) as { default: (a: unknown, b: unknown) => unknown }
  return {
    default: (req: any, res: any) => {
      handlerCalls.push({ name: 'me', url: req.url, method: req.method })
      return meImpl ? meImpl(req, res) : real.default(req, res)
    },
  }
})
function stub(name: string, status: number) {
  return () => ({
    default: (req: { url?: string; method?: string }, res: { statusCode: number; end: (s?: string) => void }) => {
      handlerCalls.push({ name, url: req.url, method: req.method })
      res.statusCode = status
      res.end()
    },
  })
}
vi.mock('../../api/auth/logout', stub('logout', 204))
vi.mock('../../api/auth/login', stub('login', 302))
vi.mock('../../api/auth/callback', stub('callback', 302))

const SECRET_VALUE = 'zz-secret-' + 'abcdef0123456789'.repeat(3)
const ENV_KEYS = ['POTATO_BASE_URL', 'POTATO_CLIENT_ID', 'POTATO_CLIENT_SECRET', 'POTATO_REDIRECT_URI', 'SESSION_SECRET']
const saved: Record<string, string | undefined> = {}
let dir = ''

function findPlugin(): any {
  const flat = (viteConfig as any).plugins.flat(Infinity).filter(Boolean)
  const p = flat.find((x: any) => x && typeof x.configureServer !== 'undefined')
  if (!p) throw new Error('no plugin with configureServer')
  return p
}

async function mount(): Promise<(req: any, res: any, next: any) => unknown> {
  const stack: Array<(req: any, res: any, next: any) => unknown> = []
  const server: any = {
    config: { root: dir, mode: 'development', envDir: dir, logger: { info() {}, warn() {}, error() {} } },
    middlewares: { use: (...a: any[]) => stack.push(a[a.length - 1]) },
    ssrLoadModule: async (id: string) => {
      const p = id.replace(/\\/g, '/')
      if (p.includes('api/auth/me')) return import('../../api/auth/me')
      if (p.includes('api/auth/login')) return import(/* @vite-ignore */ '../../api/auth/' + 'login')
      if (p.includes('api/auth/logout')) return import('../../api/auth/logout')
      if (p.includes('api/auth/callback')) return import('../../api/auth/callback')
      throw new Error('unexpected ssrLoadModule ' + id)
    },
  }
  const plugin = findPlugin()
  const hook = typeof plugin.configureServer === 'function' ? plugin.configureServer : plugin.configureServer.handler
  const post = await hook.call({}, server)
  if (typeof post === 'function') await post()
  expect(stack.length).toBeGreaterThan(0)
  return async (req, res, next) => {
    for (const mw of stack) {
      let called = false
      await mw(req, res, () => {
        called = true
      })
      if (!called) return
    }
    next()
  }
}

function fakeReq(method: string, url: string, headers: Record<string, string> = {}): any {
  return { method, url, headers, on() { return this }, socket: {} }
}
function fakeRes(): any {
  const h: Record<string, any> = {}
  let done!: () => void
  const finished = new Promise<void>((r) => { done = r })
  const res: any = {
    statusCode: 200, body: '', headersSent: false, finished,
    setHeader(k: string, v: any) { h[k.toLowerCase()] = v; return res },
    getHeader: (k: string) => h[k.toLowerCase()],
    appendHeader(k: string, v: any) { h[k.toLowerCase()] = v; return res },
    writeHead(code: number, hh?: Record<string, any>) {
      res.statusCode = code
      for (const [k, v] of Object.entries(hh ?? {})) h[k.toLowerCase()] = v
      return res
    },
    write(c: any) { res.body += String(c); return true },
    end(c?: any) { if (c) res.body += String(c); res.headersSent = true; done(); return res },
  }
  return res
}
async function run(mw: any, method: string, url: string, headers: Record<string, string> = {}) {
  const res = fakeRes()
  const next = vi.fn()
  await Promise.race([
    (async () => { await mw(fakeReq(method, url, headers), res, next) })(),
    new Promise((r) => setTimeout(r, 3000)),
  ])
  if (!next.mock.calls.length) await Promise.race([res.finished, new Promise((r) => setTimeout(r, 2000))])
  return { res, next }
}

beforeEach(() => {
  handlerCalls.length = 0
  meImpl = null
  for (const k of ENV_KEYS) { saved[k] = process.env[k]; delete process.env[k] }
  dir = mkdtempSync(join(tmpdir(), 'devplug-'))
  writeFileSync(join(dir, '.env'), [
    'POTATO_BASE_URL=https://potato.test.invalid',
    'POTATO_CLIENT_ID=cid-test',
    'POTATO_CLIENT_SECRET=' + SECRET_VALUE,
    'POTATO_REDIRECT_URI=http://localhost:5173/auth/callback',
    'SESSION_SECRET=' + 's'.repeat(40),
  ].join('\n'))
})
afterEach(() => {
  vi.restoreAllMocks()
  for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] }
  rmSync(dir, { recursive: true, force: true })
})

describe('vite dev auth plugin', () => {
  it('/auth/me returns 401 with no cookie', async () => {
    const mw = await mount()
    const { res, next } = await run(mw, 'GET', '/auth/me')
    expect(res.statusCode).toBe(401)
    expect(next).not.toHaveBeenCalled()
  })

  it('unrelated paths call next() and no handler', async () => {
    const mw = await mount()
    for (const u of ['/', '/src/main.tsx', '/auth', '/authx/me', '/api/other']) {
      const { next } = await run(mw, 'GET', u)
      expect(next, u).toHaveBeenCalledTimes(1)
    }
    expect(handlerCalls).toEqual([])
  })

  it('routes the four endpoints to their handlers', async () => {
    const mw = await mount()
    await run(mw, 'GET', '/auth/login')
    await run(mw, 'GET', '/auth/callback')
    await run(mw, 'GET', '/auth/me')
    await run(mw, 'POST', '/auth/logout')
    expect(handlerCalls.map((c) => c.name)).toEqual(['login', 'callback', 'me', 'logout'])
  })

  it('preserves query strings', async () => {
    const mw = await mount()
    await run(mw, 'GET', '/auth/callback?code=abc&state=xyz')
    expect(handlerCalls[0].url).toContain('?code=abc&state=xyz')
  })

  it('passes .env values to handlers via process.env without logging them', async () => {
    const out: string[] = []
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { out.push(a.join(' ')) })
    }
    vi.spyOn(process.stdout, 'write').mockImplementation((c: any) => { out.push(String(c)); return true })
    vi.spyOn(process.stderr, 'write').mockImplementation((c: any) => { out.push(String(c)); return true })
    let seen: string | undefined
    meImpl = (_req, res) => { seen = process.env.POTATO_CLIENT_SECRET; res.statusCode = 200; res.end('ok') }
    const mw = await mount()
    await run(mw, 'GET', '/auth/me')
    expect(seen).toBe(SECRET_VALUE)
    expect(out.join('\n')).not.toContain(SECRET_VALUE)
  })

  it('returns 500 when a handler throws, without throwing out of the middleware', async () => {
    meImpl = () => { throw new Error('boom ' + SECRET_VALUE) }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const mw = await mount()
    const { res } = await run(mw, 'GET', '/auth/me')
    expect(res.statusCode).toBe(500)
    expect(res.body).not.toContain(SECRET_VALUE)
  })

  it('vitest still only includes src tests', () => {
    expect((viteConfig as any).test.include).toEqual(['src/**/*.test.{ts,tsx}'])
  })
})
