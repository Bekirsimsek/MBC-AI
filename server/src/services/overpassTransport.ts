import https from 'node:https';

type PostOptions = { method: 'POST'; redirect?: 'error'; headers: Record<string, string>; body: string; signal: AbortSignal };
export type OverpassPost = (target: string, init: PostOptions) => Promise<Response>;

/**
 * Node fetch ignores HTTPS_PROXY unless the process opts in. Use Node's proxyEnv
 * support (22.21+ / 24.5+) for public Overpass queries only, without changing the
 * global dispatcher used for AI, photos or private endpoints.
 */
export function publicOverpassPost(env: NodeJS.ProcessEnv): OverpassPost {
  if (!(env.https_proxy || env.HTTPS_PROXY) || env.NODE_USE_ENV_PROXY !== undefined) return fetch;
  const proxyEnv = {
    https_proxy: env.https_proxy, HTTPS_PROXY: env.HTTPS_PROXY,
    no_proxy: env.no_proxy, NO_PROXY: env.NO_PROXY,
  };
  return (target, { method, headers, body, signal }) => new Promise<Response>((resolve, reject) => {
    // Older Node versions ignore proxyEnv and keep their direct connection.
    const agentOptions = { keepAlive: false, proxyEnv };
    const agent = new https.Agent(agentOptions);
    // A proxy may reset the tunnel after the request has already failed; that late error must not end the process.
    const connect = agent.createConnection.bind(agent);
    agent.createConnection = (opts, callback) => {
      const socket = connect(opts, callback);
      socket?.on('error', () => {});
      return socket;
    };
    const request = https.request(target, { method, headers, signal, agent }, res => {
      const status = res.statusCode && res.statusCode >= 200 && res.statusCode <= 599 ? res.statusCode : 502;
      if (status >= 300 || status === 204 || status === 205) {
        res.destroy();
        resolve(new Response(null, { status }));
        return;
      }
      resolve(new Response(res, {
        status, headers: {
          'content-type': res.headers['content-type'] ?? '',
          ...(res.headers['content-range'] ? { 'content-range': res.headers['content-range'] } : {}),
        },
      }));
    });
    request.on('error', reject);
    request.end(body);
  });
}
