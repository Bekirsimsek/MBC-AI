export type HealthResponse = {
  ok: boolean;
  satellite_configured?: boolean;
  satellite_tile_url?: string;
  satellite_attribution?: string;
};

export type GeocodeResult = { label: string; lat: number; lon: number };

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const body = (await response.json()) as unknown;
  if (!response.ok) {
    const errorBody = body as { error?: { message_tr?: string } };
    const message = errorBody.error?.message_tr;
    throw new Error(message || 'İstek başarısız oldu.');
  }
  return body as T;
}

export function getHealth(): Promise<HealthResponse> {
  return getJson<HealthResponse>('/api/health');
}

export function geocode(query: string): Promise<GeocodeResult[]> {
  return getJson<GeocodeResult[]>(`/api/geocode?q=${encodeURIComponent(query)}`);
}
