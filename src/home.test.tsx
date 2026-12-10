import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execSync } from 'node:child_process'
import App from './App'

const css = () => readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8')

describe('home screen', () => {
  it('renders exactly one h1 with text TETRIS', () => {
    const { container } = render(<App />)
    const h1s = container.querySelectorAll('h1')
    expect(h1s.length).toBe(1)
    expect(h1s[0].textContent).toBe('TETRIS')
  })

  it('exposes the heading at level 1', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'TETRIS' })).toBeTruthy()
  })

  it('the h1 is the only h1 and TETRIS appears exactly once', () => {
    const { container } = render(<App />)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect((container.textContent ?? '').split('TETRIS').length - 1).toBe(1)
    expect(screen.getAllByText('TETRIS')).toHaveLength(1)
  })

  it('index.css centers content', () => {
    const c = css()
    expect(c).toMatch(/text-align\s*:\s*center|justify-content\s*:\s*center|place-(items|content)\s*:\s*center|margin\s*:[^;]*auto/)
  })

  it('index.css does not hide the heading', () => {
    const c = css()
    expect(c).not.toMatch(/display\s*:\s*none|visibility\s*:\s*hidden/)
  })
})

describe('build', () => {
  it('npm run build exits 0', () => {
    execSync('npm run build', { cwd: process.cwd(), stdio: 'pipe' })
  }, 180000)
})
