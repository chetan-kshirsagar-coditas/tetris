import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Vercel runs api/ as native ESM ("type": "module"), which needs explicit file extensions
// on relative imports. Without them the function dies with ERR_MODULE_NOT_FOUND.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return sourceFiles(p)
    return /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [p] : []
  })
}

describe('api/ relative imports', () => {
  it('all use an explicit .js extension', () => {
    const bad: string[] = []
    for (const file of sourceFiles('api')) {
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(/(?:from|import\()\s*['"](\.{1,2}\/[^'"]*)['"]/g)) {
        if (!/\.(js|json)$/.test(m[1])) bad.push(`${file}: ${m[1]}`)
      }
    }
    expect(bad).toEqual([])
  })
})
