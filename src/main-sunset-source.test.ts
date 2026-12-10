import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const main = readFileSync(join(process.cwd(), 'src', 'main.tsx'), 'utf8')
const count = (s: string) => main.split(s).length - 1

describe('main.tsx sunset imports', () => {
  it('imports styles.css exactly once', () => {
    expect(count('@coditas-ai/sunset-ui/styles.css')).toBe(1)
  })
  it('imports base.css exactly once', () => {
    expect(count('@coditas-ai/sunset-ui/base.css')).toBe(1)
  })
  it('has no lime/outfit/violet theme stylesheet', () => {
    expect(main).not.toMatch(/lime/i)
    expect(main).not.toMatch(/outfit/i)
    expect(main).not.toMatch(/violet/i)
  })
  it('uses SunsetProvider with theme="light"', () => {
    expect(main).toMatch(/<SunsetProvider\s+theme=["']light["']/)
  })
})

describe('eslint.config.js sunset', () => {
  const cfg = readFileSync(join(process.cwd(), 'eslint.config.js'), 'utf8')
  it('imports the sunset eslint plugin', () => {
    expect(cfg).toMatch(/import\s+sunset\s+from\s+['"]@coditas-ai\/sunset-ui\/eslint['"]/)
  })
  it('applies recommended to jsx/tsx files', () => {
    expect(cfg).toContain('sunset.configs.recommended')
    expect(cfg).toMatch(/\*\*\/\*\.\{jsx,tsx\}/)
  })
  it('keeps existing configs', () => {
    expect(cfg).toMatch(/typescript-eslint/)
    expect(cfg).toMatch(/react-hooks/)
    expect(cfg).toMatch(/api\/\*\*/)
  })
})
