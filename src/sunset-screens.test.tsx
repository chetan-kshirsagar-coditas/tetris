import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import App from './App'

type Resp = { status: number; body?: unknown }
const json = (r: Resp) =>
  Promise.resolve({ ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body ?? {} } as Response)

let me: Resp
let calls: { url: string; method: string }[]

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
        return json({ status: 200, body: { ok: true } })
      }
      return json(me)
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  window.history.pushState({}, '', '/')
})

const src = (p: string) => readFileSync(resolve(__dirname, p), 'utf8')

describe('App source uses only Sunset', () => {
  const app = src('App.tsx')
  it('imports from @coditas-ai/sunset-ui', () => {
    expect(app).toMatch(/from\s+['"]@coditas-ai\/sunset-ui['"]/)
  })
  it('has no inline style or className', () => {
    expect(app).not.toMatch(/\bstyle\s*=/)
    expect(app).not.toMatch(/\bclassName\s*=/)
  })
  it('has no raw colours', () => {
    expect(app).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(app).not.toMatch(/\brgba?\(/i)
    expect(app).not.toMatch(/hotpink|orange/i)
  })
})

describe('index.css cleanup', () => {
  const css = () => (existsSync(resolve(__dirname, 'index.css')) ? src('index.css') : '')
  it('declares no hot pink and no orange', () => {
    expect(css()).not.toMatch(/hotpink|hot pink|#ff69b4/i)
    expect(css()).not.toMatch(/orange/i)
  })
  it('no longer carries hand-written layout styling', () => {
    expect(css()).not.toMatch(/\.backlog|\.auth|letter-spacing|min-height:\s*100vh/)
  })
  it('main.tsx does not import an empty/unneeded css', () => {
    if (css().trim() === '') expect(src('main.tsx')).not.toMatch(/index\.css/)
  })
})

describe('home screen', () => {
  it('exactly one h1 with TETRIS, text appears once, Backlog heading', async () => {
    render(<App />)
    await screen.findByText('Login with Coditas')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('TETRIS')
    expect(screen.getAllByText(/TETRIS/)).toHaveLength(1)
    expect(screen.getByRole('heading', { name: /backlog/i })).toBeInTheDocument()
  })
})

describe('auth area', () => {
  it('logged out: login link to /auth/login, no alert', async () => {
    render(<App />)
    const link = await screen.findByText('Login with Coditas')
    expect(link.closest('a')).toHaveAttribute('href', '/auth/login')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: /logout/i })).toBeNull()
  })

  it('?login=failed shows message in role=alert', async () => {
    window.history.pushState({}, '', '/?login=failed')
    render(<App />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Login failed. Please try again.')
  })

  it('logged in: name, logout, no login link', async () => {
    me = { status: 200, body: { sub: '1', email: 'a@b.com', name: 'Ada Lovelace' } }
    render(<App />)
    expect(await screen.findByText(/Ada Lovelace/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument()
    expect(screen.queryByText('Login with Coditas')).toBeNull()
  })

  it('falls back to email when name missing', async () => {
    me = { status: 200, body: { sub: '1', email: 'only@mail.com' } }
    render(<App />)
    expect(await screen.findByText(/only@mail\.com/)).toBeInTheDocument()
  })

  it('logout POSTs then re-checks /auth/me and returns to logged out', async () => {
    me = { status: 200, body: { sub: '1', email: 'a@b.com', name: 'Ada' } }
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /logout/i }))
    expect(await screen.findByText('Login with Coditas')).toBeInTheDocument()
    const i = calls.findIndex((c) => c.url.includes('/auth/logout') && c.method === 'POST')
    expect(i).toBeGreaterThan(-1)
    expect(calls.slice(i + 1).some((c) => c.url.includes('/auth/me'))).toBe(true)
  })

  it('fetch rejection yields logged-out', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('net'))))
    render(<App />)
    expect(await screen.findByText('Login with Coditas')).toBeInTheDocument()
  })
})

describe('backlog', () => {
  it('lists default item', async () => {
    render(<App />)
    expect(await screen.findByText('Change color to hot pink')).toBeInTheDocument()
  })
  it('renders backlog prop items', async () => {
    render(<App backlog={['Alpha item', 'Beta item']} />)
    expect(await screen.findByText('Alpha item')).toBeInTheDocument()
    expect(screen.getByText('Beta item')).toBeInTheDocument()
  })
  it('empty list does not crash', async () => {
    render(<App backlog={[]} />)
    await waitFor(() => expect(screen.getByRole('heading', { name: /backlog/i })).toBeInTheDocument())
  })
})
