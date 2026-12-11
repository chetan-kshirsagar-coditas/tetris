// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, dirname, extname } from 'node:path'
import { ESLint } from 'eslint'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const isTest = (f: string) => /\.test\.(ts|tsx)$/.test(f)

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

const appSources = () => walk(join(root, 'src')).filter((f) => /\.(ts|tsx)$/.test(f) && !isTest(f))

describe('criterion 2: lint has no Sunset rule violations', () => {
  it('src/App.tsx and src/main.tsx lint clean (no errors, no sunset/* messages)', async () => {
    const eslint = new ESLint({ cwd: root })
    const results = await eslint.lintFiles(['src/App.tsx', 'src/main.tsx'])
    const msgs = results.flatMap((r) => r.messages.map((m) => `${r.filePath}: ${m.ruleId} ${m.message}`))
    expect(msgs.filter((m) => /sunset\//.test(m))).toEqual([])
    expect(results.reduce((n, r) => n + r.errorCount, 0)).toBe(0)
  }, 60000)
})

describe('criterion 3: build inputs resolve', () => {
  it('every relative import in src/main.tsx points at an existing file', () => {
    const text = read('src/main.tsx')
    const specs = [...text.matchAll(/import\s+(?:[^'"]*?from\s+)?['"](\.[^'"]+)['"]/g)].map((m) => m[1])
    for (const s of specs) {
      const base = resolve(root, 'src', s)
      const candidates = extname(s) ? [base] : ['.tsx', '.ts', '.js'].map((e) => base + e)
      expect(candidates.some((c) => existsSync(c)), `missing import ${s}`).toBe(true)
    }
  })
})

describe('criterion 4: no secrets committed', () => {
  it('there is no .env file in the repo root (only .env.example)', () => {
    expect(existsSync(join(root, '.env'))).toBe(false)
    expect(read('.gitignore')).toMatch(/^\.env$/m)
  })

  it('a repo .npmrc, if present, holds no auth token or password', () => {
    if (!existsSync(join(root, '.npmrc'))) return
    const npmrc = read('.npmrc')
    expect(npmrc).not.toMatch(/_authToken\s*=/i)
    expect(npmrc).not.toMatch(/_password\s*=|_auth\s*=/i)
  })

  it('source and config files contain no hard-coded tokens', () => {
    const files = [
      ...walk(join(root, 'src')),
      ...walk(join(root, 'api')),
      ...walk(join(root, 'scripts')),
      join(root, 'eslint.config.js'),
      join(root, 'vite.config.ts'),
      join(root, 'package.json'),
      join(root, 'index.html'),
    ].filter((f) => existsSync(f) && !f.endsWith('final-verification.test.ts'))
    const bad = /(npm_[A-Za-z0-9]{30,}|ghp_[A-Za-z0-9]{30,}|_authToken=[A-Za-z0-9+/=_-]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(bad)
  })
})

describe('criterion 5: hot pink dropped, no raw colours or CSS overrides', () => {
  it('src/main.tsx imports no local stylesheet that overrides Sunset', () => {
    const text = read('src/main.tsx')
    expect(text).not.toMatch(/import\s+['"]\.{1,2}\/[^'"]*\.css['"]/)
    expect(text).toMatch(/@coditas-ai\/sunset-ui\/styles\.css/)
  })

  it('no app source or stylesheet declares hot pink', () => {
    const files = [...appSources(), ...walk(join(root, 'src')).filter((f) => f.endsWith('.css'))]
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/hotpink|#ff69b4|rgb\(\s*255\s*,\s*105\s*,\s*180/i)
  })

  it('no test file still asserts hot pink as a style', () => {
    const tests = walk(join(root, 'src')).filter(isTest)
    for (const f of tests) {
      const t = readFileSync(f, 'utf8')
      expect(t, f).not.toMatch(/expect\([^)]*\)\.(toMatch|toContain|toHaveStyle)\([^)]*(hotpink|#ff69b4)/i)
    }
  })

  it('the Backlog copy is kept', () => {
    expect(read('src/App.tsx')).toContain('Change color to hot pink')
  })
})
