// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StrictMode, type ReactElement } from 'react';

const render = vi.fn();
const createRoot = vi.fn(() => ({ render }));
const SunsetProvider = ({ children }: { children?: unknown }) => children as null;
vi.mock('react-dom/client', () => ({ createRoot, default: { createRoot } }));
vi.mock('./App', () => ({ default: () => null }));
vi.mock('@coditas-ai/sunset-ui', () => ({ SunsetProvider }));
vi.mock('@coditas-ai/sunset-ui/styles.css', () => ({}));
vi.mock('@coditas-ai/sunset-ui/base.css', () => ({}));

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

  it('renders StrictMode > SunsetProvider theme=light > App', async () => {
    const App = (await import('./App')).default;
    await import('./main');
    const el = (render.mock.calls[0] as unknown[])[0] as ReactElement<any>;
    expect(el.type).toBe(StrictMode);
    const provider = el.props.children as ReactElement<any>;
    expect(provider.type).toBe(SunsetProvider);
    expect(provider.props.theme).toBe('light');
    const app = provider.props.children as ReactElement<any>;
    expect(app.type).toBe(App);
  });
});
