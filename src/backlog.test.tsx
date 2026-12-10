import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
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

  it('shows the Change color to hot pink item once', () => {
    render(<App />)
    expect(screen.getAllByText('Change color to hot pink')).toHaveLength(1)
  })

  it('keeps a single h1 TETRIS as the only level-1 heading', () => {
    render(<App />)
    const h1s = screen.getAllByRole('heading', { level: 1 })
    expect(h1s).toHaveLength(1)
    expect(h1s[0]).toHaveTextContent('TETRIS')
  })
})
