import { randomUUID } from 'node:crypto';
import { AnalysisSchema, DesignParamsSchema, type Analysis, type FieldMeasurement } from '@urban2053/shared';

export function createAnalysisStore() {
  const records = new Map<string, Analysis>();
  const fields = new Map<string, FieldMeasurement[]>();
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
  };
}
export type AnalysisStore = ReturnType<typeof createAnalysisStore>;
