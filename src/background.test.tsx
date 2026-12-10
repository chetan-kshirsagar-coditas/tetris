import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import App from './App'

const css = () =>
  readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const rules = (sel: RegExp) => {
  const out: string[] = []
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(css()))) {
    const sels = m[1].split(',').map((s) => s.trim())
    if (sels.some((s) => sel.test(s))) out.push(m[2])
  }
  return out
}

const PINK = /^(hotpink|#ff69b4|rgb\(\s*255\s*,\s*105\s*,\s*180\s*\))$/i
const ORANGE = /(^|[\s:])(orange|darkorange|#ffa500|#ff9800|#ff8c00|#f90|#ff9900)(\s|;|$)/i
const ANY_PINK = /pink|#ff69b4|#ffc0cb|#ff1493|#ffb6c1|rgb\(\s*255\s*,\s*105/i

const bgDecl = (body: string) =>
  [...body.matchAll(/background(?:-color)?\s*:\s*([^;]+)/gi)].map((m) => m[1].trim())
const colorDecl = (body: string) =>
  [...body.matchAll(/(?:^|[;\s])color\s*:\s*([^;]+)/gi)].map((m) => m[1].trim())

describe('hot pink background', () => {
  it('body or html declares a hot pink background', () => {
    const decls = rules(/^(body|html|:root)$/).flatMap(bgDecl)
    expect(decls.some((d) => PINK.test(d))).toBe(true)
  })

  it('orange is no longer declared as a background', () => {
    const decls = rules(/^(body|html|:root|main)$/).flatMap(bgDecl)
    expect(decls.some((d) => ORANGE.test(' ' + d))).toBe(false)
  })

  it('main does not override the background with another colour', () => {
    for (const body of rules(/^main$/)) {
      for (const d of bgDecl(body)) {
        expect(/^(transparent|none|inherit)$/i.test(d) || PINK.test(d)).toBe(true)
      }
    }
  })

  it('h1 is the only h1 and TETRIS appears exactly once', () => {
    const { container } = render(<App />)
    expect((container.textContent ?? '').split('TETRIS').length - 1).toBe(1)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })

  it('heading and main text colour are not pink and body stays #1a1a1a', () => {
    for (const body of rules(/^(h1|main|body)$/)) {
      for (const c of colorDecl(body)) expect(ANY_PINK.test(c)).toBe(false)
    }
    const bodyColors = rules(/^body$/).flatMap(colorDecl)
    expect(bodyColors).toContain('#1a1a1a')
  })
})
