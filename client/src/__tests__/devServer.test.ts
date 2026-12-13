import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitForApi } from '../../dev/waitForApi';
import { getHealth } from '../api';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('single-terminal startup', () => {
  it('waits through connection refusal and unhealthy responses before starting Vite', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn()
      .mockRejectedValueOnce(new Error('ECONNREFUSED'))
      .mockResolvedValueOnce(Response.json({ ok: false }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetch);
    const ready = waitForApi();
    await vi.advanceTimersByTimeAsync(500);
    await expect(ready).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenCalledWith('http://localhost:3001/api/health', { signal: expect.any(AbortSignal) });
  });

  it('reports the backend port on timeout without leaking error content', async () => {
    const deadline = new AbortController();
    vi.stubGlobal('fetch', vi.fn(() => {
      deadline.abort();
      return Promise.reject(new Error('private response'));
    }));
    await expect(waitForApi(deadline.signal)).rejects.toThrow(/^Sunucu 3001 portunda hazır olmadı\. PORT ayarını ve \[server\] çıktısını kontrol edin\.$/);
  });

  it('still uses the relative proxy path in the browser', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetch);
    await getHealth();
    expect(fetch).toHaveBeenCalledWith('/api/health');
  });
});
