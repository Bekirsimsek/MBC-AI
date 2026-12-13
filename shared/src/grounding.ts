import { hasDigits, type AdviceBasis, type AdviceFacts, type AiAdvice } from './advice.js';
import type { AiPhotoAnalysis } from './aiSchema.js';

/**
 * Evidence checks for model output. Every claim the model makes must rest on something the app knows (photo, map,
 * regulation table, sourced plant catalog, user input); anything else is labelled as a guess on screen, and answers
 * that break a rule (unknown plant, inconsistent numbers, numbers in free text) are rejected or cleaned on the server.
 */

// ---------- Advice recommendation basis ----------

export const ADVICE_BASIS_TR: Record<AdviceBasis, string> = {
  photo: 'Fotoğraftaki gözlem', map: 'Harita ölçüsü', regulation: 'Kaldırım yönetmeliği', plant_catalog: 'Kaynaklı bitki kataloğu',
  user_input: 'Sizin girdiğiniz bilgi', general: 'Genel öneri (veriyle doğrulanmadı)',
};
/** Bases that rest on data; 'general' is shown as a guess. */
export const isGroundedBasis = (b: AdviceBasis) => b !== 'general';

// ---------- Plant names ----------

/**
 * Plant names a model tends to write (catalog plants and common ones outside the sourced catalog). A recommendation that
 * names one of these that was not recommended for this place is rejected.
 */
export const PLANT_WORDS = [
  'çam', 'sedir', 'servi', 'selvi', 'okaliptüs', 'akasya', 'kavak', 'söğüt', 'palmiye', 'zeytin', 'meşe', 'kayın', 'dişbudak',
  'gürgen', 'ladin', 'köknar', 'mimoza', 'manolya', 'kestane', 'atkestanesi', 'incir', 'badem', 'elma', 'armut', 'erik',
  'kayısı', 'şeftali', 'dut', 'limon', 'portakal', 'mandalina', 'gül', 'begonvil', 'ardıç', 'mazı', 'bambu', 'sarmaşık', 'leylandi',
  'ligustrum', 'kurtbağrı', 'şimşir', 'karaağaç', 'kızılağaç', 'huş', 'ıhlamur', 'çınar', 'akçaağaç', 'erguvan', 'çitlembik',
  'ceviz', 'kiraz', 'lavanta', 'domates', 'fasulye', 'marul', 'salatalık', 'biber', 'kartopu', 'civanperçemi', 'süsen', 'kantaron',
];
const SUFFIXES = new Set(['', 'ı', 'i', 'u', 'ü', 'yı', 'yi', 'yu', 'yü', 'ın', 'in', 'un', 'ün', 'nın', 'nin', 'nun', 'nün', 'a', 'e', 'ya', 'ye',
  'na', 'ne', 'da', 'de', 'ta', 'te', 'la', 'le', 'yla', 'yle', 'lar', 'ler', 'ları', 'leri', 'ların', 'lerin', 'larla', 'lerle', 'lara', 'lere',
  'ağacı', 'ağaçları', 'ağaçlar', 'ağaç']);
const tokens = (text: string) => text.toLocaleLowerCase('tr').split(/[^a-zçğıöşüâîû]+/).filter(Boolean);
/** Turkish consonant softening at the end of a stem (ağaç → ağacı, çitlembik → çitlembiği). */
const soften = (w: string) => w.replace(/ç$/, 'c').replace(/k$/, 'ğ').replace(/p$/, 'b').replace(/t$/, 'd');

function mentions(text: string, word: string): boolean {
  const w = word.toLocaleLowerCase('tr');
  const stems = [...new Set([w, soften(w)])];
  return tokens(text).some((t) => stems.some((s) => t.startsWith(s) && SUFFIXES.has(t.slice(s.length))));
}

