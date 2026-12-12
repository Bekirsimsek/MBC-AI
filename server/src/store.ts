import { randomUUID } from 'node:crypto';
import { AnalysisSchema, DesignParamsSchema, type Analysis, type FieldMeasurement } from '@urban2053/shared';

/** Where a warning came from. Each step replaces only its own bucket, so a fixed problem never leaves a stale warning. */
export type WarningBucket = 'geometry' | 'photo' | 'climate' | 'scenarios';
const BUCKET_ORDER: readonly WarningBucket[] = ['geometry', 'photo', 'climate', 'scenarios'];

export function createAnalysisStore() {
  const records = new Map<string, Analysis>();
  const fields = new Map<string, FieldMeasurement[]>();
  const warningBuckets = new Map<string, Partial<Record<WarningBucket, string[]>>>();
  return {
    create(input: Pick<Analysis, 'location' | 'mode' | 'goal'>): Analysis {
      const record = AnalysisSchema.parse({
        ...input, id: randomUUID(), created_at: new Date().toISOString(), is_demo: false,
        area_type: { value: 'unknown', source: 'user', confirmed: false },
        geometry: null, params: DesignParamsSchema.parse({}), measurements: [],
        photo: null, climate: null, plant_candidates: [], scenarios: [], warnings: [],
      });
      records.set(record.id, record);
      return record;
    },
    get(id: string) { return records.get(id); },
    save(record: Analysis) {
      const validated = AnalysisSchema.parse(record);
      records.set(record.id, validated);
      return validated;
    },
    setFieldMeasurements(id: string, values: FieldMeasurement[]) {
      fields.set(id, structuredClone(values));
    },
    getFieldMeasurements(id: string) { return structuredClone(fields.get(id) ?? []); },
    /** Replaces one bucket and returns the analysis warnings rebuilt from all buckets (deduplicated, in step order). */
    setWarnings(id: string, bucket: WarningBucket, values: readonly string[]): string[] {
      const buckets = { ...(warningBuckets.get(id) ?? {}), [bucket]: [...values] };
      warningBuckets.set(id, buckets);
      return [...new Set(BUCKET_ORDER.flatMap((b) => buckets[b] ?? []))];
    },
  };
}
export type AnalysisStore = ReturnType<typeof createAnalysisStore>;
