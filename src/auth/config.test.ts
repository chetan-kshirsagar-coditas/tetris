import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadConfig, ConfigError } from '../../api/_lib/config';

const good = {
  POTATO_BASE_URL: 'https://p.example/',
  POTATO_CLIENT_ID: 'cid-123',
  POTATO_CLIENT_SECRET: 'csecret-456',
  POTATO_REDIRECT_URI: 'https://app.example/auth/callback',
  SESSION_SECRET: 'x'.repeat(32),
};

describe('tooling', () => {
  it('tsconfig includes api', () => {
    expect(readFileSync('tsconfig.json', 'utf8')).toMatch(/"api"/);
  });
  it('eslint config mentions api', () => {
    expect(readFileSync('eslint.config.js', 'utf8')).toMatch(/api\/\*\*\/\*\.ts/);
  });
});

describe('loadConfig', () => {
  it('maps variables and strips trailing slash', () => {
    expect(loadConfig(good)).toEqual({
      baseUrl: 'https://p.example',
      clientId: 'cid-123',
      clientSecret: 'csecret-456',
      redirectUri: 'https://app.example/auth/callback',
      sessionSecret: 'x'.repeat(32),
    });
  });
  it('names all missing vars and no values', () => {
    const env = { POTATO_CLIENT_ID: 'secret-id-value', POTATO_BASE_URL: '' };
    let err: unknown;
    try {
      loadConfig(env);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ConfigError);
    const m = (err as Error).message;
    for (const n of ['POTATO_BASE_URL', 'POTATO_CLIENT_SECRET', 'POTATO_REDIRECT_URI', 'SESSION_SECRET']) {
      expect(m).toContain(n);
    }
    expect(m).not.toContain('secret-id-value');
  });
  it('rejects short session secret, accepts 32', () => {
    expect(() => loadConfig({ ...good, SESSION_SECRET: 'y'.repeat(31) })).toThrow(ConfigError);
    expect(() => loadConfig({ ...good, SESSION_SECRET: 'y'.repeat(32) })).not.toThrow();
  });
});
