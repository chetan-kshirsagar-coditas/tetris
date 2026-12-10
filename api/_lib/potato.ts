import { createPublicKey, createVerify } from 'node:crypto'
import type { Config } from './config.js'

export class PotatoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PotatoError'
  }
}

export interface TokenResponse {
  access_token: string
  id_token: string
  refresh_token: string
  token_type?: string
  expires_in?: number
}

export interface IdClaims {
  iss: string
  aud: string | string[]
  sub: string
  email: string
  exp: number
  [key: string]: unknown
}

type PotatoConfig = Pick<Config, 'baseUrl' | 'clientId' | 'clientSecret' | 'redirectUri'>

export function buildAuthorizeUrl(
  cfg: Pick<Config, 'baseUrl' | 'clientId' | 'redirectUri'>,
  state: string,
  codeChallenge: string,
): string {
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    scope: 'openid profile email',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
  })
  return `${cfg.baseUrl}/auth?${q.toString()}`
}

export async function exchangeCode(
  cfg: PotatoConfig,
  code: string,
  codeVerifier: string,
): Promise<TokenResponse> {
  let res: Response
  try {
    res = await fetch(`${cfg.baseUrl}/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        redirect_uri: cfg.redirectUri,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code_verifier: codeVerifier,
      }),
    })
  } catch {
    throw new PotatoError('Token exchange request failed')
  }
  if (!res.ok) throw new PotatoError(`Token exchange failed with status ${res.status}`)
  let data: unknown
  try {
    data = await res.json()
  } catch {
    throw new PotatoError('Token exchange returned a non-JSON response')
  }
  const d = data as Record<string, unknown> | null
  for (const k of ['access_token', 'id_token', 'refresh_token']) {
    if (!d || typeof d[k] !== 'string' || !d[k]) {
      throw new PotatoError(`Token response is missing ${k}`)
    }
  }
  return d as unknown as TokenResponse
}

function decodePart(part: string): Record<string, unknown> {
  try {
    const v = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>
  } catch {
    /* fall through */
  }
  throw new PotatoError('Malformed ID token')
}

export async function verifyIdToken(
  cfg: Pick<Config, 'baseUrl' | 'clientId'>,
  idToken: string,
  now: number,
): Promise<IdClaims> {
  const parts = typeof idToken === 'string' ? idToken.split('.') : []
  if (parts.length !== 3) throw new PotatoError('Malformed ID token')
  const header = decodePart(parts[0])
  const claims = decodePart(parts[1])
  if (header.alg !== 'RS256') throw new PotatoError('Unsupported ID token algorithm')

  let keys: unknown
  try {
    const res = await fetch(`${cfg.baseUrl}/.well-known/jwks.json`)
    if (!res.ok) throw new Error('bad status')
    keys = ((await res.json()) as { keys?: unknown }).keys
  } catch {
    throw new PotatoError('Could not fetch signing keys')
  }
  const jwk = (Array.isArray(keys) ? keys : []).find(
    (k: { kid?: string; kty?: string }) => k && k.kid === header.kid && k.kty === 'RSA',
  )
  if (!jwk) throw new PotatoError('Unknown signing key')

  let valid = false
  try {
    const key = createPublicKey({ key: jwk, format: 'jwk' })
    valid = createVerify('RSA-SHA256')
      .update(`${parts[0]}.${parts[1]}`)
      .verify(key, Buffer.from(parts[2], 'base64url'))
  } catch {
    valid = false
  }
  if (!valid) throw new PotatoError('Invalid ID token signature')

  if (claims.iss !== cfg.baseUrl) throw new PotatoError('Invalid ID token issuer')
  const aud = claims.aud
  if (!(Array.isArray(aud) ? aud.includes(cfg.clientId) : aud === cfg.clientId)) {
    throw new PotatoError('Invalid ID token audience')
  }
  if (typeof claims.exp !== 'number' || claims.exp <= now) {
    throw new PotatoError('ID token expired')
  }
  if (typeof claims.sub !== 'string' || !claims.sub) throw new PotatoError('ID token missing sub')
  if (typeof claims.email !== 'string' || !claims.email) {
    throw new PotatoError('ID token missing email')
  }
  return claims as IdClaims
}

export async function revokeSession(
  cfg: Pick<Config, 'baseUrl'>,
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  try {
    await fetch(`${cfg.baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
  } catch {
    /* best effort */
  }
}
