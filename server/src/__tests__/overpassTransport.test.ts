import https from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { PassThrough, Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicOverpassPost } from '../services/overpassTransport.js';

const target = 'https://overpass.test/api';
const init = { method: 'POST' as const, headers: { Accept: 'application/json' }, body: 'data=query', signal: new AbortController().signal };
const env = { HTTPS_PROXY: 'http://proxy.test:3128', NO_PROXY: 'localhost' };

describe('Overpass proxy transport', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('leaves plain connections and explicit Node proxy settings with fetch', () => {
    expect(publicOverpassPost({})).toBe(fetch);
    expect(publicOverpassPost({ ...env, NODE_USE_ENV_PROXY: '0' })).toBe(fetch);
    expect(publicOverpassPost({ ...env, NODE_USE_ENV_PROXY: '1' })).toBe(fetch);
  });

  it.each([200, 502])('preserves HTTP %i with a scoped proxy agent and the request deadline', async statusCode => {
    const req = new PassThrough();
    const request = vi.spyOn(https, 'request').mockImplementation((_url, options, callback) => {
      expect(options).toMatchObject({ method: 'POST', headers: init.headers, signal: init.signal });
      expect(options.agent).toBeInstanceOf(https.Agent);
      expect(options.agent).not.toBe(https.globalAgent);
      expect((options.agent as https.Agent).options).toMatchObject({ proxyEnv: env });
      const res = Object.assign(Readable.from([Buffer.from('{"elements":[]}')]), {
        statusCode, headers: { 'content-type': 'application/json' },
      });
      callback!(res as IncomingMessage);
      return req as unknown as ClientRequest;
    });
    const res = await publicOverpassPost(env)(target, init);
    expect(request).toHaveBeenCalledTimes(1);
    expect(req.read().toString()).toBe(init.body);
    expect(res.status).toBe(statusCode);
    if (res.ok) expect(await res.json()).toEqual({ elements: [] });
    else expect(res.body).toBeNull();
  });

  it('propagates proxy connection errors for the normal retry path', async () => {
    const req = new PassThrough();
    vi.spyOn(https, 'request').mockReturnValue(req as unknown as ClientRequest);
    const pending = publicOverpassPost({ https_proxy: env.HTTPS_PROXY })(target, init);
    req.emit('error', new Error('unreachable'));
    await expect(pending).rejects.toThrow('unreachable');
  });
});
