import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))

describe('test setup', () => {
  it('runs in jsdom', () => {
    expect(typeof document).toBe('object')
    expect(navigator.userAgent).toContain('jsdom')
  })

  it('has jest-dom matchers registered', () => {
    expect(typeof expect(document.body).toBeInTheDocument).toBe('function')
  })

  it('declares testing libraries and jest-dom as dependencies', () => {
    const deps = { ...pkg.dependencies, ...pkg.devDependencies }
    for (const name of ['vitest', 'jsdom', '@testing-library/react', '@testing-library/jest-dom']) {
      expect(deps[name], name).toBeTruthy()
    }
    expect(existsSync(resolve(root, 'node_modules/@testing-library/jest-dom'))).toBe(true)
  })

  it('npm test runs vitest non-watch', () => {
    expect(pkg.scripts.test).toMatch(/vitest\s+run/)
  })
})
