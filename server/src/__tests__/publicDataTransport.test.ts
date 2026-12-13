import https from 'node:https';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { once } from 'node:events';
import { PassThrough, Readable } from 'node:stream';
import type { AddressInfo } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { createElevationSource } from '../services/landScan.js';
import { publicDataTransport } from '../services/publicDataTransport.js';
import { eoxImageFetcher } from '../services/satellite.js';
import { PC_STAC_URL, SOILGRIDS_URL } from '../services/earthData.js';
import { SATELLITE_WMS_URL } from '@urban2053/shared';
import { geminiAnalyzer, groqAnalyzer } from '../services/ai/index.js';

const http = fetch;
const proxy = { HTTPS_PROXY: 'http://demo:private@proxy.test:8080' };
const runtime = vi.hoisted(() => ({ node: '24.5.0' }));
vi.mock('node:process', async original => ({ ...await original<typeof import('node:process')>(), versions: runtime }));

let directory: string;
vi.mock('../services/cache.js', async original => ({
  ...await original<typeof import('../services/cache.js')>(), get cacheDirectory() { return directory; },
}));

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'public-data-'));
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new Error('direct connection refused')));
  vi.spyOn(https, 'request').mockImplementation(() => { throw new Error('Unexpected network request'); });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

function reply(body: string | Buffer, type = 'application/json', statusCode = 200) {
  const req = new PassThrough();
  const stream = Readable.from([Buffer.from(body)]);
  const request = vi.spyOn(https, 'request').mockImplementation((_url, _opts, callback) => {
    callback!(Object.assign(stream, { statusCode, headers: { 'content-type': type, 'x-trace': 'test' } }) as unknown as IncomingMessage);
    return req as unknown as ClientRequest;
  });
  return { request, req };
}

it('uses the scoped proxy in Express, caches a lookup and loads a saved demo without a network request', async () => {
  const { request } = reply('[{"display_name":"Konya","lat":"37.6","lon":"32.7"}]');
  const server = createApp({ env: proxy }).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/';
    expect(await (await http(base + 'demo/ornek-arazi')).json()).toMatchObject({ is_demo: true });
    expect(request).not.toHaveBeenCalled();
    for (let i = 0; i < 2; i++) {
      expect(await (await http(base + 'geocode?q=Konya')).json()).toEqual([{ label: 'Konya', lat: 37.6, lon: 32.7 }]);
    }
    expect(request).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  } finally { server.close(); }
});

it('keeps elevation failure bodies and connection details out of logs', async () => {
  const log = vi.fn();
  const upstream = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('private payload', { status: 429 }))
    .mockRejectedValueOnce(new Error('private coordinates'));
  const source = createElevationSource(upstream, undefined, directory, 100, log);
  for (let i = 0; i < 2; i++) expect(await source([{ lat: 1, lon: 2 }])).toBeNull();
  expect(log.mock.calls.flat().join(' ')).not.toContain('private');
});

it.each([{}, { NODE_USE_ENV_PROXY: '0' }, { NODE_USE_ENV_PROXY: '1' },
  { NO_PROXY: 'a.test, REST.ISRIC.ORG:443' }, { no_proxy: '.isric.org' }, { NO_PROXY: '*' }, { no_proxy: '*.isric.org' },
])('honours direct connections, NO_PROXY and explicit Node settings (%#)', async env => {
  const direct = vi.mocked(fetch).mockResolvedValueOnce(Response.json({ ok: true }));
  const request = vi.spyOn(https, 'request');
  const send = publicDataTransport(Object.keys(env).length ? { ...proxy, ...env } : {});
  expect(await (await send(SOILGRIDS_URL)).json()).toEqual({ ok: true });
  expect(direct).toHaveBeenCalledWith(SOILGRIDS_URL, expect.objectContaining({ redirect: 'manual' }));
  expect(request).not.toHaveBeenCalled();
});

