import type { Analysis, PlantCandidate } from './schemas.js';
import { freeSegments, plantingCount } from './geometry.js';
import { assessSidewalk, treeClearanceM, TREE_STRIP_MIN_M, type SidewalkAssessment } from './sidewalkStandard.js';
import { recommendedScenario } from './alternatives.js';
import { assessBikeLane } from './bikeLane.js';
import { GOAL_TR } from './scenarios.js';

/**
 * "Tasarım kararları": seven questions a street design must answer, each from the engines, the map, the photo and the
 * regulation. Every answer names its sources; when data is missing the answer says which input unlocks it.
 * No number is produced here that the engines do not already support (AGENTS.md §5.3–5.4).
 */
export type DecisionId = 'side' | 'green_area' | 'trees' | 'existing_trees' | 'bike' | 'priority' | 'ai_effect';
export interface DesignDecision {
  id: DecisionId;
  question: string;
  /** Short answer; for missing data, what can be said without it. */
  answer: string;
  detail: string[];
  sources: string[];
  /** answered: from data; partial: a rule or a renewal scenario stands in for a missing measurement; missing: needs input. */
  status: 'answered' | 'partial' | 'missing';
  /** Which input would complete the answer. */
  unlock: string | null;
}

const fmt = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');
/** Same rounding as the comparison table (two decimals), so the same area reads the same everywhere. */
const fmt2 = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
const lower = (s: string) => s.toLocaleLowerCase('tr').replace(/\.$/, '');
const REG = 'Kaldırım yönetmeliği (RG 7.11.2023)';
const SIDEWALK_UNLOCK = 'Çizim adımında bugünkü kaldırım genişliğini yazın veya fotoğraf yükleyin.';
const PHOTO_UNLOCK = 'Fotoğraf adımında sokağın fotoğrafını yükleyin.';

function value(analysis: Analysis, key: string): number | null {
  return analysis.measurements.find((m) => m.key === key)?.value ?? null;
}
function widthSource(analysis: Analysis): string {
  const m = analysis.measurements.find((x) => x.key === 'sidewalk_width_min');
  if (!m || m.value === null) return 'kaldırım ölçülmedi';
  if (m.method === 'field') return 'sizin yazdığınız kaldırım genişliği';
  if (m.method === 'ai_observation') return 'fotoğraftan kaldırım tahmini (düşük güven)';
  return m.source.startsWith('Harita çizimi') ? 'haritada çizdiğiniz kaldırım' : 'haritadan kaldırım tahmini';
}

/** Compass bearing of the street (start to end), 0–180°, from the drawn line. */
export function streetBearingDeg(analysis: Analysis): number | null {
  const site = analysis.geometry?.site;
  if (!site || site.type !== 'LineString' || site.coordinates.length < 2) return null;
  const [a, b] = [site.coordinates[0]!, site.coordinates[site.coordinates.length - 1]!];
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  const dx = (b[0] - a[0]) * k;
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return null;
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return ((deg % 180) + 180) % 180;
}

/** The sidewalk in the sun, in Türkiye (northern hemisphere): buildings shade the sidewalk on their own (sun) side. */
function sunnySide(bearing: number): { side: string; why: string } {
  if (bearing >= 60 && bearing < 120) return { side: 'kuzey taraftaki kaldırım', why: 'Sokak doğu–batı yönünde. Güney taraftaki binalar kendi önlerindeki kaldırımı gölgeler; kuzey taraftaki kaldırım gün boyu güneş alır.' };
  if (bearing < 30 || bearing >= 150) return { side: 'doğu taraftaki kaldırım', why: 'Sokak kuzey–güney yönünde. Öğleden sonraki sıcak güneşte batı taraf bina gölgesinde kalır, doğu taraftaki kaldırım güneşte kalır.' };
  if (bearing >= 30 && bearing < 60) return { side: 'kuzeybatı taraftaki kaldırım', why: 'Sokak kuzeydoğu–güneybatı yönünde. Öğle güneşinde güneydoğu taraf bina gölgesinde kalır, kuzeybatı taraf güneşte kalır.' };
  return { side: 'kuzeydoğu taraftaki kaldırım', why: 'Sokak kuzeybatı–güneydoğu yönünde. Öğle ve öğleden sonra güneybatı taraf bina gölgesinde kalır, kuzeydoğu taraf güneşte kalır.' };
}

