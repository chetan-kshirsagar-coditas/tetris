import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

describe('empty backlog', () => {
  it('renders without error and without an item list', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<App backlog={[]} />)).not.toThrow()
    expect(screen.getByRole('heading', { name: 'Backlog' })).toBeInTheDocument()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getAllByText('TETRIS')).toHaveLength(1)
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})
