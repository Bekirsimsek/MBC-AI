import type { Measurement } from '@urban2053/shared';

export const MEASUREMENT_LABEL_TR: Record<Measurement['key'], string> = {
  site_area: 'Saha alanı',
  protected_area: 'Korunan alan',
  candidate_area: 'Aday alan',
  corridor_length: 'Koridor uzunluğu',
  effective_length: 'Etkin uzunluk (engeller hariç)',
  sidewalk_width_min: 'En dar kaldırım genişliği',
  sidewalk_width_max: 'En geniş kaldırım genişliği',
  candidate_strip_width: 'Aday şerit genişliği',
};

const UNIT_TR: Record<Measurement['unit'], string> = { m: 'm', m2: 'm²' };

/** Display only: the value itself comes from shared; null is shown as "bilinmiyor", never 0. */
export function formatMeasurement(measurement: Measurement): string {
  if (measurement.value === null) return 'bilinmiyor';
  return `${measurement.value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ${UNIT_TR[measurement.unit]}`;
}