function sideDecision(analysis: Analysis, s: SidewalkAssessment): DesignDecision {
  const q = 'Sokağın hangi tarafı yeşillendirilmeli?';
  const bearing = streetBearingDeg(analysis);
  const zones = analysis.photo?.status === 'ok' && analysis.photo.model !== 'mock'
    ? analysis.photo.candidate_zones.map((z) => z.location_hint || z.description).filter(Boolean) : [];
  const zoneLine = zones.length ? [`Fotoğrafta yeşillendirmeye uygun görülen yerler: ${zones.join('; ')}.`] : [];
  if (s.planting === 'none') {
    const later = bearing !== null ? [`Kaldırım genişletildiğinde ağaçlar önce ${sunnySide(bearing).side}a dikilmeli.`] : [];
    return { id: 'side', question: q, answer: 'Çizilen kaldırım bitkilendirilemez; önce kaldırımın genişletilmesi gerekir.', detail: later,
      sources: [REG, widthSource(analysis)], status: 'answered', unlock: null };
  }
  if (bearing === null) return { id: 'side', question: q, answer: 'Sokak çizgisi olmadan belirlenemez.', detail: [], sources: [], status: 'missing', unlock: 'Haritada sokak boyunca çizgi çizin.' };
  const sun = sunnySide(bearing);
  return {
    id: 'side', question: q,
    answer: `Ağaçları önce ${sun.side}a dikin.`,
    detail: [sun.why, 'Güneşteki tarafa dikilen ağaç yayaya en çok gölgeyi verir ve büyümek için yeterli ışık alır. Gölgedeki tarafa gölgeye dayanıklı alçak bitkiler uygundur.', ...zoneLine,
      'İki kaldırımın genişliği ayrı ölçülmedi; güneşteki taraf ağaç için darsa daha geniş olan tarafı seçin.'],
    sources: ['Sokak çizgisinin yönü ve güneşin konumu (kural)', ...(zones.length ? ['fotoğraf gözlemi'] : [])],
    status: 'partial', unlock: 'İki kaldırımı karşılaştırmak için Gelişmiş bölümünde her iki tarafı ayrı ölçün.',
  };
}

function greenAreaDecision(analysis: Analysis, s: SidewalkAssessment): DesignDecision {
  const q = 'Kaç metrekare yeşil alan oluşturulabilir?';
  const length = value(analysis, 'effective_length');
  if (length === null) return { id: 'green_area', question: q, answer: 'Sokak uzunluğu bilinmiyor.', detail: [], sources: [], status: 'missing', unlock: 'Haritada sokak boyunca çizgi çizin.' };
  if (s.planting === null) {
    const area = TREE_STRIP_MIN_M * length;
    return { id: 'green_area', question: q, answer: `Bugünkü kaldırım bilinmiyor. Kaldırım yönetmeliğe göre ağaçlı yenilenirse yaklaşık ${fmt(area)} m² yeşil şerit olur.`,
      detail: [`${fmt(TREE_STRIP_MIN_M)} m toprak şerit × ${fmt(length)} m sokak (engeller hariç), bir kaldırım boyunca. Karşı kaldırım da yenilenirse iki katı.`],
      sources: [REG + ', md. 8 (en az 1 m toprak şerit)', 'haritadaki sokak uzunluğu'], status: 'partial', unlock: SIDEWALK_UNLOCK };
  }
  const strip = s.planting === 'none' ? 0 : s.planting_strip_m ?? 0;
  const area = strip * length;
  // Same number as the comparison and the plan: the recommended alternative, with the largest one beside it.
  const rec = s.planting === 'none' ? null : recommendedScenario(analysis);
  const valid = analysis.scenarios.filter((x) => x.valid);
  if (rec?.valid && valid.length > 0) {
    const max = valid.reduce((m, x) => (x.metrics.planted_m2 > m.metrics.planted_m2 ? x : m));
    const same = Math.abs(max.metrics.planted_m2 - rec.metrics.planted_m2) < 0.05;
    return { id: 'green_area', question: q,
      answer: `Yaklaşık ${fmt2(rec.metrics.planted_m2)} m² (önerilen ${GOAL_TR[rec.goal].toLocaleLowerCase('tr')} seçenek, bir kaldırım boyunca)${same ? '' : `; en fazla ${fmt2(max.metrics.planted_m2)} m² (${GOAL_TR[max.goal].toLocaleLowerCase('tr')} seçenek)`}.`,
      detail: [`Bugünkü kaldırımda yol tarafında ${fmt(strip)} m şerit kalıyor; seçenekler bu şeridin ne kadarını bitkiye, ne kadarını yürüme alanına veya su geçiren kaplamaya verdiğiyle ayrılır.`],
      sources: [widthSource(analysis), REG + ', md. 5', 'senaryo motoru'], status: 'answered', unlock: null };
  }
  return { id: 'green_area', question: q,
    answer: s.planting === 'none' ? 'Bugünkü kaldırımda yeşil alan yok: yürüme alanı korunduğunda bitki şeridi kalmıyor.' : `Yaklaşık ${fmt(area)} m² (bir kaldırım boyunca).`,
    detail: s.planting === 'none' ? [] : [`${fmt(strip)} m yeşil şerit × ${fmt(length)} m sokak (engeller hariç). Yürüme alanı ve bina önü payı yönetmeliğe göre ayrıldıktan sonra kalan şerit.`],
    sources: [widthSource(analysis), REG + ', md. 5', 'haritadaki sokak uzunluğu'], status: 'answered', unlock: null };
}