it('preserves JSON headers and non-ASCII POST bytes and reads GeoJSON through the scoped agent', async () => {
  const { req, request } = reply('{"features":[]}', 'application/geo+json');
  const body = JSON.stringify({ name: 'İstanbul' });
  const headers = { 'Content-Type': 'application/json', Accept: 'application/geo+json' };
  const response = await publicDataTransport(proxy)(PC_STAC_URL, { method: 'POST', body, headers });
  const options = request.mock.calls[0]![1];
  expect(options.method).toBe('POST');
  expect(options.agent).not.toBe(https.globalAgent);
  expect((options.agent as https.Agent).options).toMatchObject({ proxyEnv: proxy });
  expect(options.headers).toMatchObject({ 'content-type': 'application/json', accept: headers.Accept });
  expect(req.read().toString()).toBe(body);
  expect(response.headers.get('x-trace')).toBe('test');
  expect(response.headers.get('content-type')).toBe('application/geo+json');
  expect(await response.json()).toEqual({ features: [] });
  expect(fetch).not.toHaveBeenCalled();
});

it.each(['jpeg', 'png'])('keeps image/%s bytes intact and gives lowercase env priority', async format => {
  const bytes = Buffer.from([0, 255, 216, 127, 0, 240, 10, 13, 137]);
  const { request } = reply(bytes, 'image/' + format);
  const send = publicDataTransport({ ...proxy, https_proxy: 'http://lower.test', NO_PROXY: '*', no_proxy: 'eox.at' });
  const response = await send(SATELLITE_WMS_URL);
  const opts = request.mock.calls[0]![1];
  expect(opts.method).toBe('GET');
  expect((opts.agent as https.Agent).options).toMatchObject({ proxyEnv: { HTTPS_PROXY: 'http://lower.test' } });
  expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
});

it.each([302, 429, 503])('preserves HTTP %i without retries or logging the body or credentials', async status => {
  const { request } = reply('private body', 'text/plain', status);
  const response = await publicDataTransport(proxy)(SOILGRIDS_URL + '?lat=37.123');
  expect(response.status).toBe(status);
  expect(response.ok).toBe(false);
  expect(await response.text()).toBe('private body');
  expect(request).toHaveBeenCalledOnce();
  const logs = vi.mocked(console.warn).mock.calls.flat().join(' ');
  expect(logs).toMatch(new RegExp('soilgrids.*' + status + '.*ms'));
  expect(logs).not.toMatch(/private|37\.123|proxy.test/);
});

it('rejects unapproved targets, credentials, paths and methods before connecting', async () => {
  const request = vi.spyOn(https, 'request');
  for (const env of [{}, proxy]) {
    const send = publicDataTransport(env);
    for (const url of ['http://rest.isric.org/', 'https://127.0.0.1/', SOILGRIDS_URL + '/admin', SOILGRIDS_URL.replace('org', 'org.evil'),
      SOILGRIDS_URL.replace('org', 'org:8443'), SOILGRIDS_URL.replace('//', '//user:pass@'), 'https://api.groq.com/openai/v1/chat/completions']) {
      await expect(send(url)).rejects.toThrow();
    }
    await expect(send(SOILGRIDS_URL, { method: 'POST' })).rejects.toThrow();
    await expect(send(SOILGRIDS_URL, { headers: { host: 'other.test' } })).rejects.toThrow();
  }
  expect(request).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it('never follows redirects even when the caller asks to', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(Response.redirect('https://private.test', 307));
  const response = await publicDataTransport({})(PC_STAC_URL, { method: 'POST', body: '{}', redirect: 'follow' });
  expect(response.status).toBe(307);
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledWith(PC_STAC_URL, expect.objectContaining({ redirect: 'manual' }));
});

it('fails closed for invalid proxy schemes and runtimes that silently ignore proxyEnv', async () => {
  const request = vi.spyOn(https, 'request');
  await expect(publicDataTransport({ HTTPS_PROXY: 'socks://example.test' })(SOILGRIDS_URL)).rejects.toThrow();
  try {
    for (runtime.node of ['20.19.0', '22.20.0', '23.11.0', '24.4.0']) {
      await expect(publicDataTransport(proxy)(SOILGRIDS_URL)).rejects.toThrow();
    }
  } finally { runtime.node = '24.5.0'; }
  expect(fetch).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it('cleans up after a connection error without retrying directly', async () => {
  const req = new PassThrough();
  const destroy = vi.spyOn(https.Agent.prototype, 'destroy');
  vi.spyOn(https, 'request').mockReturnValue(req as unknown as ClientRequest);
  const pending = publicDataTransport(proxy)(SOILGRIDS_URL);
  req.emit('error', new Error('private connection details'));
  await expect(pending).rejects.toThrow();
  expect(destroy).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
  expect(vi.mocked(console.warn).mock.calls.flat().join(' ')).not.toContain('private');
});

it.each(['AbortError', 'TimeoutError'])('closes an unfinished response after headers on %s', async name => {
  const abort = new AbortController();
  const res = new PassThrough();
  const req = new PassThrough();
  vi.spyOn(https, 'request').mockImplementation((_url, _opts, cb) => {
    cb!(Object.assign(res, { statusCode: 200, headers: {} }) as unknown as IncomingMessage);
    res.write('{"partial":');
    return req as unknown as ClientRequest;
  });
  const pending = publicDataTransport(proxy)(SOILGRIDS_URL, { signal: abort.signal });
  await new Promise<void>(resolve => setImmediate(resolve));
  abort.abort(new DOMException('private reason', name));
  await expect(pending).rejects.toMatchObject({ name });
  expect(res.destroyed).toBe(true);
  expect(req.destroyed).toBe(true);
});

it('does not install a proxy on Gemini or Groq', async () => {
  const request = vi.spyOn(https, 'request');
  const agent = https.globalAgent;
  const direct = fetch;
  createApp({ env: proxy });
  for (const analyzer of [geminiAnalyzer('dummy', 'test'), groqAnalyzer('dummy', 'test')]) {
    await analyzer.analyze({ bytes: Buffer.alloc(0), mime: 'image/jpeg' }, []);
  }
  expect(fetch).toBe(direct);
  expect(https.globalAgent).toBe(agent);
  const hosts = vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url)).hostname);
  expect(new Set(hosts)).toEqual(new Set(['generativelanguage.googleapis.com', 'api.groq.com']));
  expect(request).not.toHaveBeenCalled();
});

