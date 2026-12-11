// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, basename } from 'node:path'
import { ESLint } from 'eslint'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')

function git(args: string[]): string {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
  return r.stdout
}

function baseRef(): string {
  for (const ref of ['main', 'origin/main']) {
    const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: root, encoding: 'utf8' })
    if (r.status === 0) return ref
  }
  throw new Error('no main branch to diff against')
}

// Patterns are assembled from pieces so this file never matches itself.
const TOKEN_KEY = '_auth' + 'Token'
const tokenValue = new RegExp(TOKEN_KEY + `\\s*[=:]\\s*["']?([A-Za-z0-9._~+/-]{8,}=*)(?=$|[\\s"'])`)
const passwordValue = new RegExp(`pass` + `word["']?\\s*[=:]\\s*["']([^"'\\s$]{4,})["']`, 'i')

const isEnvFile = (f: string) => /^\.env(\..+)?$/.test(basename(f)) && basename(f) !== '.env.example'

describe('criterion 1: no secrets in git status or the branch diff', () => {
  it('no .env file is tracked and .gitignore covers .env', () => {
    expect(git(['ls-files', '.env']).trim()).toBe('')
    expect(git(['ls-files']).split('\n').filter(isEnvFile)).toEqual([])
    expect(read('.gitignore')).toMatch(/^\.env\s*$/m)
  })

  it('git status lists no .env file and no .npmrc other than the project one', () => {
    const lines = git(['status', '--porcelain', '--untracked-files=all']).split('\n').filter(Boolean)
    const paths = lines.map((l) => l.slice(3).replace(/^"|"$/g, ''))
    expect(paths.filter(isEnvFile)).toEqual([])
    expect(paths.filter((p) => basename(p) === '.npmrc' && p !== '.npmrc')).toEqual([])
  })

  it('the branch diff against main touches no .env and no extra .npmrc', () => {
    const files = git(['diff', '--name-only', baseRef()]).split('\n').filter(Boolean)
    expect(files.filter(isEnvFile)).toEqual([])
    expect(files.filter((p) => basename(p) === '.npmrc' && p !== '.npmrc')).toEqual([])
  })

  it('no added line in the branch diff carries a token or password value', () => {
    const diff = git(['diff', '--unified=0', '--no-color', baseRef()])
    const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    const leaks = added.filter((l) => tokenValue.test(l) || passwordValue.test(l))
    expect(leaks).toEqual([])
  })

  it('the committed .npmrc is exactly the registry line', () => {
    expect(git(['ls-files', '.npmrc']).trim()).toBe('.npmrc')
    expect(read('.npmrc').trim()).toBe('@coditas-ai:registry=https://npm.therixai.com/')
    expect(read('.npmrc')).not.toContain(TOKEN_KEY)
  })
})

function resultSection(): string {
  const readme = read('README.md')
  const parts = readme.split(/^(?=## )/m)
  return parts.filter((p) => /^## .*result/i.test(p)).join('\n')
}

const sentences = (t: string) => t.split(/(?<=[.!?])\s+|\n+/)
const someSentence = (t: string, ...res: RegExp[]) => sentences(t).some((s) => res.every((r) => r.test(s)))

describe('criterion 2: the task result report', () => {
  it('README has a result section', () => {
    expect(resultSection().length).toBeGreaterThan(0)
  })

  it('says the hot pink background was dropped because Sunset components are sealed', () => {
    const t = resultSection()
    expect(someSentence(t, /hot[\s-]?pink/i, /background/i, /dropped|removed/i)).toBe(true)
    expect(t).toMatch(/sealed/i)
    expect(t).toMatch(/raw colou?rs?/i)
    expect(t).toMatch(/CSS overrides?/i)
  })

  it('says src/index.css was deleted per the human decision', () => {
    const t = resultSection()
    expect(someSentence(t, /src\/index\.css/, /deleted/i)).toBe(true)
    expect(t).toMatch(/human/i)
    expect(t).toMatch(/decision|decided/i)
  })

  it('names every old styling test that was updated', () => {
    const t = resultSection()
    for (const name of ['background', 'backlog-style', 'backlog-styles', 'backlog', 'home']) {
      expect(t, name).toContain(`${name}.test`)
    }
    expect(t).toMatch(/updated/i)
  })

  it('says behaviour and copy assertions were kept', () => {
    const t = resultSection()
    expect(someSentence(t, /behaviou?r/i, /copy/i, /kept|preserved|retained/i)).toBe(true)
  })

  it('src/index.css is really gone and no longer imported', () => {
    expect(existsSync(join(root, 'src', 'index.css'))).toBe(false)
    expect(git(['ls-files', 'src/index.css']).trim()).toBe('')
    expect(read('src/main.tsx')).not.toMatch(/index\.css/)
  })
})

describe('criterion 3: test, lint and build stay green', () => {
  it('package.json keeps the test, lint and build scripts', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }
    expect(pkg.scripts.test).toMatch(/vitest/)
    expect(pkg.scripts.lint).toMatch(/eslint/)
    expect(pkg.scripts.build).toMatch(/tsc/)
    expect(pkg.scripts.build).toMatch(/vite build/)
  })

  it('main.tsx and this test file lint with zero errors', async () => {
    const results = await new ESLint({ cwd: root }).lintFiles([
      join(root, 'src', 'main.tsx'),
      join(root, 'src', 'secrets-report.test.ts'),
    ])
    const errs = results.flatMap((r) => r.messages.filter((m) => m.severity === 2).map((m) => `${r.filePath}:${m.line} ${m.ruleId}`))
    expect(errs).toEqual([])
  }, 60000)
})
