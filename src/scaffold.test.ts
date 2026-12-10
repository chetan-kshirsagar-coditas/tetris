import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { execSync } from 'node:child_process'

const root = process.cwd()
const read = (f: string) => readFileSync(join(root, f), 'utf8')
// tsconfig may contain comments; strip them before parsing
const parseJsonc = (s: string) =>
  JSON.parse(s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''))

describe('package.json', () => {
  it('exists with required scripts and dependencies', () => {
    expect(existsSync(join(root, 'package.json'))).toBe(true)
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.scripts.dev).toBeTruthy()
    expect(pkg.scripts.build).toBe('tsc && vite build')
    expect(pkg.scripts.test).toBe('vitest run')
    expect(pkg.scripts.lint).toBeTruthy()
    expect(pkg.dependencies.react).toBeTruthy()
    expect(pkg.dependencies['react-dom']).toBeTruthy()
  })
})

describe('tsconfig.json', () => {
  it('is strict and uses react-jsx', () => {
    const ts = parseJsonc(read('tsconfig.json'))
    expect(ts.compilerOptions.strict).toBe(true)
    expect(ts.compilerOptions.jsx).toBe('react-jsx')
  })
})

describe('index.html', () => {
  it('has #root and loads /src/main.tsx', () => {
    const html = read('index.html')
    expect(html).toMatch(/<div[^>]*id=["']root["']/)
    expect(html).toMatch(/<script[^>]*type=["']module["'][^>]*src=["']\/src\/main\.tsx["']|<script[^>]*src=["']\/src\/main\.tsx["'][^>]*type=["']module["']/)
  })
})

describe('src/main.tsx', () => {
  it('mounts <App/> into #root with createRoot', () => {
    const src = read('src/main.tsx')
    expect(src).toMatch(/createRoot/)
    expect(src).toMatch(/react-dom\/client/)
    expect(src).toMatch(/getElementById\(\s*['"]root['"]\s*\)/)
    expect(src).toMatch(/<App\s*\/>/)
    expect(src).toMatch(/import\s+App\s+from|import\s*\{\s*App\s*\}\s*from/)
  })
})

describe('.gitignore', () => {
  it('excludes node_modules and dist', () => {
    const lines = read('.gitignore').split(/\r?\n/).map((l) => l.trim())
    expect(lines.some((l) => /^\/?node_modules\/?$/.test(l))).toBe(true)
    expect(lines.some((l) => /^\/?dist\/?$/.test(l))).toBe(true)
  })
})

describe('build', () => {
  it('npm run build exits 0', () => {
    expect(() =>
      execSync('npm run build', { cwd: root, stdio: 'pipe' }),
    ).not.toThrow()
    expect(existsSync(join(root, 'dist', 'index.html'))).toBe(true)
  }, 180000)
})
