export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

export interface Config {
  baseUrl: string
  clientId: string
  clientSecret: string
  redirectUri: string
  sessionSecret: string
}

type Env = Record<string, string | undefined>

const REQUIRED = [
  'POTATO_BASE_URL',
  'POTATO_CLIENT_ID',
  'POTATO_CLIENT_SECRET',
  'POTATO_REDIRECT_URI',
  'SESSION_SECRET',
] as const

export function loadConfig(env: Env): Config {
  const missing = REQUIRED.filter((k) => !env[k])
  if (missing.length > 0) {
    throw new ConfigError(`Missing environment variables: ${missing.join(', ')}`)
  }
  const sessionSecret = env.SESSION_SECRET as string
  if (sessionSecret.length < 32) {
    throw new ConfigError('SESSION_SECRET must be at least 32 characters')
  }
  return {
    baseUrl: (env.POTATO_BASE_URL as string).replace(/\/+$/, ''),
    clientId: env.POTATO_CLIENT_ID as string,
    clientSecret: env.POTATO_CLIENT_SECRET as string,
    redirectUri: env.POTATO_REDIRECT_URI as string,
    sessionSecret,
  }
}

// Server-side only. ConfigError messages name missing variables, never their values.
export function logConfigError(e: unknown): void {
  console.error('[potato] configuration error:', e instanceof ConfigError ? e.message : 'unexpected error')
}
