import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execSync } from 'node:child_process'

const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const all = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  sels: m[1].split(',').map((s) => s.trim()),
  body: m[2],
}))
const forSel = (re: RegExp) => all.filter((r) => r.sels.some((s) => re.test(s)))
const bgs = (b: string) => [...b.matchAll(/background(?:-color)?\s*:\s*([^;]+)/gi)].map((m) => m[1].trim())
const colors = (b: string) => [...b.matchAll(/(?:^|[;\s])color\s*:\s*([^;]+)/gi)].map((m) => m[1].trim())
const PINK = /pink|#ff69b4|#ffc0cb|#ff1493|#ffb6c1|rgb\(\s*255\s*,\s*105/i

describe('t2: styling', () => {
  it('body keeps hotpink background and #1a1a1a text', () => {
    const body = forSel(/^body$/)
    expect(body.flatMap((r) => bgs(r.body))).toContain('hotpink')
    expect(body.flatMap((r) => colors(r.body))).toContain('#1a1a1a')
  })

  it('no orange declared anywhere', () => {
    expect(/orange|#ffa500|#ff9800|#ff8c00|#ff9900|#f90\b/i.test(css)).toBe(false)
  })

  it('no pink text colour on h1, main, body or backlog', () => {
    for (const r of forSel(/^(h1|main|body)$|backlog/i)) {
      for (const c of colors(r.body)) expect(PINK.test(c)).toBe(false)
    }
  })

  it('backlog css exists in index.css and does not override the background', () => {
    const rs = forSel(/backlog/i)
    expect(rs.length).toBeGreaterThan(0)
    for (const r of rs) {
      for (const d of bgs(r.body)) expect(/^(transparent|none|inherit|hotpink)$/i.test(d)).toBe(true)
    }
  })
})

describe('t2: build and lint', () => {
  it('npm run build exits 0', () => {
    execSync('npm run build', { stdio: 'pipe' })
  }, 180000)
  it('npm run lint exits 0', () => {
    execSync('npm run lint', { stdio: 'pipe' })
  }, 120000)
})