export function biggestTreeFitting(plants: PlantCandidate[], strip: number): PlantCandidate | null {
  return plants
    .filter((p) => p.type === 'tree' && p.fit !== 'excluded' && p.edible !== 'yes' && p.min_strip_width_m !== null && p.min_strip_width_m <= strip + 1e-9 && p.spacing_m !== null)
    .sort((a, b) => b.min_strip_width_m! - a.min_strip_width_m! || a.spacing_m! - b.spacing_m!)[0] ?? null;
}

function treesDecision(analysis: Analysis, s: SidewalkAssessment): DesignDecision {
  const q = 'Kaç ağaç dikilebilir?';
  const length = value(analysis, 'corridor_length');
  if (s.planting === 'none' || s.planting === 'low_planting') {
    return { id: 'trees', question: q, answer: 'Bugünkü kaldırıma ağaç dikilemez.',
      detail: [s.planting === 'none' ? 'Yol tarafında bitki şeridi kalmıyor.' : `Yol tarafındaki şerit ${fmt(s.planting_strip_m ?? 0)} m; ağaç için en az ${fmt(TREE_STRIP_MIN_M)} m toprak şerit gerekir.`],
      sources: [widthSource(analysis), REG + ', md. 8'], status: 'answered', unlock: null };
  }
  if (length === null) return { id: 'trees', question: q, answer: 'Sokak uzunluğu bilinmiyor.', detail: [], sources: [], status: 'missing', unlock: 'Haritada sokak boyunca çizgi çizin.' };
  if (analysis.plant_candidates.length === 0) return { id: 'trees', question: q, answer: 'Bitki önerileri henüz hazırlanmadı.', detail: [], sources: [], status: 'missing', unlock: 'Tercihler adımında "Seçenekleri hazırla" düğmesine basın.' };
  const renewal = s.planting === null;
  const strip = renewal ? TREE_STRIP_MIN_M : s.planting_strip_m ?? 0;
  const tree = biggestTreeFitting(analysis.plant_candidates, strip);
  if (!tree) return { id: 'trees', question: q, answer: `${fmt(strip)} m şeride sığan, dikim aralığı bilinen bir ağaç türü katalogda yok.`, detail: [], sources: ['bitki kataloğu'], status: renewal ? 'partial' : 'answered', unlock: renewal ? SIDEWALK_UNLOCK : null };
  let count = plantingCount(freeSegments(length, analysis.geometry?.excluded_intervals ?? []), treeClearanceM(analysis.params.end_clearance_m), tree.spacing_m)!;
  // Prefer the recommended alternative's own tree count and species, so every section shows the same number.
  const recTrees = renewal ? null : recommendedScenario(analysis)?.allocations.find((a) => a.intervention_id === 'tree_planting' && a.count !== null);
  const recTree = recTrees?.plant_id ? analysis.plant_candidates.find((p) => p.id === recTrees.plant_id) : undefined;
  if (recTrees && recTree?.spacing_m != null) { count = recTrees.count!; return treesAnswer(analysis, q, count, recTree, renewal); }
  return treesAnswer(analysis, q, count, tree, renewal);
}

