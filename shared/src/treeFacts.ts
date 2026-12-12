import type { PlantRecord } from './schemas.js';

/**
 * Height growth per year for the catalog's growth classes, as the source defines them: "Low < 12 in/yr,
 * Medium 12–24 in/yr, High > 24 in/yr" height growth, averaged over the first ten years after planting.
 */
// TODO(kaynak): growth class for Cercis siliquastrum, Celtis australis, Platanus orientalis and Juglans regia, and
// sapling height for fruit trees, have no source yet; they stay null.
export const TREE_GROWTH_SOURCE_URL = 'https://extension.usu.edu/treebrowser/tree-characteristics';
export const TREE_GROWTH_PER_YEAR_M: Record<'low' | 'medium' | 'high', { min: number | null; max: number | null }> = {
  low: { min: null, max: 0.3 },
  medium: { min: 0.3, max: 0.61 },
  high: { min: 0.61, max: null },
};

export interface TreeFact { label: string; value: string | null; note: string | null; source_url: string | null }

const fmt = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
const sourceOf = (plant: PlantRecord, field: string) => plant.sources.find((s) => s.field === field)?.url ?? null;

/** Planting spacing, sapling height at planting and yearly growth for a tree, each with its source; null value when unsourced. */
export function treeFacts(plant: PlantRecord): TreeFact[] | null {
  if (plant.type !== 'tree') return null;
  const growth = plant.growth_rate ? TREE_GROWTH_PER_YEAR_M[plant.growth_rate] : null;
  const growthText = growth === null ? null
    : growth.min === null ? `yılda ${fmt(growth.max!)} m'den az` : growth.max === null ? `yılda ${fmt(growth.min)} m'den fazla` : `yılda ${fmt(growth.min)}–${fmt(growth.max)} m`;
  return [
    { label: 'Dikim aralığı', value: plant.spacing_m !== null ? `${fmt(plant.spacing_m)} m arayla` : null,
      note: null, source_url: sourceOf(plant, 'spacing_m') },
    { label: 'Fidan boyu (dikimde)', value: plant.planting_height_m ? `${fmt(plant.planting_height_m.min)}–${fmt(plant.planting_height_m.max)} m` : null,
      note: plant.planting_height_m ? 'standart sokak fidanı' : null, source_url: sourceOf(plant, 'planting_height_m') },
    { label: 'Boy uzaması', value: growthText,
      note: growthText ? 'ilk 10 yıl ortalaması; ilk yıl daha az' : null,
      source_url: growthText ? sourceOf(plant, 'growth_rate') : null },
  ];
}
