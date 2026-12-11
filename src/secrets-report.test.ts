import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

const root = process.cwd()
const src = join(root, 'src')
const read = (p: string) => readFileSync(p, 'utf8')

// Directories that are never part of the shipped repo (gitignored build output, deps, VCS).
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage', '.vite'])
const TEXT_EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.md', '.html', '.css', '.sh', '.yml', '.yaml', '.example', ''])

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

// Local, gitignored secret files are allowed on the machine; never scan them.
const isLocalSecretFile = (p: string) => /[\\/]\.env(\.[^\\/]*)?$/.test(p) && !p.endsWith('.env.example')

const repoTextFiles = () =>
  walk(root).filter((p) => !isLocalSecretFile(p) && !/\.tsbuildinfo$/.test(p) && TEXT_EXT.has(extname(p)))

// A literal auth token or password value (a shell/env variable reference like $TOKEN is not a value).
const SECRET_VALUE_RES = [
  /_authToken\s*=\s*(?!\$)[^\s"'`]+/,
  /^\s*[A-Z0-9_]*password\s*=\s*(?!\$)\S+/im,
  /["']password["']\s*:\s*["'][^"']+["']/i,
]

describe('criterion 1: no secrets shipped', () => {
  it('the committed .npmrc contains exactly the scoped registry line and no auth', () => {
    const p = join(root, '.npmrc')
    expect(existsSync(p)).toBe(true)
    const lines = read(p).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    expect(lines).toEqual(['@coditas-ai:registry=https://npm.therixai.com/'])
    expect(read(p)).not.toMatch(/_authToken|_auth\b|password|always-auth/i)
  })

  it('.gitignore covers .env so a local .env is never shipped', () => {
    const lines = read(join(root, '.gitignore')).split(/\r?\n/).map((l) => l.trim())
    expect(lines.some((l) => l === '.env' || l === '/.env' || l === '.env*' || l === '*.env')).toBe(true)
    expect(lines).not.toContain('!.env')
  })

  it('no repo file carries _authToken or password values', () => {
    const files = repoTextFiles()
    expect(files.length).toBeGreaterThan(5)
    const hits = files.flatMap((f) => {
      const t = read(f)
      return SECRET_VALUE_RES.filter((re) => re.test(t)).map((re) => `${f}: ${re}`)
    })
    expect(hits).toEqual([])
  })

  it('no ~/.npmrc content (registry auth lines) is copied into the repo', () => {
    const hits = repoTextFiles()
      .filter((f) => !f.endsWith('npm-login.sh'))
      .filter((f) => /\/\/npm\.therixai\.com\/:_/.test(read(f)))
    expect(hits).toEqual([])
  })
})

describe('criterion 2: src/index.css deleted and styling tests updated', () => {
  it('src/index.css no longer exists', () => {
    expect(existsSync(join(src, 'index.css'))).toBe(false)
  })

  it('no source file imports index.css', () => {
    const sources = walk(src).filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))
    for (const f of sources) expect(read(f), f).not.toMatch(/['"]\.\/index\.css['"]/)
    expect(read(join(root, 'index.html'))).not.toMatch(/index\.css/)
  })

  const OLD = ['background.test.tsx', 'backlog-style.test.tsx', 'backlog-styles.test.ts', 'backlog.test.tsx', 'home.test.tsx']

  it('the old styling tests still exist and no longer read src/index.css', () => {
    for (const f of OLD) {
      const p = join(src, f)
      expect(existsSync(p), f).toBe(true)
      expect(read(p), f).not.toMatch(/index\.css/)
      expect(read(p), f).not.toMatch(/background(-c|C)olor/)
    }
  })

  it('the old tests keep their behaviour and copy assertions', () => {
    for (const f of ['background.test.tsx', 'backlog-style.test.tsx', 'backlog.test.tsx', 'home.test.tsx']) {
      const t = read(join(src, f))
      expect(t, f).toMatch(/render\(\s*<App\s*\/>\s*\)/)
      expect(t, f).toMatch(/TETRIS|Backlog/)
    }
    for (const f of ['background.test.tsx', 'backlog-style.test.tsx', 'backlog.test.tsx']) {
      expect(read(join(src, f)), f).toMatch(/Change color to hot pink/)
    }
  })

  const reportFiles = () => [
    ...readdirSync(root).filter((f) => f.toLowerCase().endsWith('.md')).map((f) => join(root, f)),
    ...walk(join(root, 'docs')).filter((f) => f.toLowerCase().endsWith('.md')),
  ]
  const findReport = () => {
    const files = reportFiles()
    return files.map((f) => ({ f, t: read(f) })).find(({ t }) => /hot[\s-]?pink/i.test(t) && /sealed/i.test(t))
  }

  it('a markdown task result states the hot pink background was dropped because Sunset components are sealed', () => {
    const r = findReport()
    expect(r, 'no .md at the repo root or in docs/ explains the dropped hot pink background').toBeDefined()
    const t = r!.t.toLowerCase()
    expect(t).toMatch(/hot[\s-]?pink background/)
    expect(t).toMatch(/dropped|removed/)
    expect(t).toMatch(/sunset/)
    expect(t).toMatch(/sealed/)
    expect(t).toMatch(/raw colou?rs?/)
    expect(t).toMatch(/(own )?css overrides?/)
  })

  it('the task result says src/index.css was deleted per the human decision', () => {
    const t = (findReport()?.t ?? '').toLowerCase()
    expect(t).toMatch(/src\/index\.css/)
    expect(t).toMatch(/deleted|removed/)
    expect(t).toMatch(/human decision/)
  })

  it('the task result names each old styling test and says behaviour and copy assertions were kept', () => {
    const t = (findReport()?.t ?? '').toLowerCase()
    for (const name of ['background', 'backlog-style', 'backlog-styles', 'backlog', 'home']) {
      expect(t, name).toMatch(new RegExp(`\\b${name.replace('-', '\\-')}(\\.test\\.tsx?)?\\b`))
    }
    expect(t).toMatch(/updated/)
    expect(t).toMatch(/behaviou?r/)
    expect(t).toMatch(/copy/)
    expect(t).toMatch(/kept|keep|preserved|retained/)
  })
})

describe('criterion 3: build stays green after the deletion', () => {
  it('every relative import in non-test src files resolves to an existing file', () => {
    const sources = walk(src).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    const missing: string[] = []
    for (const f of sources) {
      for (const m of read(f).matchAll(/import\s+(?:[^'"]*from\s+)?['"](\.{1,2}\/[^'"]+)['"]/g)) {
        const base = join(f, '..', m[1])
        const candidates = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]
        if (/\.js$/.test(base)) candidates.push(base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx'))
        if (!candidates.some((c) => existsSync(c) && statSync(c).isFile())) missing.push(`${f} -> ${m[1]}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('package.json keeps the test, lint and build scripts', () => {
    const pkg = JSON.parse(read(join(root, 'package.json')))
    expect(pkg.scripts.test).toMatch(/vitest/)
    expect(pkg.scripts.lint).toMatch(/eslint/)
    expect(pkg.scripts.build).toMatch(/tsc/)
    expect(pkg.scripts.build).toMatch(/vite build/)
  })
})
