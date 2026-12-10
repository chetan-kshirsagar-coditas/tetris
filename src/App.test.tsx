import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('renders the TETRIS heading', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'TETRIS' })).toBeInTheDocument()
  })

  it('shows the text TETRIS exactly once', () => {
    render(<App />)
    expect(screen.getAllByText('TETRIS')).toHaveLength(1)
  })
})