function treesAnswer(analysis: Analysis, q: string, count: number, tree: PlantCandidate, renewal: boolean): DesignDecision {
  return { id: 'trees', question: q,
    answer: `${renewal ? 'Kaldırım yönetmeliğe göre yenilenirse ' : ''}${count} ağaç: ${lower(tree.name_tr)}, ${fmt(tree.spacing_m!)} m arayla (bir kaldırım boyunca).`,
    detail: [`Hesap: engelsiz her aralıkta ⌊(uzunluk − 2 × ${fmt(treeClearanceM(analysis.params.end_clearance_m))} m) ÷ ${fmt(tree.spacing_m!)} m⌋ + 1. Ağaç çukuru en az 100 × 100 cm olmalı.`,
      ...(renewal ? ['Bugünkü kaldırım ölçülmediği için bu sayı yenilenmiş kaldırıma göredir.'] : [])],
    sources: ['bitki kataloğu (dikim aralığı, kaynaklı)', 'haritadaki sokak uzunluğu ve engel aralıkları', ...(renewal ? [REG + ', md. 8 ve 10'] : [widthSource(analysis)])],
    status: renewal ? 'partial' : 'answered', unlock: renewal ? SIDEWALK_UNLOCK : null };
}

function existingTreesDecision(analysis: Analysis): DesignDecision {
  const q = 'Mevcut ağaçlar nasıl korunacak?';
  const protectedIntervals = (analysis.geometry?.excluded_intervals ?? []).filter((i) => /ağaç/i.test(i.reason));
  const rules = ['Ağacın çevresinde en az 100 × 100 cm toprak yüzeyli çukur bırakılır (md. 10).', 'Dallar yürüme alanının üstünde en az 220 cm yüksekten başlamalı; budama buna göre yapılır (md. 10).'];
  const intervalLine = protectedIntervals.length
    ? [`Engel olarak girdiğiniz ${protectedIntervals.length} ağaç aralığına yeni dikim ve kaplama yapılmaz; hesaplar bu aralıkları dışarıda bırakır.`]
    : ['Mevcut ağaçların yerini "Kaldırımdaki engeller" bölümüne ağaç diye girerseniz yeni dikim ve kaplama o aralıklara yapılmaz.'];
  const photo = analysis.photo?.status === 'ok' && analysis.photo.model !== 'mock' ? analysis.photo : null;
  if (!photo) {
    return { id: 'existing_trees', question: q, answer: protectedIntervals.length ? `${protectedIntervals.length} ağaç aralığı korunuyor.` : 'Mevcut ağaç bilgisi yok.',
      detail: [...intervalLine, ...rules], sources: [REG, ...(protectedIntervals.length ? ['girdiğiniz engel aralıkları'] : [])],
      status: protectedIntervals.length ? 'answered' : 'missing', unlock: protectedIntervals.length ? null : PHOTO_UNLOCK + ' Ya da mevcut ağaçları engel aralığı olarak girin.' };
  }
  const trees = photo.observations.filter((o) => o.class === 'tree');
  if (trees.length === 0) {
    return { id: 'existing_trees', question: q, answer: 'Fotoğrafta mevcut ağaç görülmedi; korunacak ağaç yok.', detail: ['Fotoğrafın dışında ağaç varsa onları engel aralığı olarak girin.'],
      sources: ['fotoğraf gözlemi'], status: 'answered', unlock: null };
  }
  return { id: 'existing_trees', question: q, answer: `Fotoğraftaki ağaçlar korunur: ${trees.map((t) => lower(t.description)).join('; ')}.`,
    detail: [...intervalLine, ...rules], sources: ['fotoğraf gözlemi', REG], status: protectedIntervals.length ? 'answered' : 'partial',
    unlock: protectedIntervals.length ? null : 'Ağaçların sokak üzerindeki yerini engel aralığı olarak girin; dikim sayısı ona göre hesaplansın.' };
}

