import type { Analysis, PhotoFacts } from './schemas.js';

/** Words that mark a sustainability issue as an impervious (sealed) surface. */
const IMPERVIOUS_RE = /geçirimsiz|beton|asfalt|sızdırmaz|impervious|sealed/i;

/**
 * Structured photo observations for the scenario engine and the street design table.
 * Returns null without a live photo analysis: mock results never change the numbers (AGENTS.md §5.12).
 * Obstacles the user marked as wrong are dropped. Only descriptions and intervention ids are kept.
 */
export function photoFacts(photo: Analysis['photo']): PhotoFacts | null {
  if (!photo || photo.status !== 'ok' || photo.model === 'mock') return null;
  const removed = new Set(photo.user_corrections.obstacles_removed);
  const of = (cls: string) => photo.observations.filter((o) => o.class === cls).map((o) => o.description).filter(Boolean);
  const impervious = [
    ...of('asphalt_concrete'),
    ...photo.sustainability_issues.filter((i) => IMPERVIOUS_RE.test(`${i.issue} ${i.evidence}`)).map((i) => i.issue),
  ];
  const recommended = [
    ...photo.recommended_interventions.map((r) => r.intervention_id),
    ...photo.candidate_zones.flatMap((z) => z.suggested_uses),
  ];
  return {
    model: photo.model,
    blocking_obstacles: photo.obstacles.filter((o) => o.blocks_pedestrians === 'yes' && !removed.has(o.description)).map((o) => o.description),
    existing_trees: of('tree'),
    vegetation: of('vegetation'),
    bare_ground: of('bare_ground'),
    impervious: [...new Set(impervious)],
    recommended: [...new Set(recommended)],
  };
}
