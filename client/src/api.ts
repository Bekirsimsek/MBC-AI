export type HealthResponse = {
  ok: boolean;
  ai_mode?: 'live' | 'mock' | 'off';
  satellite_configured?: boolean;
  satellite_tile_url?: string;
  satellite_attribution?: string;
  satellite_max_native_zoom?: number | null;
  /** Proposed optional P2 extension; only origin-restricted public MapTiler URLs belong here. */
  maptiler?: {
    satellite?: { tilejson_url: string; tile_size: 256 | 512 };
    hybrid?: { tilejson_url: string; tile_size: 256 | 512 };
  };
};

import type { CityPlan, CityProfile, LandScan, NdviSummary, ScanBBox, SoilSummary } from '@urban2053/shared';
import type { DemoSummary, EarthFactsRequest, EarthFactsResult, SatelliteRequest, SatelliteResult, Advice, AdviceRequest, Analysis, LineString, MapStreetFacts, RoadWidthEstimate, DesignParams, PlantRecord, StreetUse, FieldMeasurement, Goal, Location, Measurement, PhotoAnalysis, SiteGeometry, UserCorrections } from '@urban2053/shared';

export type GeocodeResult = Pick<Location, 'label' | 'lat' | 'lon'>;

export function getSatelliteLayerConfig(health: HealthResponse) {
  if (health.satellite_configured !== true || !health.satellite_tile_url) return null;
  return { tileUrl: health.satellite_tile_url, attribution: health.satellite_attribution ?? '', maxNativeZoom: health.satellite_max_native_zoom ?? undefined };
}

/** Message for a response that is not JSON: a 5xx from the dev proxy means the API server is not running. */
export function invalidResponseMessage(status: number): string {
  return status >= 500
    ? 'Sunucuya ulaşılamadı: API sunucusu (3001 portu) çalışmıyor veya başlarken hata verdi. Terminalde [server] satırlarını kontrol edip "npm run dev" ile yeniden başlatın.'
    : 'Sunucudan geçerli bir yanıt alınamadı.';
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = signal ? await fetch(url, { signal }) : await fetch(url);
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Lütfen sunucunun çalıştığını kontrol edip tekrar deneyin.');
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error(invalidResponseMessage(response.status));
  }

  if (!response.ok) {
    const errorBody = body as { error?: { message_tr?: string } };
    const message = errorBody.error?.message_tr;
    throw new Error(message || 'İstek başarısız oldu.');
  }
  return body as T;
}

async function sendJson<T>(url: string, method: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Lütfen sunucunun çalıştığını kontrol edip tekrar deneyin.');
  }
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new Error(invalidResponseMessage(response.status)); }
  if (!response.ok) {
    const errorBody = payload as { error?: { message_tr?: string } };
    throw new Error(errorBody.error?.message_tr || 'İstek başarısız oldu.');
  }
  return payload as T;
}

export function getHealth(signal?: AbortSignal, origin = ''): Promise<HealthResponse> {
  return getJson<HealthResponse>(origin + '/api/health', signal);
}

/** Read metadata, not tiles. Never forward credentials to an arbitrary host or log URLs/errors. */
export async function getMapTilerTileJson(url: string): Promise<unknown> {
  const parsed = new URL(url);
  if (parsed.origin !== 'https://api.maptiler.com' || parsed.username || parsed.password ||
      !/^\/(tiles\/satellite-v\d+|maps\/hybrid(?:-v\d+)?)\/(?:256\/)?tiles\.json$/.test(parsed.pathname)) {
    throw new Error('MapTiler yapılandırması geçersiz.');
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(5000), credentials: 'omit' });
  if (!response.ok) throw new Error('MapTiler katmanına erişilemiyor.');
  return response.json();
}

export function geocode(query: string): Promise<GeocodeResult[]> {
  return getJson<GeocodeResult[]>(`/api/geocode?q=${encodeURIComponent(query)}`);
}

/** Short place name for a picked point, or null when the server cannot name it. */
export async function reverseGeocode(lat: number, lon: number, detail: 'place' | 'street' = 'place'): Promise<string | null> {
  try {
    const result = await getJson<{ label: string }>(`/api/geocode/reverse?lat=${lat}&lon=${lon}${detail === 'street' ? '&detail=street' : ''}`);
    return typeof result.label === 'string' ? result.label : null;
  } catch { return null; }
}

/** Sourced plant catalog, used on the lot flow to check the site before the options are asked. */
export function getPlantCatalog(): Promise<PlantRecord[]> {
  return getJson<PlantRecord[]>('/api/catalog/plants');
}

export type StreetInfo = { label: string | null; street_use: StreetUse | null; street_use_evidence: string | null };

/** Street name and a guess of the street's use for one clicked point; null when the server cannot tell. Never throws. */
export async function streetInfo(lat: number, lon: number): Promise<StreetInfo | null> {
  try {
    return await getJson<StreetInfo>(`/api/geocode/reverse?lat=${lat}&lon=${lon}&detail=street`);
  } catch { return null; }
}

export type StreetWidths = { road: RoadWidthEstimate | null; street: MapStreetFacts };

