import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { execSync } from 'node:child_process'
import App from './App'

describe('Sunset UI (replaces the hot pink background checks)', () => {
  it('renders a single h1 TETRIS', () => {
    const { container } = render(<App />)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('TETRIS')
  })

  it('renders the backlog', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Backlog' })).toBeInTheDocument()
    expect(screen.getByText('Change color to hot pink')).toBeInTheDocument()
  })

  it('npm run lint exits 0', () => {
    execSync('npm run lint', { cwd: process.cwd(), stdio: 'pipe' })
  }, 180000)
})
