import { describe, it, expect } from 'vitest';
import {
  TX_COOKIE,
  SESSION_COOKIE,
  isSecureRedirect,
  serializeCookie,
  clearCookie,
  parseCookies,
} from '../../api/_lib/cookies';

describe('cookies', () => {
  it('names', () => {
    expect(TX_COOKIE).toBe('potato_tx');
    expect(SESSION_COOKIE).toBe('potato_session');
  });
  it('isSecureRedirect', () => {
    expect(isSecureRedirect('http://localhost:5173/auth/callback')).toBe(false);
    expect(isSecureRedirect('http://127.0.0.1:3000/x')).toBe(false);
    expect(isSecureRedirect('https://your-tetris.vercel.app/auth/callback')).toBe(true);
    expect(isSecureRedirect('http://example.com/x')).toBe(true);
    expect(isSecureRedirect('not a url')).toBe(true);
  });
  it('serializeCookie', () => {
    expect(serializeCookie('a', 'b', { maxAgeSec: 600, secure: true })).toBe(
      'a=b; Path=/; HttpOnly; SameSite=Lax; Max-Age=600; Secure',
    );
    expect(serializeCookie('a', 'b', { maxAgeSec: 600, secure: false })).not.toContain('Secure');
  });
  it('clearCookie', () => {
    const c = clearCookie('a', true);
    expect(c).toContain('a=;');
    expect(c).toContain('Max-Age=0');
    expect(c).toContain('HttpOnly');
    expect(c).toContain('Secure');
    expect(clearCookie('a', false)).not.toContain('Secure');
  });
  it('parseCookies', () => {
    expect(parseCookies(undefined)).toEqual({});
    expect(parseCookies('a=1; b=2')).toMatchObject({ a: '1', b: '2' });
    expect(parseCookies('t=abc==')).toMatchObject({ t: 'abc==' });
    expect(() => parseCookies('junk; =; ;;a=1')).not.toThrow();
  });
});
