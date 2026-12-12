export type HealthResponse = {
  ok: boolean;
  satellite_configured?: boolean;
  satellite_tile_url?: string;
  satellite_attribution?: string;
};

import type { DesignParams, FieldMeasurement, Location, Measurement, SiteGeometry } from '@urban2053/shared';

export type GeocodeResult = Pick<Location, 'label' | 'lat' | 'lon'>;

export function getSatelliteLayerConfig(health: HealthResponse) {
  if (health.satellite_configured !== true || !health.satellite_tile_url) return null;
  return { tileUrl: health.satellite_tile_url, attribution: health.satellite_attribution ?? '' };
}

async function getJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Lütfen sunucunun çalıştığını kontrol edip tekrar deneyin.');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error('Sunucudan geçerli bir yanıt alınamadı.');
  }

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

export type GeometryUpdate = {
  geometry: SiteGeometry;
  params: DesignParams;
  field_measurements: FieldMeasurement[];
};

export type GeometryUpdateResponse = { measurements: Measurement[]; warnings: string[] };

export async function saveGeometry(analysisId: string, update: GeometryUpdate): Promise<GeometryUpdateResponse> {
  let response: Response;
  try {
    response = await fetch(`/api/analyses/${encodeURIComponent(analysisId)}/geometry`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(update),
    });
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Lütfen sunucunun çalıştığını kontrol edip tekrar deneyin.');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error('Sunucudan geçerli bir yanıt alınamadı.');
  }
  if (!response.ok) {
    const errorBody = body as { error?: { message_tr?: string } };
    throw new Error(errorBody.error?.message_tr || 'Geometri kaydedilemedi.');
  }
  return body as GeometryUpdateResponse;
}
