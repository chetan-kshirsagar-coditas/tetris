import { vi, beforeEach, afterEach, describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import handler from '../../api/auth/login';
import { unseal } from '../../api/_lib/seal';
import { codeChallengeS256 } from '../../api/_lib/pkce';
import { buildAuthorizeUrl } from '../../api/_lib/potato';

const SECRET = 'x'.repeat(40);
const CLIENT_SECRET = 'super-client-secret-value';
const BASE: Record<string, string> = {
  POTATO_BASE_URL: 'https://potato.example.test',
  POTATO_CLIENT_ID: 'client-abc',
  POTATO_CLIENT_SECRET: CLIENT_SECRET,
  POTATO_REDIRECT_URI: 'https://tetris.example.test/auth/callback',
  SESSION_SECRET: SECRET,
};

function setEnv(over: Record<string, string | undefined> = {}) {
  const all: Record<string, string | undefined> = { ...BASE, ...over };
  for (const [k, v] of Object.entries(all)) {
    if (v === undefined) delete process.env[k];
    else vi.stubEnv(k, v);
  }
}

function fakeRes() {
  const headers: Record<string, unknown> = {};
  const r: any = {
    statusCode: 200,
    body: '',
    headers,
    setHeader(k: string, v: unknown) { headers[k.toLowerCase()] = v; return r; },
    getHeader(k: string) { return headers[k.toLowerCase()]; },
    removeHeader(k: string) { delete headers[k.toLowerCase()]; },
    writeHead(code: number, h?: Record<string, unknown>) {
      r.statusCode = code;
      for (const [k, v] of Object.entries(h ?? {})) headers[k.toLowerCase()] = v;
      return r;
    },
    status(c: number) { r.statusCode = c; return r; },
    json(b: unknown) { r.body += JSON.stringify(b); return r; },
    send(b: unknown) { r.body += typeof b === 'string' ? b : JSON.stringify(b ?? ''); return r; },
    write(b: unknown) { r.body += String(b); return true; },
    end(b?: unknown) { if (b) r.body += String(b); return r; },
    redirect(a: number | string, b?: string) {
      if (typeof a === 'number') { r.statusCode = a; headers['location'] = b; }
      else { r.statusCode = 302; headers['location'] = a; }
      return r;
    },
  };
  return r;
}

async function call(method = 'GET', reqHeaders: Record<string, string> = {}) {
  const req: any = { method, headers: reqHeaders, url: '/api/auth/login' };
  const res = fakeRes();
  await handler(req, res);
  return res;
}

function cookies(res: any): string[] {
  const v = res.headers['set-cookie'];
  if (!v) return [];
  return Array.isArray(v) ? (v as string[]) : [String(v)];
}
function txCookie(res: any): string | undefined {
  return cookies(res).find((c) => c.startsWith('potato_tx='));
}
function txPayload(res: any): { verifier: string; state: string } | null {
  const c = txCookie(res);
  if (!c) return null;
  const raw = c.split(';')[0].slice('potato_tx='.length);
  return (unseal(raw, SECRET) ?? unseal(decodeURIComponent(raw), SECRET)) as any;
}

beforeEach(() => { setEnv(); });
afterEach(() => { vi.unstubAllEnvs(); });

describe('login handler', () => {
  it('redirects 302 to the authorize URL with valid state and challenge', async () => {
    const res = await call();
    expect(res.statusCode).toBe(302);
    const loc = String(res.headers['location']);
    const tx = txPayload(res)!;
    expect(tx).toBeTruthy();
    expect(loc).toBe(
      buildAuthorizeUrl(
        { baseUrl: BASE.POTATO_BASE_URL, clientId: BASE.POTATO_CLIENT_ID, redirectUri: BASE.POTATO_REDIRECT_URI },
        tx.state,
        codeChallengeS256(tx.verifier),
      ),
    );
    const u = new URL(loc);
    expect(u.searchParams.get('state')).toBe(tx.state);
    expect(u.searchParams.get('code_challenge')).toBe(codeChallengeS256(tx.verifier));
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
  });

  it('sets potato_tx with the right attributes (https)', async () => {
    const res = await call();
    const c = txCookie(res)!;
    expect(c).toBeTruthy();
    expect(c).toContain('Max-Age=600');
    expect(c).toContain('HttpOnly');
    expect(c).toContain('SameSite=Lax');
    expect(c).toContain('Secure');
    expect(txPayload(res)).toMatchObject({ verifier: expect.any(String), state: expect.any(String) });
  });

  it('omits Secure for http://localhost', async () => {
    setEnv({ POTATO_REDIRECT_URI: 'http://localhost:5173/auth/callback' });
    const c = txCookie(await call())!;
    expect(c).toContain('HttpOnly');
    expect(c).not.toContain('Secure');
  });

  it('ignores a spoofed x-forwarded-proto header', async () => {
    setEnv({ POTATO_REDIRECT_URI: 'http://localhost:5173/auth/callback' });
    const c = txCookie(await call('GET', { 'x-forwarded-proto': 'https' }))!;
    expect(c).toBeTruthy();
    expect(c).not.toContain('Secure');
  });

  it('never leaks verifier or client secret', async () => {
    const res = await call();
    const tx = txPayload(res)!;
    expect(String(res.headers['location'])).not.toContain(tx.verifier);
    expect(String(res.headers['location'])).not.toContain(CLIENT_SECRET);
    expect(res.body).not.toContain(tx.verifier);
    expect(res.body).not.toContain(CLIENT_SECRET);
  });

  it('rejects non-GET with 405, Allow and no cookie', async () => {
    const res = await call('POST');
    expect(res.statusCode).toBe(405);
    expect(String(res.headers['allow'])).toContain('GET');
    expect(cookies(res)).toHaveLength(0);
  });

  it('returns a generic 500 on missing config', async () => {
    setEnv({ POTATO_CLIENT_ID: undefined });
    const res = await call();
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain('POTATO_CLIENT_ID');
    expect(res.body).not.toContain(CLIENT_SECRET);
    expect(res.body).not.toContain(SECRET);
    expect(cookies(res)).toHaveLength(0);
  });

  it('returns 500 on a short SESSION_SECRET without throwing', async () => {
    setEnv({ SESSION_SECRET: 'short' });
    const res = await call();
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain('short');
  });

  it('vercel.json rewrites the auth routes', () => {
    const cfg = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8'));
    for (const n of ['login', 'callback', 'me', 'logout']) {
      expect(cfg.rewrites).toContainEqual({ source: `/auth/${n}`, destination: `/api/auth/${n}` });
    }
  });
});
