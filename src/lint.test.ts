import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = process.cwd()
const configName = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts'].find((f) =>
  existsSync(join(root, f)),
)

describe('ESLint configuration', () => {
  it('has a flat config file', () => {
    expect(configName).toBeTruthy()
  })

  it('uses typescript-eslint and react-hooks rules', () => {
    const cfg = readFileSync(join(root, configName ?? 'eslint.config.js'), 'utf8')
    expect(cfg).toMatch(/typescript-eslint/)
    expect(cfg).toMatch(/react-hooks/)
  })

  it('declares eslint deps and a lint script', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }
    expect(deps.eslint).toBeTruthy()
    expect(deps['typescript-eslint']).toBeTruthy()
    expect(deps['eslint-plugin-react-hooks']).toBeTruthy()
    expect(pkg.scripts.lint).toMatch(/eslint/)
  })
})

describe('npm run lint', () => {
  it('exits 0', () => {
    const r = spawnSync('npm run lint', { cwd: root, shell: true, encoding: 'utf8' })
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0)
  }, 120000)
})

describe('README.md', () => {
  it('documents the commands', () => {
    expect(existsSync(join(root, 'README.md'))).toBe(true)
    const md = readFileSync(join(root, 'README.md'), 'utf8')
    for (const c of ['npm install', 'npm run dev', 'npm run build', 'npm test', 'npm run lint']) {
      expect(md).toContain(c)
    }
  })
})
