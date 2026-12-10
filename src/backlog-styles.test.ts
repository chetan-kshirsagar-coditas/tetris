import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { execSync } from 'node:child_process'

const read = (f: string) => (existsSync(resolve(__dirname, f)) ? readFileSync(resolve(__dirname, f), 'utf8') : '')

describe('no raw colours in src', () => {
  for (const f of ['App.tsx', 'main.tsx', 'index.css']) {
    it(`${f} has no hotpink or orange`, () => {
      expect(read(f)).not.toMatch(/hotpink|#ff69b4|\borange\b/i)
    })
  }
})

describe('build', () => {
  it('npm run build exits 0', () => {
    execSync('npm run build', { cwd: process.cwd(), stdio: 'pipe' })
  }, 180000)
})