/** Road and sidewalk widths read from OpenStreetMap along the drawn street line; the error message is shown as is. */
export async function estimateStreetWidths(street: LineString): Promise<{ ok: true; value: StreetWidths } | { ok: false; message: string }> {
  try { return { ok: true, value: await sendJson<StreetWidths>('/api/map/road-width', 'POST', { street }) }; }
  catch (error) { return { ok: false, message: error instanceof Error ? error.message : 'Harita verisi alınamadı.' }; }
}

/** Street commentary for the results screen; the server falls back to labelled rules, so only a network error is null. */
export async function getAdvice(id: string, request: AdviceRequest): Promise<Advice | null> {
  try { return await sendJson<Advice>(`/api/analyses/${encodeURIComponent(id)}/advice`, 'POST', request); }
  catch { return null; }
}

export function createAnalysis(input: Pick<Analysis, 'location' | 'mode' | 'goal'>): Promise<Analysis> {
  return sendJson<Analysis>('/api/analyses', 'POST', input);
}

/** A saved demo read from the local server's disk; no outside service is called. */
export async function getDemo(name: string): Promise<Analysis> {
  const analysis = await getJson<Analysis>(`/api/demo/${encodeURIComponent(name)}`);
  // Never show a non-demo record under the demo badge.
  if (analysis.is_demo !== true) throw new Error('Bu kayıt bir demo değil.');
  return analysis;
}

/** Demos saved on this computer's server (local files only). */
export function listDemos(): Promise<DemoSummary[]> {
  return getJson<DemoSummary[]>('/api/demo');
}

/** Saves the current live analysis as a labelled demo snapshot on this computer's server. */
export function saveAsDemo(id: string, name: string): Promise<Analysis> {
  return sendJson<Analysis>(`/api/analyses/${encodeURIComponent(id)}/demo/${encodeURIComponent(name)}`, 'POST', {});
}

export function getAnalysis(id: string): Promise<Analysis> {
  return getJson<Analysis>(`/api/analyses/${encodeURIComponent(id)}`);
}

export async function uploadPhoto(id: string, file: Blob): Promise<PhotoAnalysis> {
  let response: Response;
  const form = new FormData();
  form.append('photo', file, 'urban2053.jpg');
  try { response = await fetch(`/api/analyses/${encodeURIComponent(id)}/photo`, { method: 'POST', body: form }); }
  catch { throw new Error('Sunucuya ulaşılamadı. Lütfen sunucunun çalıştığını kontrol edip tekrar deneyin.'); }
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new Error(invalidResponseMessage(response.status)); }
  if (!response.ok) {
    const errorBody = payload as { error?: { message_tr?: string } };
    throw new Error(errorBody.error?.message_tr || 'Fotoğraf yüklenemedi.');
  }
  return payload as PhotoAnalysis;
}

export function updateObservations(id: string, corrections: Partial<UserCorrections>): Promise<Analysis> {
  return sendJson<Analysis>(`/api/analyses/${encodeURIComponent(id)}/observations`, 'PATCH', corrections);
}

/** Starts the climate lookup; the server keeps scenarios and recomputes them when climate arrives late. */
export function requestClimate(id: string): Promise<Analysis['climate']> {
  return sendJson<Analysis['climate']>(`/api/analyses/${encodeURIComponent(id)}/climate`, 'POST', {});
}

export type ScenarioResponse = Pick<Analysis, 'plant_candidates' | 'scenarios'>;
export function saveScenarios(id: string, goal: Goal, params: DesignParams): Promise<ScenarioResponse> {
  return sendJson<ScenarioResponse>(`/api/analyses/${encodeURIComponent(id)}/scenarios`, 'POST', { goal, params });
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
    throw new Error(invalidResponseMessage(response.status));
  }
  if (!response.ok) {
    const errorBody = body as { error?: { message_tr?: string } };
    throw new Error(errorBody.error?.message_tr || 'Geometri kaydedilemedi.');
  }
  return body as GeometryUpdateResponse;
}

/** Uygun arazi taraması: one scan of a drawn rectangle (map, elevation and climate are fetched by the server). */
export type LandScanAnswer = { scan: LandScan; warnings: string[]; ndvi?: NdviSummary | null; soil?: SoilSummary | null };
export function requestLandScan(bbox: ScanBBox): Promise<LandScanAnswer> {
  return sendJson<LandScanAnswer>('/api/land-scan', 'POST', { bbox });
}

/** Sentinel-2 view of the drawn lot and, when an AI key is set, the model's land-cover reading (user-triggered, one request). */
export function getEarthFacts(request: EarthFactsRequest): Promise<EarthFactsResult> {
  return sendJson<EarthFactsResult>('/api/satellite/earth', 'POST', request);
}

export function checkSatellite(request: SatelliteRequest): Promise<SatelliteResult> {
  return sendJson<SatelliteResult>('/api/satellite', 'POST', request);
}

export type CityListItem = { id: string; name_tr: string; fetched_at: string };
/** Cities with cached open data for the city report. */
export function getCities(): Promise<CityListItem[]> {
  return getJson<CityListItem[]>('/api/cities');
}
export function getCityProfile(id: string): Promise<CityProfile> {
  return getJson<CityProfile>(`/api/cities/${encodeURIComponent(id)}`);
}
/** 2053 plan; the server falls back to labelled rules, so this throws only on a network or server error. */
export function getCityPlan(id: string): Promise<CityPlan> {
  return sendJson<CityPlan>(`/api/cities/${encodeURIComponent(id)}/plan`, 'POST', {});
}
