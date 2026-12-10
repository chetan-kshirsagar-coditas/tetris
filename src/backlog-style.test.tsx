import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execSync } from 'node:child_process'
import App from './App'

const css = () =>
  readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const rules = (sel: RegExp) => {
  const out: string[] = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m: RegExpExecArray | null
  const text = css()
  while ((m = re.exec(text))) {
    if (m[1].split(',').map((s) => s.trim()).some((s) => sel.test(s))) out.push(m[2])
  }
  return out
}

const ANY_PINK = /pink|#ff69b4|#ffc0cb|#ff1493|#ffb6c1|rgb\(\s*255\s*,\s*105/i

describe('t2: hot pink intact and backlog styled', () => {
  it('body keeps hotpink background and #1a1a1a text', () => {
    const body = rules(/^body$/).join(';')
    expect(body).toMatch(/background-color\s*:\s*hotpink\s*(;|$)/i)
    expect(body).toMatch(/(^|[;\s])color\s*:\s*#1a1a1a/i)
  })

  it('no orange background anywhere in the CSS', () => {
    expect(css()).not.toMatch(/orange|#ffa500|#ff8c00|#ff9800/i)
  })

  it('backlog section is rendered', () => {
    const { container } = render(<App />)
    expect(container.textContent ?? '').toMatch(/backlog/i)
  })

  it('has a backlog style rule in index.css that keeps the page background', () => {
    const backlog = rules(/backlog|\bul\b|\bli\b|\bsection\b/i)
    expect(backlog.length).toBeGreaterThan(0)
    for (const body of backlog) {
      expect(body).not.toMatch(/background/i)
      for (const m of body.matchAll(/(?:^|[;\s])color\s*:\s*([^;]+)/gi)) {
        expect(ANY_PINK.test(m[1])).toBe(false)
      }
    }
  })

  it('npm run lint exits 0', () => {
    execSync('npm run lint', { stdio: 'pipe' })
  }, 120000)

  it('npm run build exits 0', () => {
    execSync('npm run build', { stdio: 'pipe' })
  }, 240000)
})
