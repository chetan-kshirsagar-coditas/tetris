import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(() => {
  cleanup()
})

// Needed by src/auth/dev-plugin.test.ts, which imports vite.config.ts and so loads esbuild
// (via @vitejs/plugin-react) inside jsdom. jsdom's Uint8Array is not Node's, so esbuild's
// startup check `new TextEncoder().encode('') instanceof Uint8Array` fails. Re-wrap the bytes
// in the environment's own Uint8Array; behaviour is otherwise unchanged.
if (!(new TextEncoder().encode('') instanceof Uint8Array)) {
  const encode = TextEncoder.prototype.encode
  TextEncoder.prototype.encode = function (input?: string) {
    return new Uint8Array(encode.call(this, input))
  }
}
