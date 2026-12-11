import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { execSync } from 'node:child_process'
import App from './App'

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
})

describe('build', () => {
  it('npm run build exits 0', () => {
    execSync('npm run build', { cwd: process.cwd(), stdio: 'pipe' })
  }, 180000)
})
