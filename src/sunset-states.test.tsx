import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import App from './App'

let me: { status: number; body?: unknown }
let calls: { url: string; method: string }[]

const resp = (status: number, body: unknown = {}) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => body } as Response)

beforeEach(() => {
  me = { status: 401 }
  calls = []
  window.history.pushState({}, '', '/')
  vi.stubGlobal(
    'fetch',
    vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url)
      calls.push({ url: u, method: init?.method ?? 'GET' })
      if (u.includes('/auth/logout')) {
        me = { status: 401 }
        return resp(200, { ok: true })
      }
      return resp(me.status, me.body)
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  window.history.pushState({}, '', '/')
})

describe('auth states with Sunset components (plain render)', () => {
  it('login state', async () => {
    render(<App />)
    const link = await screen.findByText('Login with Coditas')
    expect(link.closest('a')).toHaveAttribute('href', '/auth/login')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('logged-in state and logout', async () => {
    me = { status: 200, body: { sub: '1', email: 'a@b.com', name: 'Ada' } }
    render(<App />)
    expect(await screen.findByText('Ada')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /logout/i }))
    expect(await screen.findByText('Login with Coditas')).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/auth/logout') && c.method === 'POST')).toBe(true)
  })

  it('login-failed state', async () => {
    window.history.pushState({}, '', '/?login=failed')
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Login failed. Please try again.')
  })
})

describe('protected files', () => {
  it('auth tests and api handlers still exist', () => {
    for (const f of ['src/auth/seal.test.ts', 'src/auth/me.test.ts', 'api/auth/login.ts', 'api/auth/me.ts']) {
      expect(existsSync(resolve(process.cwd(), f))).toBe(true)
    }
  })
})
