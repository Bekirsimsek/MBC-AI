import type { AiInterventionId, ObservationClass, PhotoAnalysis } from '@urban2053/shared';

type OkPhoto = Extract<PhotoAnalysis, { status: 'ok' }>;
export interface PhotoCommentary { title: string; paragraphs: string[]; unknowns: string[] }

const AREA_TR: Record<string, string> = { street: 'bir sokak', avenue: 'bir cadde', vacant_lot: 'boş bir arazi', other: 'yol dışı bir alan' };
const USE_TR: Record<AiInterventionId, string> = {
  planting: 'bitkilendirme', tree_planting: 'ağaç dikimi', permeable_paving: 'su geçiren kaplama', rain_garden: 'yağmur bahçesi',
  shade_structure: 'gölgelik', accessible_walkway: 'engelsiz yürüme yolu', seating: 'oturma yeri', bike_parking: 'bisiklet parkı',
};
const GROUPS: { title: string; classes: ObservationClass[] }[] = [
  { title: 'Kaldırım ve zemin', classes: ['sidewalk', 'asphalt_concrete', 'bare_ground', 'road', 'crosswalk'] },
  { title: 'Ağaç ve yeşil', classes: ['tree', 'vegetation'] },
  { title: 'Erişim', classes: ['ramp', 'stairs'] },
  { title: 'Donatı ve diğer', classes: ['pole', 'bench', 'vehicle', 'building_wall', 'other'] },
];
const fmt = (v: number) => String(v).replace('.', ',');
const list = (items: string[]) => items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ve ${items[items.length - 1]}`;
const sentence = (text: string) => { const t = text.trim(); return t && !/[.!?]$/.test(t) ? t + '.' : t; };

/**
 * Plain Turkish reading of the model's photo findings: what it saw on the sidewalk, the obstacles, trees and access.
 * Only the model's own words are used; nothing here measures anything. Obstacles the user removed are left out.
 */
export function photoCommentary(photo: OkPhoto): PhotoCommentary {
  const removed = new Set(photo.user_corrections.obstacles_removed);
  const area = photo.user_corrections.area_type ?? photo.area_type.value;
  const paragraphs: string[] = [];
  paragraphs.push(AREA_TR[area] ? `Fotoğrafta ${AREA_TR[area]} görünüyor.${photo.area_type.evidence ? ' ' + sentence(photo.area_type.evidence) : ''}` : 'Fotoğraftaki alanın türü anlaşılamadı.');
  for (const group of GROUPS) {
    const seen = photo.observations.filter((o) => group.classes.includes(o.class)).map((o) => sentence(o.description) + (o.certainty === 'low' ? ' (emin değil)' : ''));
    if (seen.length) paragraphs.push(`${group.title}: ${seen.join(' ')}`);
  }
  if (!photo.observations.some((o) => o.class === 'tree' || o.class === 'vegetation')) paragraphs.push('Ağaç ve yeşil: fotoğrafta ağaç veya bitki görülmedi.');
  const obstacles = photo.obstacles.filter((o) => !removed.has(o.description));
  const blocking = obstacles.filter((o) => o.blocks_pedestrians === 'yes');
  if (obstacles.length === 0) paragraphs.push('Engeller: kaldırımda yürüyüşü daraltan bir engel görülmedi.');
  else paragraphs.push(`Engeller: ${obstacles.map((o) => sentence(o.description)).join(' ')}${blocking.length ? ` Bunlardan ${blocking.length === 1 ? 'biri' : 'bazıları'} yayaların, özellikle tekerlekli sandalye ve bebek arabasının geçişini engelliyor.` : ''}`);
  if (photo.sustainability_issues.length) paragraphs.push(`Dikkat çeken sorunlar: ${photo.sustainability_issues.map((i) => sentence(`${i.issue}: ${i.evidence}`)).join(' ')}`);
  const zones = photo.candidate_zones.filter((z) => z.suggested_uses.length);
  if (zones.length) paragraphs.push(`Yeşillendirilebilecek yerler: ${zones.map((z) => sentence(`${z.location_hint || z.description} ${list(z.suggested_uses.map((u) => USE_TR[u]))} için uygun görünüyor`)).join(' ')}`);
  const w = photo.width_estimates;
  if (w && (w.sidewalk_m !== null || w.road_m !== null)) {
    const parts = [w.sidewalk_m !== null ? `kaldırım yaklaşık ${fmt(w.sidewalk_m)} m` : null, w.road_m !== null ? `yol binadan binaya yaklaşık ${fmt(w.road_m)} m` : null].filter(Boolean);
    paragraphs.push(`Genişlik tahmini (fotoğraftan, düşük güven): ${parts.join(', ')}.${w.basis ? ' Neye göre: ' + sentence(w.basis) : ''} Haritadan bulunan veya sizin yazdığınız değer bunun önüne geçer.`);
  }
  return { title: 'Yapay zekânın yorumu', paragraphs, unknowns: photo.unknowns.map(sentence) };
}
