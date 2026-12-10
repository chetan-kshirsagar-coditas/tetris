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

const ORANGE = /(^|[\s:])(orange|darkorange|#ffa500|#ff9800|#ff8c00|#f90|#ff9900|rgb\(\s*255\s*,\s*1[0-9]{2}\s*,\s*0\s*\)|hsl\(\s*(3\d|4\d)(deg)?\s*,)/i

const bgDecl = (body: string) =>
  [...body.matchAll(/background(?:-color)?\s*:\s*([^;]+)/gi)].map((m) => m[1].trim())

describe('orange background', () => {
  it('body or html declares an orange background', () => {
    const decls = rules(/^(body|html|:root)$/).flatMap(bgDecl)
    expect(decls.some((d) => ORANGE.test(' ' + d))).toBe(true)
  })

  it('main does not override the background with another colour', () => {
    for (const body of rules(/^main$/)) {
      for (const d of bgDecl(body)) {
        expect(/^(transparent|none|inherit)$/i.test(d) || ORANGE.test(' ' + d)).toBe(true)
      }
    }
  })

  it('h1 remains the only text content', () => {
    const { container } = render(<App />)
    expect((container.textContent ?? '').trim()).toBe('TETRIS')
  })

  it('heading text colour is not orange', () => {
    for (const body of rules(/^(h1|main|body)$/)) {
      const colors = [...body.matchAll(/(?:^|[;\s])color\s*:\s*([^;]+)/gi)].map((m) => m[1])
      for (const c of colors) expect(ORANGE.test(' ' + c)).toBe(false)
    }
  })
})