it('aborts while CONNECT is pending, before Node assigns a socket to the request', async () => {
  const abort = new AbortController();
  const socket = new PassThrough();
  const req = new PassThrough();
  vi.spyOn(https.Agent.prototype, 'createConnection').mockReturnValue(socket);
  vi.spyOn(https, 'request').mockImplementation((_url, opts) => {
    (opts.agent as https.Agent).createConnection({});
    return req as unknown as ClientRequest;
  });
  const pending = publicDataTransport(proxy)(SOILGRIDS_URL, { signal: abort.signal });
  abort.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(socket.destroyed).toBe(true);
  expect(req.destroyed).toBe(true);
});

it('rejects partial, oversized or mislabeled EOX data and retains a valid PNG', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64');
  const image = eoxImageFetcher(publicDataTransport({}));
  const headers = { 'content-type': 'image/png' };
  vi.mocked(fetch)
    .mockResolvedValueOnce(new Response(png, { status: 206, headers }))
    .mockResolvedValueOnce(new Response('<html>not an image</html>', { headers }))
    .mockResolvedValueOnce(new Response(png, { headers }));
  expect(await image(SATELLITE_WMS_URL)).toBeNull();
  expect(await image(SATELLITE_WMS_URL)).toBeNull();
  expect(await image(SATELLITE_WMS_URL)).toEqual({ bytes: png, mime: 'image/png' });
  reply(Buffer.alloc(4 * 1024 * 1024 + 1), 'image/jpeg');
  await expect(publicDataTransport(proxy)(SATELLITE_WMS_URL)).rejects.toThrow();
});

it('aborts before connecting and cancels an unfinished fetch body', async () => {
  const stop = new AbortController();
  const cancel = vi.fn();
  const send = publicDataTransport({});
  vi.mocked(fetch).mockResolvedValueOnce(new Response(new ReadableStream({ cancel })));
  await expect(send(SOILGRIDS_URL, { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
  expect(fetch).not.toHaveBeenCalled();
  const pending = send(SOILGRIDS_URL, { signal: stop.signal });
  await new Promise<void>(resolve => setImmediate(resolve));
  stop.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(cancel).toHaveBeenCalledOnce();
});
