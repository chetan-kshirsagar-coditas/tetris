import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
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

const fetchMock = () => fetch as unknown as ReturnType<typeof vi.fn>

describe('login UI', () => {
  it('logged out: login link to /auth/login, no logout', async () => {
    render(<App />)
    const link = await screen.findByText('Login with Coditas')
    expect(link.closest('a')).toHaveAttribute('href', '/auth/login')
    expect(screen.queryByRole('button', { name: /logout/i })).toBeNull()
  })

  it('logged in: shows name and logout, no login link', async () => {
    me = { status: 200, body: { sub: '1', email: 'a@b.com', name: 'Ada Lovelace', picture: '' } }
    render(<App />)
    expect(await screen.findByText(/Ada Lovelace/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument()
    expect(screen.queryByText('Login with Coditas')).toBeNull()
  })

  it('falls back to email when name missing', async () => {
    me = { status: 200, body: { sub: '1', email: 'a@b.com' } }
    render(<App />)
    expect(await screen.findByText(/a@b\.com/)).toBeInTheDocument()
  })

  it('logout posts and returns to logged-out view', async () => {
    me = { status: 200, body: { sub: '1', email: 'a@b.com', name: 'Ada' } }
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /logout/i }))
    expect(await screen.findByText('Login with Coditas')).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/auth/logout') && c.method === 'POST')).toBe(true)
    expect(screen.queryByRole('button', { name: /logout/i })).toBeNull()
  })

  it('failed logout does not crash', async () => {
    me = { status: 200, body: { sub: '1', email: 'a@b.com', name: 'Ada' } }
    fetchMock().mockImplementation((url: RequestInfo | URL) =>
      String(url).includes('/auth/logout') ? Promise.reject(new Error('net')) : json(me),
    )
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /logout/i }))
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByRole('heading', { name: 'TETRIS' })).toBeInTheDocument()
  })

  it('shows login failed message with ?login=failed, button still there', async () => {
    window.history.pushState({}, '', '/?login=failed')
    render(<App />)
    expect(await screen.findByText(/Login failed/i)).toBeInTheDocument()
    expect(screen.getByText('Login with Coditas').closest('a')).toHaveAttribute('href', '/auth/login')
  })

  it('no failed message without param', async () => {
    render(<App />)
    await screen.findByText('Login with Coditas')
    expect(screen.queryByText(/Login failed/i)).toBeNull()
  })

  it('does not flash states while pending', async () => {
    window.history.pushState({}, '', '/?login=failed')
    fetchMock().mockImplementation(() => new Promise(() => {}))
    render(<App />)
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByText(/Login failed/i)).toBeNull()
    expect(screen.queryByRole('button', { name: /logout/i })).toBeNull()
  })

  it('treats fetch rejection as logged out', async () => {
    fetchMock().mockImplementation(() => Promise.reject(new Error('x')))
    render(<App />)
    expect(await screen.findByText('Login with Coditas')).toBeInTheDocument()
  })

  it('still renders heading and backlog', async () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Backlog' })).toBeInTheDocument()
    expect(screen.getByText('Change color to hot pink')).toBeInTheDocument()
    await screen.findByText('Login with Coditas')
  })
})
