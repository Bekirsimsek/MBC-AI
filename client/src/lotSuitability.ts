import { filterPlants, siteSuitability, type Analysis, type DesignParams, type LandOption, type PlantRecord, type Suitability } from '@urban2053/shared';

/** Suitability of the drawn lot, from the saved measurements, climate and catalog (light and irrigation unknown). */
export function lotSuitability(analysis: Analysis | null, catalog: PlantRecord[] | null): Suitability {
  if (!analysis) return siteSuitability([], null, []);
  const plants = catalog ? filterPlants(catalog, analysis.climate, { mode: 'polygon', candidate_strip_width_m: null, irrigation: 'unknown', light: 'unknown' }) : [];
  return siteSuitability(analysis.measurements, analysis.climate, plants);
}

/** The option the current choice stands for, or null while the choice is incomplete. */
export function chosenOption(params: DesignParams): LandOption | null {
  if (params.land_use === 'trees' && params.tree_kind) return params.tree_kind === 'fruit' ? 'trees_fruit' : 'trees_non_fruit';
  if (params.land_use === 'agriculture' && params.farming) return params.farming === 'greenhouse' ? 'agriculture_greenhouse' : 'agriculture_open_field';
  return null;
}

/** True when the lot may go on to the plan: suitable and the chosen option not ruled out. */
export function lotReady(params: DesignParams, suitability: Suitability): boolean {
  const option = chosenOption(params);
  return suitability.suitable === true && option !== null && !suitability.blocked[option];
}
