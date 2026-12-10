// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { ESLint } from 'eslint'

const root = process.cwd()
const cfgText = () => readFileSync(join(root, 'eslint.config.js'), 'utf8')

describe('eslint.config.js Sunset rules', () => {
  it('imports the sunset eslint plugin as default "sunset"', () => {
    expect(cfgText()).toMatch(/import\s+sunset\s+from\s+["']@coditas-ai\/sunset-ui\/eslint["']/)
  })

  it('applies sunset.configs.recommended for **/*.{jsx,tsx}', () => {
    const t = cfgText()
    expect(t).toMatch(/sunset\.configs\.recommended/)
    expect(t).toContain('**/*.{jsx,tsx}')
  })

  it('keeps typescript-eslint, react-hooks and node globals for api', () => {
    const t = cfgText()
    expect(t).toMatch(/typescript-eslint/)
    expect(t).toMatch(/react-hooks/)
    expect(t).toMatch(/globals\.node/)
    expect(t).toContain('api/**')
  })

  it('resolves sunset rules for src/main.tsx along with ts and react-hooks rules', async () => {
    const eslint = new ESLint({ cwd: root })
    const cfg = await eslint.calculateConfigForFile(join(root, 'src', 'main.tsx'))
    const rules = Object.keys(cfg.rules ?? {})
    expect(rules).toContain('sunset/require-provider')
    expect(rules).toContain('sunset/no-raw-color')
    expect(rules.some((r) => r.startsWith('@typescript-eslint/'))).toBe(true)
    expect(rules.some((r) => r.startsWith('react-hooks/'))).toBe(true)
  }, 60000)
})

describe('npm run lint with Sunset rules', () => {
  it('exits 0', () => {
    const r = spawnSync('npm run lint', { cwd: root, shell: true, encoding: 'utf8' })
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0)
  }, 120000)
})
