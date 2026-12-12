/**
 * S2 · Calculation functions (published by P3). These signatures are the contract: do not change them without asking.
 * All functions are pure and synchronous, and never throw on user error: they return a Result instead.
 * C1 published stubs; C2 implements computeMeasurements (geometry.ts, measurements.ts). C7 brings climate, plants, scenarios.
 */
import { z } from 'zod';
import { computeMeasurementsImpl } from './measurements.js';
import type { Result } from './result.js';
import {
  CLIMATE_SOURCE,
  InterventionSchema,
  PlantRecordSchema,
  type ClimateSummary,
  type DesignParams,
  type ErrorDetail,
  type FieldMeasurement,
  type GeometryMode,
  type Intervention,
  type Measurement,
  type OpenMeteoDaily,
  type PlantCandidate,
  type PlantContext,
  type PlantRecord,
  type Scenario,
  type ScenarioInput,
  type SiteGeometry,
} from './schemas.js';

export * from './schemas.js';
export * from './aiSchema.js';
export * from './geometry.js';
export * from './measurements.js';
export type { Result } from './result.js';

const notImplemented = (task: string): { ok: false; errors: ErrorDetail[] } => ({
  ok: false,
  errors: [{ code: 'NOT_IMPLEMENTED', message_tr: `Bu hesap henüz hazır değil (${task} görevinde gelecek).` }],
});

/** C2: measurements from the drawn geometry and field values (priority field > map > photo > AI, no averaging). */
export function computeMeasurements(
  geometry: SiteGeometry,
  mode: GeometryMode,
  params: DesignParams,
  field: FieldMeasurement[],
): Result<{ measurements: Measurement[] }> {
  return computeMeasurementsImpl(geometry, mode, params, field);
}

/** Stub until C7: every indicator is null (unknown), never an invented value. */
export function summarizeClimate(_daily: OpenMeteoDaily, period: { start: string; end: string }): ClimateSummary {
  return {
    source: CLIMATE_SOURCE,
    period: { start: period.start, end: period.end },
    annual_precip_mm: null,
    summer_precip_mm: null,
    hottest_month_mean_max_c: null,
    coldest_month_mean_min_c: null,
    abs_min_c: null,
    hot_days_over_30_per_year: null,
    aridity_index: null,
    grid_note: '~25 km ızgara, kentsel mikroklima yansımaz',
  };
}

/** Stub until C7: returns no candidates. */
export function filterPlants(
  _catalog: PlantRecord[],
  _climate: ClimateSummary | null,
  _ctx: PlantContext,
): PlantCandidate[] {
  return [];
}

/** Stub until C7. */
export function buildScenarios(_input: ScenarioInput): Result<{ scenarios: Scenario[] }> {
  return notImplemented('C7');
}

const PLANT_NUMERIC_FIELDS = ['mature_width_m', 'min_strip_width_m', 'spacing_m', 'min_temp_c'] as const;
const INTERVENTION_NUMERIC_FIELDS = ['min_area_m2', 'min_width_m'] as const;

function issuesToErrors(label: string, error: z.ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    code: 'CATALOG_SCHEMA',
    message_tr: `${label} kataloğu geçersiz (${issue.path.join('.') || 'kök'}): ${issue.message}`,
  }));
}

/** Every non-null numeric catalog value must carry a source URL for that field. */
function missingSources(
  label: string,
  records: { id: string; sources: { field: string }[] }[],
  fields: readonly string[],
): ErrorDetail[] {
  const errors: ErrorDetail[] = [];
  for (const record of records) {
    const sourced = new Set(record.sources.map((s) => s.field));
    for (const field of fields) {
      const value = (record as unknown as Record<string, unknown>)[field];
      if (value !== null && value !== undefined && !sourced.has(field)) {
        errors.push({
          code: 'CATALOG_MISSING_SOURCE',
          message_tr: `${label} "${record.id}" kaydında "${field}" değeri var ama kaynağı yok. Kaynak ekleyin veya değeri null yapın.`,
        });
      }
    }
  }
  return errors;
}

function duplicateIds(label: string, records: { id: string }[]): ErrorDetail[] {
  const seen = new Set<string>();
  const errors: ErrorDetail[] = [];
  for (const { id } of records) {
    if (seen.has(id)) {
      errors.push({ code: 'CATALOG_DUPLICATE_ID', message_tr: `${label} kataloğunda "${id}" kimliği birden fazla kez geçiyor.` });
    }
    seen.add(id);
  }
  return errors;
}

/** Validates the human-entered catalog files (server/data/catalog/*.json). */
export function validateCatalog(
  plants: unknown,
  interventions: unknown,
): Result<{ plants: PlantRecord[]; interventions: Intervention[] }> {
  const plantResult = z.array(PlantRecordSchema).safeParse(plants);
  const interventionResult = z.array(InterventionSchema).safeParse(interventions);

  const errors: ErrorDetail[] = [];
  if (!plantResult.success) errors.push(...issuesToErrors('Bitki', plantResult.error));
  if (!interventionResult.success) errors.push(...issuesToErrors('Müdahale', interventionResult.error));
  if (plantResult.success) {
    errors.push(...duplicateIds('Bitki', plantResult.data));
    errors.push(...missingSources('Bitki', plantResult.data, PLANT_NUMERIC_FIELDS));
  }
  if (interventionResult.success) {
    errors.push(...duplicateIds('Müdahale', interventionResult.data));
    errors.push(...missingSources('Müdahale', interventionResult.data, INTERVENTION_NUMERIC_FIELDS));
  }

  if (errors.length > 0 || !plantResult.success || !interventionResult.success) return { ok: false, errors };
  return { ok: true, value: { plants: plantResult.data, interventions: interventionResult.data }, warnings: [] };
}
