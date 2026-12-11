import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { settleWorkerRpc, RPC_TIMEOUT_MS, SETTLE_MS } from './settleWorkerRpc'

describe('settleWorkerRpc', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('resolves immediately for normal and missing timeouts', async () => {
    vi.useFakeTimers()
    for (const t of [undefined, 0, 5000, RPC_TIMEOUT_MS]) {
      let done = false
      const p = settleWorkerRpc(t).then(() => {
        done = true
      })
      await Promise.resolve()
      await p
      expect(done, String(t)).toBe(true)
    }
  })

  it('waits before tests whose timeout exceeds the worker RPC timeout', async () => {
    vi.useFakeTimers()
    let done = false
    const p = settleWorkerRpc(RPC_TIMEOUT_MS + 1).then(() => {
      done = true
    })
    await vi.advanceTimersByTimeAsync(SETTLE_MS - 1)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await p
    expect(done).toBe(true)
  })

  it('is wired into the global test setup', () => {
    const setup = readFileSync(join(process.cwd(), 'src', 'setupTests.ts'), 'utf8')
    expect(setup).toMatch(/beforeEach\([\s\S]*settleWorkerRpc\(ctx\.task\.timeout\)/)
  })

  it('receives the per-test timeout through the test context', (ctx) => {
    expect(ctx.task.timeout).toBe(RPC_TIMEOUT_MS + 5)
  }, RPC_TIMEOUT_MS + 5)
})
