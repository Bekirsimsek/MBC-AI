import type { Measurement } from '@urban2053/shared';

export const MEASUREMENT_LABEL_TR: Record<Measurement['key'], string> = {
  site_area: 'Çizilen alan',
  protected_area: 'Dokunulmayacak alan',
  candidate_area: 'Kullanılabilir alan',
  corridor_length: 'Sokak uzunluğu',
  effective_length: 'Engeller dışındaki uzunluk',
  sidewalk_width_min: 'En dar kaldırım genişliği',
  sidewalk_width_max: 'En geniş kaldırım genişliği',
  candidate_strip_width: 'Yeşile ayrılabilecek şerit genişliği',
  road_width: 'Yol genişliği (binadan binaya)',
};

const UNIT_TR: Record<Measurement['unit'], string> = { m: 'm', m2: 'm²' };

/** How a value was found, in plain words (never library or projection names). */
export const HOW_FOUND_TR: Record<Measurement['method'], string> = {
  field: 'sizin ölçtüğünüz',
  map: 'haritadan',
  photo_calibrated: 'fotoğraftan',
  ai_observation: 'fotoğraftan tahmin, düşük güven',
};

/** Display only: the value itself comes from shared; null is shown as "bilinmiyor", never 0. */
export function formatMeasurement(measurement: Measurement): string {
  if (measurement.value === null) return 'bilinmiyor';
  return `${measurement.value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${UNIT_TR[measurement.unit]}`;
}
