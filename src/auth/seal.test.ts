import { describe, it, expect } from 'vitest';
import { seal, unseal } from '../../api/_lib/seal';

const S = 's'.repeat(32);
const data = { a: 1, b: 'two', c: [3] };

function mutate(token: string, offset: number): string {
  const buf = Buffer.from(token, 'base64url');
  buf[offset] ^= 0x01;
  return buf.toString('base64url');
}

describe('seal/unseal', () => {
  it('round-trips', () => {
    expect(unseal(seal(data, S), S)).toEqual(data);
  });
  it('is base64url with iv+tag', () => {
    const t = seal(data, S);
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(t, 'base64url').length).toBeGreaterThanOrEqual(28);
  });
  it('differs per call', () => {
    expect(seal(data, S)).not.toBe(seal(data, S));
  });
  it('null for wrong secret', () => {
    expect(unseal(seal(data, S), 't'.repeat(32))).toBeNull();
  });
  it('null for flipped iv, tag, ciphertext bytes', () => {
    const t = seal(data, S);
    const len = Buffer.from(t, 'base64url').length;
    for (const off of [0, 12, len - 1]) expect(unseal(mutate(t, off), S)).toBeNull();
  });
  it('null for bad inputs', () => {
    const t = seal(data, S);
    expect(unseal(t.slice(0, 10), S)).toBeNull();
    expect(unseal('', S)).toBeNull();
    expect(unseal('!!!garbage!!!', S)).toBeNull();
    expect(unseal(42 as unknown as string, S)).toBeNull();
    expect(unseal(Buffer.alloc(60, 7).toString('base64url'), S)).toBeNull();
  });
});
