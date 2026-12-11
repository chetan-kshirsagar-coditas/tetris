import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { StrictMode, type ReactElement } from 'react'

const m = vi.hoisted(() => {
  const render = vi.fn()
  const createRoot = vi.fn((container: unknown) => ({ container, render, unmount: vi.fn() }))
  const SunsetProvider = (p: { children?: unknown }) => p.children as null
  const App = () => null
  return { render, createRoot, SunsetProvider, App }
})

vi.mock('react-dom/client', () => ({ createRoot: m.createRoot, default: { createRoot: m.createRoot } }))
vi.mock('./App', () => ({ default: m.App }))
vi.mock('@coditas-ai/sunset-ui', () => ({ SunsetProvider: m.SunsetProvider }))

const source = () => readFileSync(join(process.cwd(), 'src', 'main.tsx'), 'utf8')
const count = (s: string, needle: string) => s.split(needle).length - 1
const countSpec = (s: string, spec: string) => count(s, `'${spec}'`) + count(s, `"${spec}"`)

type El = ReactElement<{ children?: unknown; theme?: string }>

describe('main.tsx entry', () => {
  beforeEach(() => {
    vi.resetModules()
    m.render.mockClear()
    m.createRoot.mockClear()
    document.body.innerHTML = '<div id="root"></div>'
  })

  it('mounts on #root and renders once', async () => {
    await import('./main')
    expect(m.createRoot).toHaveBeenCalledTimes(1)
    expect(m.createRoot.mock.calls[0][0]).toBe(document.getElementById('root'))
    expect(m.render).toHaveBeenCalledTimes(1)
  })

  it('renders StrictMode > SunsetProvider theme="light" > App', async () => {
    await import('./main')
    const strict = m.render.mock.calls[0][0] as El
    expect(strict.type).toBe(StrictMode)
    const provider = strict.props.children as El
    expect(provider.type).toBe(m.SunsetProvider)
    expect(provider.props.theme).toBe('light')
    const app = provider.props.children as El
    expect(app.type).toBe(m.App)
  })
})

describe('main.tsx stylesheet imports', () => {
  it('imports Sunset styles.css exactly once', () => {
    expect(countSpec(source(), '@coditas-ai/sunset-ui/styles.css')).toBe(1)
  })

  it('imports Sunset base.css exactly once', () => {
    expect(countSpec(source(), '@coditas-ai/sunset-ui/base.css')).toBe(1)
  })

  it('does not import lime, outfit or violet theme stylesheets', () => {
    const s = source()
    for (const t of ['lime', 'outfit', 'violet']) {
      expect(s).not.toMatch(new RegExp(`sunset-ui/themes/${t}`))
    }
    const importLines = s.split(/\r?\n/).filter((l) => /^\s*import\b/.test(l))
    for (const line of importLines) expect(line.toLowerCase()).not.toMatch(/lime|outfit|violet/)
  })
})
