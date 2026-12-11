// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, extname } from 'node:path'
import { ESLint } from 'eslint'

const root = process.cwd()
const src = join(root, 'src')
const read = (p: string) => readFileSync(p, 'utf8')
const SELF = join(src, 'final-verification.test.ts')

async function lint(files: string[]) {
  const eslint = new ESLint({ cwd: root })
  return eslint.lintFiles(files)
}

describe('criterion 1: this verification file is lint clean', () => {
  it('imports only join, resolve and extname from node:path (no dirname)', () => {
    const text = read(SELF)
    const m = text.match(/import\s*\{([^}]*)\}\s*from\s*['"]node:path['"]/)
    expect(m).not.toBeNull()
    const names = (m?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    expect(names.sort()).toEqual(['extname', 'join', 'resolve'])
    expect(names).not.toContain('dirname')
  })

  it('has no ESLint errors or warnings (no unused imports or variables)', async () => {
    const [r] = await lint([SELF])
    expect(r.messages.map((m) => `${m.line}: ${m.ruleId} ${m.message}`)).toEqual([])
  }, 60000)
})

describe('criterion 2: lint clean for App.tsx and main.tsx', () => {
  it('App.tsx and main.tsx have zero errors and no sunset/* violations', async () => {
    const results = await lint([join(src, 'App.tsx'), join(src, 'main.tsx')])
    for (const r of results) {
      expect(r.errorCount, r.filePath).toBe(0)
      expect(r.messages.filter((m) => (m.ruleId ?? '').startsWith('sunset/'))).toEqual([])
    }
  }, 60000)
})

describe('criterion 3: main.tsx relative imports resolve', () => {
  it('every relative import in main.tsx points to an existing file', () => {
    const text = read(join(src, 'main.tsx'))
    const specs = [...text.matchAll(/import\s+(?:[^'"]*from\s+)?['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => m[1])
    expect(specs.length).toBeGreaterThan(0)
    for (const s of specs) {
      const base = resolve(src, s)
      const candidates = extname(base)
        ? [base]
        : ['.tsx', '.ts', '.jsx', '.js'].map((e) => base + e)
      expect(candidates.some((c) => existsSync(c) && statSync(c).isFile()), s).toBe(true)
    }
  })
})

describe('criterion 4: no .env or tokens in the repo or .npmrc', () => {
  it('has no .env file in the repo root', () => {
    expect(existsSync(join(root, '.env'))).toBe(false)
  })

  it('.npmrc (if present) holds no auth token or password', () => {
    const p = join(root, '.npmrc')
    if (!existsSync(p)) return
    expect(read(p)).not.toMatch(/_authToken|_auth\s*=|_password|password\s*=/i)
  })
})

describe('criterion 5: no hot pink styling, Backlog copy kept', () => {
  it('app sources and styles use no hot pink colour values', () => {
    const files = readdirSync(src)
      .filter((f) => /\.(tsx?|css)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .map((f) => join(src, f))
    for (const f of files) {
      const text = read(f).replace(/Change color to hot pink/g, '')
      expect(text, f).not.toMatch(/hot-?pink|#ff69b4|rgb\(\s*255\s*,\s*105\s*,\s*180\s*\)/i)
    }
  })

  it("App.tsx keeps the Backlog copy 'Change color to hot pink'", () => {
    expect(read(join(src, 'App.tsx'))).toContain('Change color to hot pink')
  })
})
