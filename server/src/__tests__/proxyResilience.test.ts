import net from 'node:net';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { publicDataTransport } from '../services/publicDataTransport.js';
import { publicOverpassPost } from '../services/overpassTransport.js';
import { SOILGRIDS_URL } from '../services/earthData.js';

// A proxy that refuses CONNECT and then resets the TCP connection, as a filtering network proxy can.
async function resettingProxy() {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.once('data', () => {
      socket.write('HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n');
      setTimeout(() => socket.resetAndDestroy(), 5);
    });
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  return { url, close: () => { for (const s of sockets) s.destroy(); server.close(); } };
}

let cleanup: (() => void) | undefined;
afterEach(() => { cleanup?.(); cleanup = undefined; });

const supported = (() => {
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
  return major > 24 || (major === 24 && minor >= 5) || (major === 22 && minor >= 21);
})();

it.runIf(supported)('a proxy that resets the connection fails the request instead of crashing the server', async () => {
  const proxy = await resettingProxy();
  cleanup = proxy.close;
  const uncaught: unknown[] = [];
  const onError = (e: unknown) => uncaught.push(e);
  process.on('uncaughtException', onError);
  try {
    const send = publicDataTransport({ HTTPS_PROXY: proxy.url });
    for (let i = 0; i < 3; i++) await expect(send(SOILGRIDS_URL, { signal: AbortSignal.timeout(3000) })).rejects.toThrow();
    const post = publicOverpassPost({ HTTPS_PROXY: proxy.url });
    await expect(post('https://overpass-api.de/api/interpreter', { method: 'POST', headers: {}, body: 'data=x', signal: AbortSignal.timeout(3000) })).rejects.toThrow();
    // Late socket errors arrive after the request has already failed.
    await new Promise((r) => setTimeout(r, 300));
    expect(uncaught).toEqual([]);
  } finally { process.off('uncaughtException', onError); }
});