function priorityDecision(analysis: Analysis, s: SidewalkAssessment): DesignDecision {
  const q = 'Hangi müdahale neden öncelikli?';
  const photo = analysis.photo?.status === 'ok' && analysis.photo.model !== 'mock' ? analysis.photo : null;
  const removed = new Set(photo?.user_corrections.obstacles_removed ?? []);
  const blocking = (photo?.obstacles ?? []).filter((o) => o.blocks_pedestrians === 'yes' && !removed.has(o.description));
  const impervious = (photo?.sustainability_issues ?? []).some((i) => /geçirimsiz|beton|asfalt|sızdırmaz/i.test(i.issue + ' ' + i.evidence));
  const hot = analysis.climate?.hot_days_over_30_per_year ?? null;
  const list: { what: string; why: string; source: string }[] = [];
  if (s.meets_minimum === 'no' || s.accessible === 'no') {
    list.push({ what: 'Kaldırımı genişletmek ve engelsiz yürüme alanını açmak',
      why: `${s.notes[0] ?? ''} Yaya güvenliği ve engelli erişimi bitkiden önce gelir.`, source: REG + ' ve ' + widthSource(analysis) });
  }
  if (blocking.length) {
    list.push({ what: `Yürüyüşü engelleyen engelleri (${blocking.map((b) => lower(b.description)).join(', ')}) kaldırmak veya yol tarafındaki şeride almak`,
      why: 'Fotoğrafta bunların yayaların, özellikle tekerlekli sandalye ve bebek arabasının geçişini kapattığı görülüyor.', source: 'fotoğraf gözlemi' });
  }
  if (s.planting === 'trees' || s.planting === null) {
    list.push({ what: s.planting === null ? 'Kaldırımı ağaçlı olarak yenilemek' : 'Gölge ağacı dikmek',
      why: hot !== null ? `Bu yerde yılda ortalama ${fmt(hot)} gün 30 °C'nin üstüne çıkıyor; ağaç gölgesi yayayı en çok bu günlerde korur.` : 'Ağaç gölgesi yazın yaya yolunu serinletir ve yağmur suyunu toprağa geçirir.',
      source: hot !== null ? 'Open-Meteo / ERA5 iklim verisi' : 'genel tasarım ilkesi' });
  } else if (s.planting === 'low_planting') {
    list.push({ what: 'Yol tarafındaki dar şeride alçak bitki dikmek', why: 'Ağaç sığmıyor; alçak bitkiler şeridi yeşillendirir ve yağmur suyunu toprağa geçirir.', source: widthSource(analysis) });
  }
  if (impervious && s.planting !== 'none') {
    list.push({ what: 'Beton zemini su geçiren kaplamayla değiştirmek', why: 'Fotoğrafta zeminin tamamen geçirimsiz olduğu görülüyor; yağmur suyu toprağa geçemiyor.', source: 'fotoğraf gözlemi' });
  }
  if (list.length === 0) return { id: 'priority', question: q, answer: 'Öncelik belirlemek için kaldırım bilgisi gerekiyor.', detail: [], sources: [], status: 'missing', unlock: SIDEWALK_UNLOCK };
  const [first, ...rest] = list;
  return { id: 'priority', question: q, answer: `1. ${first!.what}.`, detail: [first!.why, ...rest.map((r, i) => `${i + 2}. ${r.what}: ${r.why}`)],
    sources: [...new Set(list.map((l) => l.source))], status: s.planting === null && !blocking.length ? 'partial' : 'answered',
    unlock: s.planting === null ? SIDEWALK_UNLOCK : !photo ? PHOTO_UNLOCK + ' Engeller ve zemin önceliğe eklenir.' : null };
}

