import { describe, it, expect } from 'vitest';
import { generateCodeVerifier, codeChallengeS256, generateState } from '../../api/_lib/pkce';

describe('pkce', () => {
  it('verifier', () => {
    const v = generateCodeVerifier();
    expect(v).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateCodeVerifier()).not.toBe(v);
  });
  it('RFC 7636 vector', () => {
    expect(codeChallengeS256('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });
  it('state', () => {
    const s = generateState();
    expect(s).toMatch(/^[A-Za-z0-9_-]{22,}$/);
    expect(generateState()).not.toBe(s);
  });
});
