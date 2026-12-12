import type { DesignParams, Measurement } from '@urban2053/shared';

const m = (v: number): string => String(Math.round(v * 100) / 100).replace('.', ',');

/**
 * Plain explanation when no green strip fits on the sidewalk: the walkway and safety margin already take the
 * whole width. Null when a strip fits or the width is unknown.
 */
export function stripZeroExplanation(measurements: Measurement[], params: Pick<DesignParams, 'pedestrian_clear_m' | 'buffer_m'>): string[] | null {
  const value = (key: Measurement['key']) => measurements.find((x) => x.key === key)?.value ?? null;
  const strip = value('candidate_strip_width');
  const narrow = value('sidewalk_width_min');
  if (strip === null || strip > 0 || narrow === null) return null;
  const need = params.pedestrian_clear_m + params.buffer_m;
  return [
    `Kaldırımın en dar yeri ${m(narrow)} m. Yayaların rahat yürümesi için ${m(params.pedestrian_clear_m)} m ve yol tarafında ${m(params.buffer_m)} m güvenlik payı bırakılıyor; bu toplam ${m(need)} m eder.`,
    `Kaldırım bu toplamdan ${m(Math.max(0, need - narrow))} m dar olduğu için ağaç veya bitki şeridine yer kalmıyor; bu yüzden yeşile ayrılabilecek genişlik ve kullanılabilir alan 0 çıkıyor.`,
    'Ne yapabilirsiniz: kaldırımın daha geniş bir bölümünü ölçün, Tercihler adımında yürüme genişliğini düşürün (dar sokaklarda ör. 1,5 m) ya da ağaç yerine cephe veya saksı yeşillendirmesi gibi kaldırımı daraltmayan çözümleri yerinde değerlendirin.',
  ];
}
