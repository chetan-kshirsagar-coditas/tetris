import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import App from './App'

describe('backlog with Sunset UI', () => {
  it('renders the Backlog heading after the h1 and the item text', () => {
    render(<App />)
    const h1 = screen.getByRole('heading', { level: 1 })
    const h2 = screen.getByRole('heading', { name: 'Backlog' })
    expect(h1.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Change color to hot pink')).toBeInTheDocument()
  })

  it('App.tsx uses no raw hotpink/orange colours', () => {
    const app = readFileSync(resolve(__dirname, 'App.tsx'), 'utf8')
    expect(app).not.toMatch(/hotpink|#ff69b4|\borange\b/i)
  })
})
