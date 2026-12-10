import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const nested = process.env.FINAL_VERIFY_NESTED === '1';
const run = (cmd: string, env: Record<string, string> = {}) =>
  spawnSync(cmd, { cwd: root, shell: true, encoding: 'utf8', env: { ...process.env, ...env } });

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    if (['node_modules', 'dist', '.git', '.factory'].includes(e)) continue;
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

describe('t5 final verification', () => {
  it.skipIf(nested)('npm run lint exits 0', () => {
    const r = run('npm run lint');
    expect(r.status, r.stdout + r.stderr).toBe(0);
  }, 240000);

  it.skipIf(nested)('npm run build exits 0', () => {
    const r = run('npm run build');
    expect(r.status, r.stdout + r.stderr).toBe(0);
  }, 300000);

  it.skipIf(nested)('npm test passes in a nested run', () => {
    const r = run('npm test', { FINAL_VERIFY_NESTED: '1' });
    expect(r.status, r.stdout + r.stderr).toBe(0);
  }, 600000);

  it('uses sunset-ui and has no hot pink styling left', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(pkg.dependencies['@coditas-ai/sunset-ui']).toBeTruthy();
    const css = join(root, 'src/index.css');
    if (existsSync(css)) expect(readFileSync(css, 'utf8').toLowerCase()).not.toContain('hotpink');
  });

  it('no old test still asserts the hot pink background', () => {
    const word = 'hot' + 'pink';
    const offenders = walk(join(root, 'src'))
      .filter((f) => /\.test\.tsx?$/.test(f) && !f.includes('final-verification'))
      .filter((f) => {
        const t = readFileSync(f, 'utf8').toLowerCase();
        return t.includes(word) && /to(be|equal|contain|match)/i.test(t) && /background/.test(t) && !/not\s*\.\s*to/.test(t);
      });
    expect(offenders).toEqual([]);
  });

  it('secrets are ignored and not present in source', () => {
    const ignore = readFileSync(join(root, '.gitignore'), 'utf8');
    expect(ignore).toMatch(/^\.env/m);
    const pat = /(_authToken\s*=\s*[A-Za-z0-9_-]{8,}|npm_[A-Za-z0-9]{30,}|ghp_[A-Za-z0-9]{30,}|password\s*[:=]\s*['"][^'"]{4,}['"])/i;
    const bad = walk(root).filter((f) => {
      if (/(^|[/\\])\.env(\.|$)/.test(f.slice(root.length)) || f.endsWith('.npmrc')) return false;
      if (/\.(png|ico|svg|woff2?|lock)$|package-lock/.test(f) || f.includes('.test.')) return false;
      return pat.test(readFileSync(f, 'utf8'));
    });
    expect(bad).toEqual([]);
  });

  it('result report states the hot pink drop and updated tests', () => {
    const cands = ['RESULT.md', 'README.md', 'SUNSET.md', 'MIGRATION.md', 'CHANGES.md']
      .map((f) => join(root, f)).filter(existsSync);
    const text = cands.map((f) => readFileSync(f, 'utf8')).join('\n').toLowerCase();
    expect(text).toMatch(/hot ?pink/);
    expect(text).toMatch(/sunset/);
    expect(text).toMatch(/dropped|removed|no longer/);
    expect(text).toMatch(/tests?/);
    expect(text).toMatch(/updated/);
  });
});
