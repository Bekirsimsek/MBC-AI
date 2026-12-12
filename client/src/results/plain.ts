import { CORRIDOR_EXTRA_PEDESTRIAN_M, DRY_ARIDITY_INDEX, type Analysis, type ClimateSummary, type Goal, type PlantCandidate, type Scenario } from '@urban2053/shared';
import { displayValue } from './format';

/**
 * Plain-language text for the results screen. Every number comes from the server's analysis or a shared constant;
 * this file only turns them into sentences. Unknown values are left out of the sentence, never written as 0.
 */

const year = (date: string) => date.slice(0, 4);

/** What the climate data says about this place, in two to four everyday sentences. */
export function climateSentences(climate: ClimateSummary | null): string[] {
  if (!climate) return ['Bu yer için iklim verisi alınamadı; öneriler iklime göre süzülemedi.'];
  const out: string[] = [];
  if (climate.annual_precip_mm !== null) {
    out.push(`Yılda ortalama ${displayValue(climate.annual_precip_mm, 'mm')} yağış düşüyor${climate.summer_precip_mm !== null ? `; bunun ${displayValue(climate.summer_precip_mm, 'mm')} kadarı yaz aylarında` : ''}.`);
  }
  if (climate.hottest_month_mean_max_c !== null) {
    out.push(`En sıcak ayda gündüz sıcaklığı ortalama ${displayValue(climate.hottest_month_mean_max_c, '°C')}${climate.hot_days_over_30_per_year !== null ? `; yılda ortalama ${displayValue(climate.hot_days_over_30_per_year)} gün 30 °C'yi geçiyor` : ''}.`);
  }
  if (climate.abs_min_c !== null) {
    out.push(`${year(climate.period.start)}–${year(climate.period.end)} arasında görülen en soğuk değer ${displayValue(climate.abs_min_c, '°C')}.`);
  }
  return out;
}

/** What that means for planting: only statements the data supports. */
export function climateAdvice(climate: ClimateSummary | null, analysis: Pick<Analysis, 'mode' | 'params'>): string[] {
  if (!climate) return [];
  const out: string[] = [];
  if (climate.aridity_index !== null && climate.aridity_index < DRY_ARIDITY_INDEX) {
    out.push('Yağış, buharlaşan suyun yarısını bile karşılamıyor: bölge kurak sayılır, düzenli sulama gerekir.');
  } else if (climate.aridity_index !== null) {
    out.push('Yağış buharlaşmayı büyük ölçüde karşılıyor; yine de ilk yıllarda fidanlar sulanmalı.');
  }
  if (climate.abs_min_c !== null && climate.abs_min_c < 0) {
    const farming = analysis.params.land_use === 'agriculture' ? analysis.params.farming : null;
    out.push(farming === 'greenhouse'
      ? 'Kışın don oluyor: serada kış üretimi için ısıtma gerekebilir.'
      : farming === 'open_field'
        ? 'Kışın don oluyor: sebzeler don tehlikesi geçtikten sonra ekilmeli.'
        : 'Kışın don oluyor: önerilen bitkiler bu soğuğa göre seçildi.');
  }
  return out;
}

const SUN_TR = (light: PlantCandidate['light']) =>
  light.includes('shade') ? 'Gölgeye dayanır' : light.includes('part') ? 'Güneş veya yarı gölge' : light.includes('sun') ? 'Tam güneş ister' : null;
const WATER_TR = { low: 'Az su ister', medium: 'Orta düzeyde su ister', high: 'Bol su ister' } as const;
const CARE_TR = { low: 'Bakımı kolay', medium: 'Orta düzeyde bakım', high: 'Bakımı zahmetli' } as const;

/** Short, concrete facts for a plant card (from the sourced catalog record). */
export function plantFacts(plant: PlantCandidate): string[] {
  return [
    SUN_TR(plant.light),
    plant.water_need ? WATER_TR[plant.water_need] : null,
    plant.maintenance ? CARE_TR[plant.maintenance] : null,
    plant.native_tr === 'yes' ? "Türkiye'nin doğal bitkisi" : null,
  ].filter((item): item is string => item !== null);
}

/** The one thing to watch for this plant, or null. Only concrete concerns, not "data unknown". */
export function plantWarning(plant: PlantCandidate, analysis: Pick<Analysis, 'climate' | 'params'>): string | null {
  if (plant.water_need === 'high' && analysis.params.irrigation !== 'yes') {
    if (analysis.climate?.aridity_index != null && analysis.climate.aridity_index < DRY_ARIDITY_INDEX) return 'Bu iklimde sulama olmadan yetişmez.';
    return 'Düzenli sulama ister.';
  }
  return null;
}

/** Before-you-start list for a lot: at most four plain steps, each with its reason. */
export function startChecklist(analysis: Pick<Analysis, 'params'>): string[] {
  const { land_use, tree_kind, farming } = analysis.params;
  const permission = 'İzin: belediyeden veya arsa sahibinden onay alın.';
  if (land_use === 'agriculture') {
    return [
      'Toprak testi: arsanın eski kullanımı (yol kenarı, atölye, dolgu) toprağa kurşun gibi zararlı maddeler bırakmış olabilir; ekmeden önce test ettirin.',
      'Su: sebzeler düzenli sulama ister; yakında temiz bir su kaynağı olmalı.',
      ...(farming === 'greenhouse' ? ['Sera kurulumu: taşıyıcı yapı, örtü ve havalandırma planlanmalı; kurulum için izin gerekir.'] : []),
      permission,
    ];
  }
  if (land_use === 'trees') {
    return [
      'Yer altı hatları: kazmadan önce belediyeye su, elektrik ve doğalgaz hatlarının yerini sorun.',
      ...(tree_kind === 'fruit' ? ['Fidan: meyve fidanlarını bölgeye uygun anaçla, güvenilir bir fidanlıktan alın.'] : []),
      'Su: fidanlar ilk yıllarda düzenli sulanmalı.',
      permission,
    ];
  }
  return [];
}

/** What each street option means and offers, in everyday words. */
export const GOAL_STORY_TR: Record<Goal, { title: string; what: string }> = {
  balanced: { title: 'Dengeli', what: 'Yeşil alan ile yürüme rahatlığını birlikte gözetir: yürüme alanını biraz genişletir, kalan şeride ağaç ve bitki koyar.' },
  ecological: { title: 'Ekolojik (daha çok yeşil)', what: 'Kaldırımda yürüme alanı dışında kalan şeridin tamamını ağaç ve bitkiye verir. Gölge, serinlik ve yağmur suyunun toprağa sızması öne çıkar.' },
  social: { title: 'Sosyal (daha çok insan)', what: 'Yürüme alanını en çok genişleten seçenektir; kalan şeride oturma yerleri ve su geçiren zemin koyar. Yürüyenler, yaşlılar ve tekerlekli sandalye kullananlar için.' },
};

/** Concrete facts for one street option, from the scenario itself. */
export function scenarioFacts(scenario: Scenario): string[] {
  const extra = CORRIDOR_EXTRA_PEDESTRIAN_M[scenario.goal];
  const trees = scenario.allocations.find((a) => a.intervention_id === 'tree_planting')?.count;
  const seating = scenario.allocations.some((a) => a.intervention_id === 'seating');
  const paving = scenario.allocations.find((a) => a.intervention_id === 'permeable_paving')?.area_m2;
  return [
    extra > 0 ? `Yürüme alanı ${displayValue(extra * 100)} cm genişler.` : 'Yürüme alanı aynı kalır.',
    typeof trees === 'number' && trees > 0 ? `Yaklaşık ${trees} ağaç dikilebilir.` : null,
    scenario.metrics.planted_m2 > 0 ? `${displayValue(scenario.metrics.planted_m2, 'm²')} bitkili alan.` : null,
    paving ? `${displayValue(paving, 'm²')} su geçiren zemin.` : null,
    seating ? 'Oturma yerleri eklenir (sayısı sahada belirlenir).' : null,
  ].filter((item): item is string => item !== null);
}

/** Plain Turkish for a scenario check that failed, keyed by the engine's check name. */
const CHECK_PLAIN_TR: Record<string, string> = {
  'Aday alan var': 'Yeşillendirilebilecek boş yer kalmıyor.',
  'Toplam alan aday alanı aşmaz': 'Önerilenler alana sığmıyor.',
  'İzin gerektiren müdahale yalnız izinle': 'Bazı öneriler belediye izni gerektiriyor.',
  'Alan iki kez sayılmaz': 'Aynı yer iki öneriye birden verilmiş.',
  'Korunan alan ve yaya geçişi müdahaleye verilmez': 'Öneriler dokunulmayacak yerlere veya yürüme yoluna taşıyor.',
  'Her müdahale 0 veya minimum alanın üstünde': 'Alan, önerilerin istediği en küçük ölçüden küçük.',
  'Alan minimum alanın üstünde': 'Alan, önerilerin istediği en küçük ölçüden küçük.',
  'Yaya geçişi ve tampon korunur': 'Yayaların rahat yürüyeceği genişlik kalmıyor.',
  'Müdahaleler minimum genişliği sağlar': 'Kaldırımda bitki için yeterli genişlik kalmıyor.',
};

/** Why a scenario cannot be applied, in words a resident understands; duplicates removed. */
export function plainReasons(reasons: string[]): string[] {
  const out = reasons.map((reason) => {
    const name = Object.keys(CHECK_PLAIN_TR).find((key) => reason.startsWith(`${key}:`));
    if (name) return CHECK_PLAIN_TR[name]!;
    return reason
      .replace(/Aday şerit/g, 'Yeşil şerit').replace(/aday şerit/g, 'yeşil şerit')
      .replace(/Aday alan/g, 'Kullanılabilir alan').replace(/aday alan/g, 'kullanılabilir alan')
      .replace('Bu kesitte yaya geçişini ve tamponu koruyarak bitkilendirme alanı yok.', 'Bina önü payı ve engelsiz yürüme alanı ayrıldıktan sonra bitkiye yer kalmıyor.')
      .replace(/Korunan alan/g, 'Dokunulmayacak alan').replace(/sahayı/g, 'alanı').replace(/sahanın/g, 'alanın');
  });
  return [...new Set(out)];
}

/** Measurement notes in plain words: the engine's "upper bound" note becomes what the widest part would allow. */
export function plainNote(note: string, unit: string, value: number | null = null): string | null {
  const upper = /^Üst sınır \(en geniş ölçüyle\): ([\d,.]+) m; senaryoda kullanılmaz$/.exec(note);
  if (upper && (value === null || Number(upper[1]!.replace(',', '.')) <= value + 1e-9)) return null;
  if (upper && unit === 'm2') return null;
  if (upper) return `Kaldırımın en geniş yerinde bu genişlik ${upper[1]} m olur; güvenli tarafta kalmak için en dar yer kullanıldı.`;
  return note;
}
