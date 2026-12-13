/** Only expose a dedicated browser key. Account access and pixel sizes must be checked before setup. */
export function publicMapTilerConfig(env: NodeJS.ProcessEnv) {
  const key = env.MAPTILER_API_KEY?.trim();
  if (!key || !/^[A-Za-z0-9_-]+$/.test(key)) return;
  if ([env.GEMINI_API_KEY, env.GROQ_API_KEY, env.SATELLITE_API_KEY].some(secret => secret?.trim() === key)) return;

  function layer(kind: 'satellite' | 'hybrid', id?: string, size?: string) {
    const satellite = kind === 'satellite';
    const allowed = satellite ? /^satellite-v\d+$/ : /^hybrid(?:-v\d+)?$/;
    if (!id || !allowed.test(id) || (size !== '256' && size !== '512')) return;

    // Only the rendered Maps API takes the 256 path segment. Raw Tiles keep their native size.
    const path = satellite ? `tiles/${id}` : `maps/${id}${size === '256' ? '/256' : ''}`;
    return { tilejson_url: `https://api.maptiler.com/${path}/tiles.json?key=${key}`, tile_size: size === '256' ? 256 : 512 } as const;
  }

  const satellite = layer('satellite', env.MAPTILER_SATELLITE_ID?.trim(), env.MAPTILER_SATELLITE_TILE_SIZE?.trim());
  const hybrid = layer('hybrid', env.MAPTILER_HYBRID_ID?.trim(), env.MAPTILER_HYBRID_TILE_SIZE?.trim());
  if (satellite || hybrid) return { satellite, hybrid };
}
