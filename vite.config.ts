import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

const ROUTES: Record<string, { method: string; module: string }> = {
  '/auth/login': { method: 'GET', module: '/api/auth/login.ts' },
  '/auth/callback': { method: 'GET', module: '/api/auth/callback.ts' },
  '/auth/me': { method: 'GET', module: '/api/auth/me.ts' },
  '/auth/logout': { method: 'POST', module: '/api/auth/logout.ts' },
}

function apiDevPlugin(): Plugin {
  return {
    name: 'api-dev-handlers',
    apply: 'serve',
    async configureServer(server) {
      // Load .env once. Values reach the handlers only through process.env and are never logged.
      const { loadEnv } = await import('vite')
      const env = loadEnv(server.config.mode, server.config.envDir || server.config.root, '')
      for (const [k, v] of Object.entries(env)) {
        if (process.env[k] === undefined || k.startsWith('POTATO_') || k === 'SESSION_SECRET') process.env[k] = v
      }
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0]
        const route = Object.prototype.hasOwnProperty.call(ROUTES, pathname) ? ROUTES[pathname] : undefined
        if (!route || req.method !== route.method) return next()
        try {
          const mod = await server.ssrLoadModule(route.module)
          await (mod.default as (a: unknown, b: unknown) => unknown)(req, res)
        } catch (err) {
          // Log only the error type, never its message, which could echo env values.
          const reason = err instanceof Error ? err.name : 'unknown error'
          server.config.logger.error('api handler failed: ' + pathname + ' (' + reason + ')')
          if (!res.headersSent) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: 'internal_error' }))
          } else if (!res.writableEnded) {
            res.end()
          }
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), apiDevPlugin()],
  test: {
    environment: 'jsdom',
    fileParallelism: false,
    setupFiles: ['src/setupTests.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
