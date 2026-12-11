import { describe, it, expect, vi, afterEach } from 'vitest'
import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, extname } from 'node:path'
import { ESLint } from 'eslint'
import App from './App'

const root = process.cwd()
const src = join(root, 'src')
const read = (p: string) => readFileSync(p, 'utf8')
// Built from parts so this file never carries the colour name itself.
const HOT = ['hot', 'pink'].join('')
const HOT_RE = new RegExp(`${HOT}|#ff69b4|rgb\\(\\s*255\\s*,\\s*105\\s*,\\s*180\\s*\\)`, 'i')

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const testFiles = () => walk(src).filter((f) => /\.test\.tsx?$/.test(f))
const appSources = () => walk(src).filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('criterion 1: final-verification.test.ts has no unused imports', () => {
  const self = join(src, 'final-verification.test.ts')

  it('imports only join, resolve and extname from node:path (no dirname)', () => {
    const text = read(self)
    const m = text.match(/import\s*\{([^}]*)\}\s*from\s*['"]node:path['"]/)
    expect(m).not.toBeNull()
    const names = m![1].split(',').map((s) => s.trim()).filter(Boolean).sort()
    expect(names).toEqual(['extname', 'join', 'resolve'])
    expect(text).not.toMatch(/\bdirname\b.*from\s*['"](node:)?path['"]/)
  })

  it('lints with zero messages (no unused vars, no errors)', async () => {
    const [r] = await new ESLint({ cwd: root }).lintFiles([self])
    expect(r.messages.map((m) => `${m.line}:${m.ruleId}`)).toEqual([])
  }, 120000)
})

describe('criterion 2: lint clean, including tests', () => {
  it('every *.test.ts(x) under src lints with zero errors and no unused vars', async () => {
    const files = testFiles()
    expect(files.length).toBeGreaterThan(0)
    const results = await new ESLint({ cwd: root }).lintFiles(files)
    const bad = results.flatMap((r) =>
      r.messages
        .filter((m) => m.severity === 2 || /no-unused-vars/.test(m.ruleId ?? ''))
        .map((m) => `${r.filePath}:${m.line} ${m.ruleId}`),
    )
    expect(bad).toEqual([])
  }, 120000)

  it('App.tsx and main.tsx have zero errors and no sunset/* violations', async () => {
    const results = await new ESLint({ cwd: root }).lintFiles([join(src, 'App.tsx'), join(src, 'main.tsx')])
    expect(results.reduce((n, r) => n + r.errorCount, 0)).toBe(0)
    const sunset = results.flatMap((r) => r.messages.filter((m) => (m.ruleId ?? '').startsWith('sunset/')))
    expect(sunset).toEqual([])
  }, 120000)
})

describe('criterion 3: verification checks', () => {
  it('every relative import in main.tsx resolves to a file', () => {
    const text = read(join(src, 'main.tsx'))
    const specs = [...text.matchAll(/(?:from\s+|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1])
    expect(specs.length).toBeGreaterThan(0)
    for (const s of specs) {
      const base = resolve(src, s)
      const candidates = extname(base) ? [base] : ['.tsx', '.ts', '.jsx', '.js'].map((e) => base + e)
      expect(candidates.some((c) => existsSync(c)), s).toBe(true)
    }
  })

  it('.gitignore covers .env', () => {
    const lines = read(join(root, '.gitignore')).split(/\r?\n/).map((l) => l.trim())
    expect(lines.some((l) => l === '.env' || l === '/.env' || l === '.env*')).toBe(true)
  })

  it('committed .npmrc names only the @coditas-ai registry and carries no token', () => {
    const text = read(join(root, '.npmrc')).trim()
    expect(text).toBe('@coditas-ai:registry=https://npm.therixai.com/')
    expect(text).not.toMatch(/_authToken|_auth\b|_password/i)
  })

  it('no npm auth token in app, api or script sources', () => {
    const files = [...walk(src), ...walk(join(root, 'api')), ...walk(join(root, 'scripts'))].filter(
      (f) => !/\.test\.tsx?$/.test(f),
    )
    for (const f of files) {
      expect(read(f), f).not.toMatch(/_authToken\s*=\s*(?!\$)[A-Za-z0-9+/=_-]{8,}|npm_[A-Za-z0-9]{30,}/)
    }
  })

  it('no hot pink colour in index.html or app sources', () => {
    for (const f of [join(root, 'index.html'), ...appSources()]) {
      expect(read(f), f).not.toMatch(HOT_RE)
    }
  })

  it('no test file positively asserts hot pink styling', () => {
    for (const f of testFiles()) {
      const lines = read(f).split(/\r?\n/)
      const offending = lines.filter((l) => HOT_RE.test(l) && /expect|toHaveStyle/.test(l) && !/\.not\./.test(l))
      expect(offending, f).toEqual([])
    }
  })

  it("keeps the Backlog copy 'Change color to hot pink'", async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    render(createElement(App))
    expect(screen.getByText('Backlog')).toBeInTheDocument()
    expect(await screen.findByText('Change color to hot pink')).toBeInTheDocument()
  })
})

describe('criterion 4: build script', () => {
  it('build runs tsc then vite build', () => {
    const pkg = JSON.parse(read(join(root, 'package.json'))) as { scripts: Record<string, string> }
    expect(pkg.scripts.build).toMatch(/tsc[\s\S]*vite build/)
    expect(pkg.scripts.test).toMatch(/vitest run/)
    expect(pkg.scripts.lint).toMatch(/eslint/)
  })
})
