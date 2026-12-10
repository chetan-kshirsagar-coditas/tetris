import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

const IV_LEN = 12
const TAG_LEN = 16

function key(secret: string): Buffer {
  return createHash('sha256').update(secret).digest()
}

export function seal(data: unknown, secret: string): string {
  const iv = randomBytes(IV_LEN)
  const cipher = createCipheriv('aes-256-gcm', key(secret), iv)
  const ct = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString('base64url')
}

export function unseal<T = unknown>(token: unknown, secret: string): T | null {
  try {
    if (typeof token !== 'string' || token.length === 0) return null
    const buf = Buffer.from(token, 'base64url')
    if (buf.length < IV_LEN + TAG_LEN) return null
    const iv = buf.subarray(0, IV_LEN)
    const tag = buf.subarray(IV_LEN, IV_LEN + TAG_LEN)
    const ct = buf.subarray(IV_LEN + TAG_LEN)
    const decipher = createDecipheriv('aes-256-gcm', key(secret), iv)
    decipher.setAuthTag(tag)
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8')
    return JSON.parse(plain) as T
  } catch {
    return null
  }
}
