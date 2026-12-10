import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import App from './App'

describe('Backlog section', () => {
  it('has a level-2 Backlog heading below the h1', () => {
    render(<App />)
    const h1 = screen.getByRole('heading', { level: 1 })
    const h2 = screen.getByRole('heading', { level: 2, name: 'Backlog' })
    expect(
      h1.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('lists exactly one item: Change color to hot pink', () => {
    render(<App />)
    const list = screen.getByRole('list')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('Change color to hot pink')
  })

  it('keeps a single h1 TETRIS as the only level-1 heading', () => {
    render(<App />)
    const h1s = screen.getAllByRole('heading', { level: 1 })
    expect(h1s).toHaveLength(1)
    expect(h1s[0]).toHaveTextContent('TETRIS')
  })

  it('does not hard-code the item as list markup', () => {
    const src = readFileSync(resolve(__dirname, 'App.tsx'), 'utf8')
    expect(src).not.toMatch(/<li[^>]*>\s*Change color to hot pink/)
    expect(src).toMatch(/\.map\(/)
  })

  it('does not hide anything in index.css', () => {
    const css = readFileSync(resolve(__dirname, 'index.css'), 'utf8')
    expect(css).not.toMatch(/display\s*:\s*none/)
    expect(css).not.toMatch(/visibility\s*:\s*hidden/)
    expect(css).toMatch(/justify-content\s*:\s*center|align-items\s*:\s*center|text-align\s*:\s*center/)
  })
})
