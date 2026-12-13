import type { ClimateSummary, Intervention, PlantRecord } from '../schemas.js';

/** Test-only records. These numbers are NOT catalog data; real values come from sourced catalog entries. */
export function plant(overrides: Partial<PlantRecord> = {}): PlantRecord {
  return {
    id: 'test_plant',
    name_tr: 'Test bitkisi',
    example_species: [],
    type: 'groundcover',
    mature_width_m: null,
    min_strip_width_m: 0.4,
    spacing_m: null,
    min_temp_c: -15,
    water_need: 'low',
    light: ['sun', 'part'],
    maintenance: null,
    native_tr: 'unknown',
    invasive_risk: 'no',
    edible: 'unknown',
    greenhouse: 'unknown',
    pollinator: 'unknown',
    allergen_note: null,
    planting_height_m: null,
    growth_rate: null,
    sources: [],
    ...overrides,
  };
}

export function intervention(overrides: Partial<Intervention> & Pick<Intervention, 'id' | 'category'>): Intervention {
  return {
    name_tr: overrides.id,
    min_area_m2: null,
    min_width_m: null,
    counts_as: [],
    requires: [],
    needs_permission: false,
    sources: [],
    ...overrides,
  };
}

export function climate(overrides: Partial<ClimateSummary> = {}): ClimateSummary {
  return {
    source: 'Open-Meteo Historical Weather API (ERA5)',
    period: { start: '2016-01-01', end: '2025-12-31' },
    annual_precip_mm: 800,
    summer_precip_mm: 60,
    hottest_month_mean_max_c: 29,
    coldest_month_mean_min_c: 3,
    abs_min_c: -8,
    hot_days_over_30_per_year: 20,
    aridity_index: 0.7,
    grid_note: '~25 km ızgara, kentsel mikroklima yansımaz',
    ...overrides,
  };
}
