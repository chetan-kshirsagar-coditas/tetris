// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

const render = vi.fn();
const createRoot = vi.fn(() => ({ render }));
vi.mock('react-dom/client', () => ({ createRoot, default: { createRoot } }));
vi.mock('./App', () => ({ default: () => null }));

describe('main.tsx', () => {
  beforeEach(() => {
    vi.resetModules();
    render.mockClear();
    createRoot.mockClear();
    document.body.innerHTML = '<div id="root"></div>';
  });

  it('mounts into #root with createRoot', async () => {
    await import('./main');
    expect(createRoot).toHaveBeenCalledTimes(1);
    expect((createRoot.mock.calls[0] as unknown[])[0]).toBe(document.getElementById('root'));
    expect(render).toHaveBeenCalledTimes(1);
  });
});
