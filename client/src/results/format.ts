import type { Measurement, PlantCandidate } from '@urban2053/shared';

/** Display only. Unknown (null/undefined/NaN) is shown as "Bilinmiyor", never 0. */
export function displayValue(value: number | null | undefined, unit = ''): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Bilinmiyor';
  return `${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(value)}${unit ? ` ${unit}` : ''}`;
}

export const UNIT_TR: Record<Measurement['unit'], string> = { m: 'm', m2: 'm²' };

/** Short Turkish names for catalog intervention ids (names follow server/data/catalog/interventions.json). */
export const INTERVENTION_LABEL_TR: Record<string, string> = {
  planting: 'Bitkilendirme',
  tree_planting: 'Ağaçlandırma',
  permeable_paving: 'Geçirgen zemin kaplaması',
  rain_garden: 'Yağmur bahçesi',
  shade_structure: 'Gölgelik / pergola',
  accessible_walkway: 'Engelsiz yürüyüş yolu',
  seating: 'Oturma alanı',
  bike_parking: 'Bisiklet parkı',
  urban_agriculture: 'Kent tarımı (bostan, sebze bahçesi)',
};

export function interventionLabel(id: string): string {
  return INTERVENTION_LABEL_TR[id] ?? id;
}

export const FIT_TR: Record<PlantCandidate['fit'], string> = {
  suitable: 'Uygun',
  conditional: 'Kontrol edin',
  excluded: 'Hariç',
};