/** The common name of a catalog record: the words in brackets ("... (doğu çınarı)" → "çınar"), else the whole name. */
export function plantKeywords(nameTr: string): string[] {
  const inner = /\(([^)]+)\)/.exec(nameTr)?.[1] ?? nameTr;
  // "çınarı", "akçaağacı", "süseni": drop the compound suffix so the bare name matches too.
  const bare = (w: string) => (w.length > 5 ? w.replace(/(ğacı|ı|i|u|ü)$/, (m) => (m === 'ğacı' ? 'ğaç' : '')) : w);
  return [...new Set(tokens(inner).filter((w) => w.length >= 3).flatMap((w) => [w, bare(w)]))];
}

/** Plant words in the text that are neither the recommended plants nor generic words; empty when all is well. */
export function unknownPlantMentions(text: string, recommended: string[]): string[] {
  const allowed = recommended.flatMap(plantKeywords);
  return PLANT_WORDS.filter((w) => mentions(text, w) && !allowed.some((a) => mentions(a, w) || mentions(w, a)));
}

// ---------- Photo analysis ----------

export interface PhotoCheck { issues_tr: string[] }

/** Problems with a schema-valid photo answer; each becomes a retry reason. */
export function checkPhotoAnalysis(a: AiPhotoAnalysis): PhotoCheck {
  const issues: string[] = [];
  const texts = [
    ...a.observations.map((o) => o.description), ...a.obstacles.flatMap((o) => [o.type, o.description]),
    ...a.candidate_zones.flatMap((z) => [z.description, z.location_hint]), ...a.reference_candidates.flatMap((r) => [r.object, r.why_useful]),
    ...a.recommended_interventions.flatMap((r) => [r.rationale, ...r.conditions]), ...a.sustainability_issues.flatMap((s) => [s.issue, s.evidence]),
    ...a.unknowns, a.area_type.evidence,
  ];
  if (texts.some(hasDigits)) issues.push('Metin alanlarında rakam var; alan, adet veya ölçü yalnız width_estimates içinde olabilir.');
  if (a.sustainability_issues.some((s) => !s.evidence.trim())) issues.push('Her sürdürülebilirlik sorununun görünür bir kanıtı olmalı.');
  if (a.area_type.certainty !== 'low' && !a.area_type.evidence.trim()) issues.push('Alan türü için kanıt yazılmadan orta veya yüksek güven verilemez.');
  if (a.area_type.value === 'unknown' && a.area_type.certainty === 'high') issues.push('Alan türü bilinmiyorsa güven yüksek olamaz.');
  const w = a.width_estimates;
  if (w && w.sidewalk_m !== null && w.road_m !== null && w.sidewalk_m >= w.road_m) issues.push('Kaldırım genişliği binadan binaya yol genişliğinden büyük olamaz.');
  const ids = a.recommended_interventions.map((r) => r.intervention_id);
  if (new Set(ids).size !== ids.length) issues.push('Aynı müdahale birden fazla kez önerilmiş.');
  return { issues_tr: issues };
}

const noDigits = <T>(items: T[], text: (item: T) => string[]) => items.filter((i) => !text(i).some(hasDigits));

/**
 * Last resort after the retry: keeps only what passes the evidence rules instead of throwing away the whole analysis.
 * Removed claims are named in unknowns so the user sees that something was left out.
 */
