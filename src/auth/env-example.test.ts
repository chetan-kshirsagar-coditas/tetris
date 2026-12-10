import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadConfig } from '../../api/_lib/config'

const root = process.cwd()

function requiredKeys(): string[] {
  try {
    loadConfig({})
  } catch (e) {
    return String((e as Error).message).split(':')[1].split(',').map((s) => s.trim())
  }
  return []
}
function parse(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(line)
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
  }
  return out
}

describe('.env.example', () => {
  const text = existsSync(join(root, '.env.example')) ? readFileSync(join(root, '.env.example'), 'utf8') : ''
  const vars = parse(text)

  it('exists and has every key from loadConfig', () => {
    expect(text).not.toBe('')
    const keys = requiredKeys()
    expect(keys.length).toBe(5)
    for (const k of keys) expect(vars, k).toHaveProperty(k)
  })
  it('has the documented defaults', () => {
    expect(vars.POTATO_BASE_URL).toBe('https://potato.coditas.org')
    expect(vars.POTATO_REDIRECT_URI).toBe('http://localhost:5173/auth/callback')
  })
  it('notes the 32+ chars requirement', () => {
    expect(text).toMatch(/32/)
  })
  it('has only placeholder secrets', () => {
    for (const k of ['POTATO_CLIENT_ID', 'POTATO_CLIENT_SECRET', 'SESSION_SECRET']) {
      const v = vars[k] ?? ''
      expect(v === '' || /placeholder|change|your|example|replace|xxx|<.*>/i.test(v), k).toBe(true)
      expect(/^[A-Fa-f0-9]{32,}$/.test(v), k).toBe(false)
    }
  })
  it('.env is gitignored', () => {
    const gi = readFileSync(join(root, '.gitignore'), 'utf8').split(/\r?\n/).map((l) => l.trim())
    expect(gi.some((l) => l === '.env' || l === '/.env')).toBe(true)
    expect(gi).not.toContain('.env.example')
  })
})
