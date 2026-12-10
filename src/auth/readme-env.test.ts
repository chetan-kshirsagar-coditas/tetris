import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const md = readFileSync(join(process.cwd(), 'README.md'), 'utf8')

describe('README env setup and dev flow', () => {
  it('documents .env.example and the env vars', () => {
    expect(md).toContain('.env.example')
    for (const k of ['POTATO_BASE_URL', 'POTATO_CLIENT_ID', 'POTATO_CLIENT_SECRET', 'POTATO_REDIRECT_URI', 'SESSION_SECRET']) {
      expect(md).toContain(k)
    }
  })
  it('documents the local dev flow', () => {
    expect(md).toContain('npm run dev')
    expect(md).toContain('localhost:5173')
    expect(md).toContain('/auth/login')
  })
})