export function sanitizePhotoAnalysis<T extends AiPhotoAnalysis>(a: T): T {
  const notes: string[] = [];
  const observations = noDigits(a.observations, (o) => [o.description]);
  const obstacles = noDigits(a.obstacles, (o) => [o.type, o.description]);
  const candidate_zones = noDigits(a.candidate_zones, (z) => [z.description, z.location_hint]);
  const reference_candidates = noDigits(a.reference_candidates, (r) => [r.object, r.why_useful]);
  const seen = new Set<string>();
  const recommended_interventions = noDigits(a.recommended_interventions, (r) => [r.rationale, ...r.conditions])
    .filter((r) => !seen.has(r.intervention_id) && seen.add(r.intervention_id));
  const sustainability_issues = noDigits(a.sustainability_issues, (s) => [s.issue, s.evidence]).filter((s) => s.evidence.trim());
  const unknowns = a.unknowns.filter((u) => !hasDigits(u));
  const removed = a.observations.length - observations.length + a.obstacles.length - obstacles.length + a.candidate_zones.length - candidate_zones.length
    + a.reference_candidates.length - reference_candidates.length + a.recommended_interventions.length - recommended_interventions.length
    + a.sustainability_issues.length - sustainability_issues.length + a.unknowns.length - unknowns.length;
  if (removed) notes.push('Kanıta dayanmayan veya sayısal iddia içeren bazı yapay zekâ ifadeleri çıkarıldı.');
  let area_type = a.area_type;
  if ((area_type.certainty !== 'low' && (!area_type.evidence.trim() || hasDigits(area_type.evidence))) || (area_type.value === 'unknown' && area_type.certainty === 'high')) {
    area_type = { ...area_type, certainty: 'low' };
    notes.push('Alan türü kanıtı yetersiz olduğu için güven düşük olarak işaretlendi.');
  }
  let width_estimates = a.width_estimates;
  if (width_estimates && width_estimates.sidewalk_m !== null && width_estimates.road_m !== null && width_estimates.sidewalk_m >= width_estimates.road_m) {
    width_estimates = { sidewalk_m: null, road_m: null, basis: 'Fotoğraftan okunan kaldırım ve yol genişlikleri birbiriyle tutarsızdı; ikisi de kullanılmadı.' };
    notes.push('Fotoğraftan okunan genişlikler tutarsız olduğu için kullanılmadı.');
  }
  return { ...a, area_type, observations, obstacles, candidate_zones, reference_candidates, recommended_interventions, sustainability_issues,
    unknowns: [...unknowns, ...notes], width_estimates };
}

// ---------- Advice ----------

/**
 * Problems with a schema-valid advice answer. A basis must match a fact that exists (no photo basis without a real
 * photo analysis, no catalog basis without recommended plants) and every plant named must be one recommended here.
 */
export function checkAdvice(advice: AiAdvice, facts: AdviceFacts): string[] {
  const issues: string[] = [];
  const all = [advice.comment, ...advice.recommendations.map((r) => r.text)];
  if (all.some(hasDigits)) issues.push('Metinde rakam var; ölçüler ekranda ayrıca gösteriliyor.');
  const plants = facts.sidewalk.planting === 'none' ? [] : facts.plant_names;
  const unknown = [...new Set(all.flatMap((t) => unknownPlantMentions(t, plants)))];
  if (unknown.length) issues.push(`Önerilen bitkiler listesinde olmayan bitki adı yazıldı (${unknown.join(', ')}); yalnız listedeki bitkileri kullan.`);
  const photoReal = facts.photo.used && !facts.photo.mock;
  const hasWidth = facts.width_sources.sidewalk !== null || facts.width_sources.road !== null;
  const hasUserInput = Boolean(facts.place_label || facts.street_use_evidence) || [facts.width_sources.sidewalk, facts.width_sources.road].some((w) => w?.startsWith('kullanıcı'));
  for (const r of advice.recommendations) {
    if (r.basis === 'photo' && !photoReal) issues.push('Fotoğraf incelenmediği halde bir öneri fotoğrafa dayandırıldı.');
    if (r.basis === 'map' && !hasWidth) issues.push('Harita ölçüsü yokken bir öneri haritaya dayandırıldı.');
    if (r.basis === 'user_input' && !hasUserInput) issues.push('Kullanıcı bilgisi yokken bir öneri kullanıcı girdisine dayandırıldı.');
    if (r.basis === 'plant_catalog' && !plants.some((p) => plantKeywords(p).some((k) => mentions(r.text, k)))) issues.push('Bitki kataloğuna dayandırılan öneri önerilen bitkilerden birini adıyla anmalı.');
  }
  return [...new Set(issues)];
}
