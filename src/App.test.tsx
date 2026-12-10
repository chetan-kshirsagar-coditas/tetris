import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('renders the TETRIS heading', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'TETRIS' })).toBeInTheDocument()
  })

  it('shows the text TETRIS exactly once and one h1', () => {
    const { container } = render(<App />)
    expect(screen.getAllByText('TETRIS')).toHaveLength(1)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })

  it('renders the Backlog heading and its single item', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Backlog' })).toBeInTheDocument()
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(1)
    expect(items[0]).toHaveTextContent('Change color to hot pink')
  })

  it('renders the backlog section without error or warnings (empty-safe)', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<App />)).not.toThrow()
    expect(screen.getByRole('heading', { name: 'Backlog' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/undefined|null|NaN/)
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
