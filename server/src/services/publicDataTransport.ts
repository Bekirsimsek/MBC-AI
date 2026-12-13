import https from 'node:https';
import type { IncomingMessage, ClientRequest } from 'node:http';
import { versions } from 'node:process';
import { SATELLITE_WMS_URL } from '@urban2053/shared';
import { PC_STAC_URL, PC_STATS_URL, SOILGRIDS_URL } from './earthData.js';

const providers = new Map([
  ['POST ' + PC_STAC_URL, 'stac'],
  ['POST ' + PC_STATS_URL, 'ndvi'],
  ['GET ' + SOILGRIDS_URL, 'soilgrids'],
  ['GET https://archive-api.open-meteo.com/v1/archive', 'era5'],
  ['GET https://climate-api.open-meteo.com/v1/climate', 'cmip6'],
  ['GET https://air-quality-api.open-meteo.com/v1/air-quality', 'cams'],
  ['GET https://api.open-meteo.com/v1/elevation', 'elevation'],
  ['GET ' + SATELLITE_WMS_URL, 'eox'],
  ['GET https://nominatim.openstreetmap.org/search', 'search'],
  ['GET https://nominatim.openstreetmap.org/reverse', 'reverse'],
]);

// Only public DNS names on port 443 are eligible. Match suffixes at label boundaries.
function bypass(host: string, list: string) {
  return list.toLowerCase().split(',').some(value => {
    const entry = value.trim().replace(/:443$/, '');
    if (entry === '*' || entry === host) return true;
    if (entry.startsWith('*.')) return host.endsWith(entry.slice(1));
    return entry.startsWith('.') && (host === entry.slice(1) || host.endsWith(entry));
  });
}

function proxyAgent(proxy: string, signal: AbortSignal) {
  // Earlier versions silently ignore proxyEnv. Never send a configured proxy request directly.
  const [major = 0, minor = 0] = versions.node.split('.').map(Number);
  if (!(major > 24 || major === 24 && minor >= 5 || major === 22 && minor >= 21)) {
    throw new Error('unsupported-runtime');
  }
  if (!/^https?:\/\//.test(proxy)) throw new Error('invalid-proxy');
  const options = { keepAlive: false, proxyEnv: { HTTPS_PROXY: proxy } };
  const agent = new https.Agent(options);
  // CONNECT sockets are not yet in agent.sockets. Agent.destroy() alone misses a stalled tunnel.
  const connect = agent.createConnection.bind(agent);
  agent.createConnection = (opts, callback) => {
    const socket = connect(opts, callback);
    if (socket) {
      // A proxy may reset the tunnel after the request has already failed; that late error must not end the process.
      socket.on('error', () => {});
      const close = () => { socket.destroy(); };
      signal.addEventListener('abort', close, { once: true });
      socket.once('close', () => signal.removeEventListener('abort', close));
    }
    return socket;
  };
  return agent;
}

// These providers return one small document or image. Finish the body inside the deadline,
// before reporting success or releasing the per-request agent. Bound even malformed responses.
const MAX_BYTES = 4 * 1024 * 1024;
async function complete(response: Response, signal: AbortSignal) {
  if (!response.body) return response;
  const reader = response.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) throw new Error('oversize');
      chunks.push(value);
    }
    signal.throwIfAborted();
    return new Response(Buffer.concat(chunks, total), response);
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

async function viaProxy(url: URL, method: string, headers: Headers, body: string | undefined, signal: AbortSignal, agent: https.Agent) {
  // Node's HTTPS client does not follow redirects or automatically decompress bodies.
  headers.set('accept-encoding', 'identity');
  let request: ClientRequest;
  const res = await new Promise<IncomingMessage>((resolve, reject) => {
    request = https.request(url, { method, headers: Object.fromEntries(headers), signal, agent }, resolve);
    const abort = () => {
      request.destroy();
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
    request.once('close', () => signal.removeEventListener('abort', abort));
    request.once('error', reject);
    request.end(body);
  });
  const cancel = () => {
    res.destroy();
    request.destroy();
  };
  signal.addEventListener('abort', cancel, { once: true });
  res.once('close', () => signal.removeEventListener('abort', cancel));
  try {
    signal.throwIfAborted();
    const status = res.statusCode;
    if (!status || status < 200 || status > 599) throw new Error('invalid-status');
    const incoming = new Headers();
    for (const [key, values] of Object.entries(res.headers)) {
      if (typeof values === 'string') incoming.set(key, values);
      else values?.forEach(value => incoming.append(key, value));
    }
    const empty = [204, 205, 304].includes(status);
    if (empty) res.destroy();
    return new Response(empty ? null : res, { status, headers: incoming });
  } catch (error) {
    cancel();
    throw error;
  }
}

/** Restricted fetch adapter for the public service factories. Never installed globally. */
export function publicDataTransport(env: NodeJS.ProcessEnv): typeof fetch {
  const proxy = env.NODE_USE_ENV_PROXY === undefined ? env.https_proxy || env.HTTPS_PROXY : undefined;
  const exceptions = env.no_proxy || env.NO_PROXY || '';
  return async (input, init = {}) => {
    // The service factories only pass URLs and string JSON bodies, never uploads or Request objects.
    if (typeof input !== 'string' && !(input instanceof URL)) throw new Error('Invalid public request');
    const url = new URL(input);
    const method = init.method ?? 'GET';
    const provider = providers.get(method + ' ' + url.origin + url.pathname);
    const headers = new Headers(init.headers);
    if (!provider || url.protocol !== 'https:' || url.username || url.password || url.hash ||
      (init.body != null && (method !== 'POST' || typeof init.body !== 'string')) ||
      [...headers.keys()].some(name => !['accept', 'content-type', 'user-agent'].includes(name))) {
      throw new Error('Invalid public request');
    }
    const signal = init.signal ?? AbortSignal.timeout(15_000);
    const started = performance.now();
    const scoped = proxy && !bypass(url.hostname, exceptions);
    let agent: https.Agent | undefined;
    let status = 0, category = 'connection', type = '-';
    try {
      signal.throwIfAborted();
      if (scoped) {
        category = 'proxy-config';
        agent = proxyAgent(proxy, signal);
        category = 'connection';
      }
      const response = agent
        ? await viaProxy(url, method, headers, init.body as string | undefined, signal, agent)
        : await fetch(url.href, { ...init, signal, redirect: 'manual' });
      status = response.status;
      const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
      type = mime && ['application/json', 'application/geo+json', 'image/jpeg', 'image/png'].includes(mime) ? mime : 'other';
      category = 'body';
      const result = await complete(response, signal);
      if (status === 206 || (response.ok && response.headers.has('content-range'))) throw new Error('partial');
      category = response.ok ? 'ok' : status >= 300 && status < 400 ? 'redirect' : 'http';
      return result;
    } catch (error) {
      if (signal.aborted) {
        category = signal.reason?.name === 'TimeoutError' ? 'timeout' : 'abort';
        throw signal.reason;
      }
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (category === 'connection' && typeof code === 'string' &&
        ['SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID'].includes(code)) category = 'tls';
      throw new Error('Public data request failed');
    } finally {
      agent?.destroy();
      console.warn(`[public-data] ${provider} HTTP ${status || '-'} ${Math.round(performance.now() - started)}ms ${type} ${scoped ? 'proxy' : 'fetch'} ${category}`);
    }
  };
}
