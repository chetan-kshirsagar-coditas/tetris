import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfigError, logConfigError } from '../../api/_lib/config'
import login from '../../api/auth/login'

const KEYS = ['POTATO_BASE_URL', 'POTATO_CLIENT_ID', 'POTATO_CLIENT_SECRET', 'POTATO_REDIRECT_URI', 'SESSION_SECRET']
const saved: Record<string, string | undefined> = {}

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k]
})
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k]
    else process.env[k] = saved[k]
  }
  vi.restoreAllMocks()
})

function fakeRes() {
  const out = { status: 0, body: '' }
  const res = {
    writeHead: (s: number) => { out.status = s },
    setHeader: () => undefined,
    end: (b?: string) => { out.body = b ?? '' },
  }
  return { res: res as never, out }
}

describe('config error logging', () => {
  it('logs the names of missing variables, and the response stays generic', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    process.env.POTATO_BASE_URL = 'https://potato.example.test'
    process.env.POTATO_CLIENT_ID = 'cid'
    process.env.POTATO_CLIENT_SECRET = 'super-secret-value-xyz'
    process.env.POTATO_REDIRECT_URI = 'http://localhost:5173/auth/callback'
    delete process.env.SESSION_SECRET
    const { res, out } = fakeRes()
    await login({ method: 'GET', headers: {} } as never, res)
    expect(out.status).toBe(500)
    expect(out.body).toBe(JSON.stringify({ error: 'server_error' }))
    const logged = err.mock.calls.flat().join(' ')
    expect(logged).toContain('SESSION_SECRET')
    expect(logged).not.toContain('super-secret-value-xyz')
  })

  it('reports a too-short SESSION_SECRET without printing it', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    process.env.POTATO_BASE_URL = 'https://potato.example.test'
    process.env.POTATO_CLIENT_ID = 'cid'
    process.env.POTATO_CLIENT_SECRET = 'cs'
    process.env.POTATO_REDIRECT_URI = 'http://localhost:5173/auth/callback'
    process.env.SESSION_SECRET = 'short-one'
    const { res } = fakeRes()
    await login({ method: 'GET', headers: {} } as never, res)
    const logged = err.mock.calls.flat().join(' ')
    expect(logged).toContain('at least 32')
    expect(logged).not.toContain('short-one')
  })

  it('does not echo the message of unexpected errors', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    logConfigError(new Error('token=abc123'))
    expect(err.mock.calls.flat().join(' ')).not.toContain('abc123')
    logConfigError(new ConfigError('Missing environment variables: X'))
    expect(err.mock.calls.flat().join(' ')).toContain('Missing environment variables: X')
  })
})
