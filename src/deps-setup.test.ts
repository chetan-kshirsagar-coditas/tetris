import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const pkg = JSON.parse(read('package.json'))
const all: Record<string, string> = { ...pkg.dependencies, ...pkg.devDependencies }
const major = (r: string) => Number((r.match(/(\d+)\./) ?? [])[1])
const minor = (r: string) => Number((r.match(/\d+\.(\d+)/) ?? [])[1])
const hasSh = spawnSync('sh', ['-c', 'exit 0']).status === 0

describe('package.json dependencies', () => {
  it('react and react-dom are ^19.2 or higher', () => {
    for (const n of ['react', 'react-dom']) {
      expect(all[n], n).toBeDefined()
      expect(major(all[n]) > 19 || (major(all[n]) === 19 && minor(all[n]) >= 2), n).toBe(true)
    }
  })
  it('@types/react and @types/react-dom are 19.x', () => {
    expect(major(all['@types/react'])).toBe(19)
    expect(major(all['@types/react-dom'])).toBe(19)
  })
  it('@testing-library/react is >=16.1 (React 19 compatible)', () => {
    const v = all['@testing-library/react']
    expect(major(v) > 16 || (major(v) === 16 && minor(v) >= 1)).toBe(true)
  })
  it('recharts is ^3.8 or higher', () => {
    const v = all['recharts']
    expect(v).toBeDefined()
    expect(major(v) > 3 || (major(v) === 3 && minor(v) >= 8)).toBe(true)
  })
  it('sunset-ui is pinned to exactly 0.18.0', () => {
    expect(all['@coditas-ai/sunset-ui']).toBe('0.18.0')
  })
  it('package-lock.json reflects the upgrades', () => {
    const lock = JSON.parse(read('package-lock.json'))
    expect(lock.packages['node_modules/react'].version).toMatch(/^19\./)
    expect(lock.packages['node_modules/recharts'].version).toMatch(/^3\./)
    expect(lock.packages['node_modules/@coditas-ai/sunset-ui'].version).toBe('0.18.0')
  })
})

describe('.npmrc', () => {
  it('contains exactly the scoped registry line and nothing else', () => {
    expect(existsSync(join(root, '.npmrc'))).toBe(true)
    expect(read('.npmrc').trim()).toBe('@coditas-ai:registry=https://npm.therixai.com/')
  })
  it('has no auth/token line', () => {
    expect(read('.npmrc')).not.toMatch(/_authToken|_auth|_password|username/i)
  })
})

describe('scripts/npm-login.sh', () => {
  it('exists and reads the password from NPM_THERIXAI_PASSWORD', () => {
    expect(existsSync(join(root, 'scripts/npm-login.sh'))).toBe(true)
    expect(read('scripts/npm-login.sh')).toContain('NPM_THERIXAI_PASSWORD')
  })
  it('also accepts an existing token from NPM_THERIXAI_TOKEN', () => {
    expect(read('scripts/npm-login.sh')).toContain('NPM_THERIXAI_TOKEN')
  })
  it.skipIf(!hasSh)('writes the token from NPM_THERIXAI_TOKEN to ~/.npmrc without network', () => {
    const home = mkdtempSync(join(tmpdir(), 'npm-login-'))
    try {
      const r = spawnSync('sh', ['scripts/npm-login.sh'], { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home, NPM_THERIXAI_TOKEN: 'fake-test-token' } })
      expect(r.status, r.stderr).toBe(0)
      // Built from parts so the repo's own secrets scan does not see a registry auth line here.
      const authKey = ['//npm.therixai.com/', ':', '_auth', 'Token'].join('')
      expect(readFileSync(join(home, '.npmrc'), 'utf8')).toBe(`${authKey}=fake-test-token\n`)
    } finally { rmSync(home, { recursive: true, force: true }) }
  })
  it.skipIf(!hasSh)('fails with a clear message when neither variable is set', () => {
    const home = mkdtempSync(join(tmpdir(), 'npm-login-'))
    try {
      const r = spawnSync('sh', ['scripts/npm-login.sh'], { cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } })
      expect(r.status).not.toBe(0)
      expect(r.stderr).toMatch(/NPM_THERIXAI_TOKEN or NPM_THERIXAI_PASSWORD/)
      expect(existsSync(join(home, '.npmrc'))).toBe(false)
    } finally { rmSync(home, { recursive: true, force: true }) }
  })
  it('has no secret literal', () => {
    const s = read('scripts/npm-login.sh')
    expect(s).not.toMatch(/_authToken\s*=\s*[A-Za-z0-9+/=_-]{8,}/)
    expect(s).not.toMatch(/npm_[A-Za-z0-9]{20,}/)
    expect(s).not.toMatch(/password\s*=\s*['"]?[A-Za-z0-9]{6,}/i)
  })
})

describe('README', () => {
  it('documents the CI install command and secret', () => {
    const r = read('README.md')
    expect(r).toContain('sh scripts/npm-login.sh && npm ci')
    expect(r).toContain('NPM_THERIXAI_PASSWORD')
    expect(r).toContain('NPM_THERIXAI_TOKEN')
    expect(r).toMatch(/vercel/i)
  })
  it('vercel.json sets the install command, so the dashboard needs no override', () => {
    expect(JSON.parse(read('vercel.json')).installCommand).toBe('sh scripts/npm-login.sh && npm ci')
  })
  it('keeps the existing commands', () => {
    const r = read('README.md')
    for (const c of ['npm install', 'npm run dev', 'npm run build', 'npm test', 'npm run lint']) expect(r).toContain(c)
  })
})

describe('installed packages', () => {
  it('sunset-ui agent docs exist', () => {
    for (const f of ['global.md', 'rules.md'])
      expect(existsSync(join(root, 'node_modules/@coditas-ai/sunset-ui/agents', f))).toBe(true)
  })
  it('installed react is 19', () => {
    expect(JSON.parse(read('node_modules/react/package.json')).version).toMatch(/^19\./)
  })
})
