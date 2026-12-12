import { describe, expect, it } from 'vitest';
import street from '../../fixtures/street.analysis.json';
import { AiPhotoAnalysisSchema, aiPhotoAnalysisJsonSchema } from '../index.js';

const { status: _s, model: _m, user_corrections: _u, ...aiPart } = street.photo as Record<string, unknown>;

function collectTypes(node: unknown, out: Set<string>) {
  if (Array.isArray(node)) node.forEach((n) => collectTypes(n, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'type' && typeof v === 'string') out.add(v);
      collectTypes(v, out);
    }
  }
}

describe('AiPhotoAnalysisSchema', () => {
  it('accepts the fixture AI response', () => {
    expect(AiPhotoAnalysisSchema.safeParse(aiPart).success).toBe(true);
  });

  it('rejects an intervention outside the catalog (T16)', () => {
    const bad = JSON.parse(JSON.stringify(aiPart)) as { recommended_interventions: { intervention_id: string }[] };
    bad.recommended_interventions[0]!.intervention_id = 'fountain';
    expect(AiPhotoAnalysisSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects extra properties such as a numeric width', () => {
    expect(AiPhotoAnalysisSchema.safeParse({ ...aiPart, sidewalk_width_m: 2.5 }).success).toBe(false);
  });

  it('JSON schema has no numeric fields and forbids additional properties', () => {
    const json = aiPhotoAnalysisJsonSchema();
    const types = new Set<string>();
    collectTypes(json, types);
    expect(types.has('number')).toBe(false);
    expect(types.has('integer')).toBe(false);
    expect((json as { additionalProperties?: boolean }).additionalProperties).toBe(false);
  });
});