function aiEffectDecision(analysis: Analysis, s: SidewalkAssessment): DesignDecision {
  const q = 'Yapay zekâ gözlemleri tasarımı nasıl değiştirdi?';
  const photo = analysis.photo?.status === 'ok' ? analysis.photo : null;
  if (!photo) return { id: 'ai_effect', question: q, answer: 'Fotoğraf yüklenmedi; tasarım yalnız harita, yönetmelik ve iklim verisine dayanıyor.', detail: [],
    sources: [], status: 'missing', unlock: PHOTO_UNLOCK + ' Engeller, mevcut ağaçlar, zemin ve kaldırım genişliği tasarıma eklenir.' };
  if (photo.model === 'mock') return { id: 'ai_effect', question: q, answer: 'Fotoğraf deneme modunda incelendi; tasarıma etkisi yok.', detail: [], sources: ['deneme verisi'], status: 'missing', unlock: 'Sunucuda yapay zekâ anahtarı tanımlayıp fotoğrafı yeniden yükleyin.' };
  const effects: string[] = [];
  const sidewalk = analysis.measurements.find((m) => m.key === 'sidewalk_width_min');
  if (sidewalk?.method === 'ai_observation') effects.push(`Kaldırım genişliği (${fmt(sidewalk.value!)} m) fotoğraftan alındı; ${s.planting === 'none' ? 'bu yüzden bitki önerilmedi' : 'yeşil şerit ve ağaç sayısı buna göre hesaplandı'}.`);
  else if (sidewalk?.conflict_with.includes('ai_observation')) effects.push('Fotoğraftaki kaldırım tahmini haritadaki değerden farklı; hesapta harita veya sizin değeriniz kullanıldı, sahada kontrol edin.');
  const road = analysis.measurements.find((m) => m.key === 'road_width');
  if (road?.method === 'ai_observation') effects.push(`Yol genişliği (${fmt(road.value!)} m) fotoğraftan alındı; yönetmelik satırı buna göre seçildi.`);
  const removed = new Set(photo.user_corrections.obstacles_removed);
  const blocking = photo.obstacles.filter((o) => o.blocks_pedestrians === 'yes' && !removed.has(o.description));
  if (blocking.length) effects.push(`Yürüyüşü engelleyen ${blocking.length === 1 ? 'bir engel' : `${blocking.length} engel`} görüldü; öncelik listesine eklendi.`);
  if (removed.size) effects.push(`Yanlış bulduğunuz ${removed.size} engel hesaba katılmadı.`);
  const trees = photo.observations.filter((o) => o.class === 'tree').length;
  if (trees) effects.push('Mevcut ağaçlar görüldü; korunma kuralları eklendi.');
  const impervious = photo.sustainability_issues.some((i) => /geçirimsiz|beton|asfalt|sızdırmaz/i.test(i.issue + ' ' + i.evidence));
  if (impervious && s.planting !== 'none') effects.push(`Fotoğraftaki sorunlar (${photo.sustainability_issues.map((i) => lower(i.issue)).join(', ')}) önceliklere yansıtıldı.`);
  if (photo.candidate_zones.length && s.planting !== 'none') effects.push('Yeşillendirmeye uygun görülen yerler taraf önerisine eklendi.');
  return { id: 'ai_effect', question: q,
    answer: effects.length ? `${effects.length} değişiklik yaptı.` : 'Fotoğraftaki gözlemler tasarımı değiştirmedi.',
    detail: effects, sources: [`fotoğraf analizi (${photo.model})`], status: 'answered', unlock: null };
}

function bikeDecision(analysis: Analysis): DesignDecision {
  const b = assessBikeLane(analysis);
  const road = analysis.measurements.find((m) => m.key === 'road_width');
  const roadSource = !road || road.value === null ? null : road.method === 'field' ? 'sizin yazdığınız yol genişliği'
    : road.method === 'ai_observation' ? 'fotoğraftan yol tahmini (düşük güven)' : 'haritadan yol genişliği (binadan binaya)';
  return { id: 'bike', question: 'Bu sokağa bisiklet yolu yapılabilir mi?', answer: b.summary, detail: b.notes,
    sources: [...b.sources, ...(roadSource ? [roadSource] : [])], status: b.status === 'unknown' ? 'missing' : 'answered',
    unlock: b.status === 'unknown' ? 'Çizim adımında yol genişliğini (binadan binaya) yazın veya haritadan ölçtürün.' : null };
}

/** The seven design decisions for a street analysis; null for a vacant lot. */
export function designDecisions(analysis: Analysis): DesignDecision[] | null {
  if (analysis.mode !== 'corridor') return null;
  const s = assessSidewalk(analysis.measurements, analysis.params);
  return [
    sideDecision(analysis, s),
    greenAreaDecision(analysis, s),
    treesDecision(analysis, s),
    existingTreesDecision(analysis),
    bikeDecision(analysis),
    priorityDecision(analysis, s),
    aiEffectDecision(analysis, s),
  ];
}
