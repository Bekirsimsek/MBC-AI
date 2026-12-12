import { describe, expect, it } from 'vitest';
import street from '../../fixtures/street.analysis.json';
import { AiPhotoAnalysisSchema, aiPhotoAnalysisJsonSchema, plausiblePhotoWidths } from '../index.js';

const { status: _s, model: _m, user_corrections: _u, ...aiPart } = street.photo as Record<string, unknown>;

function collectTypes(node: unknown, out: Set<string>) {
  if (Array.isArray(node)) node.forEach((n) => collectTypes(n, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'type' && typeof v === 'string') out.add(v);
      if (k === 'type' && Array.isArray(v)) v.forEach((t) => typeof t === 'string' && out.add(t));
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

  it('JSON schema has numbers only in the photo width estimates and forbids additional properties', () => {
    const json = aiPhotoAnalysisJsonSchema() as { properties: Record<string, unknown>; additionalProperties?: boolean; required?: string[] };
    const { width_estimates, ...rest } = json.properties;
    const types = new Set<string>();
    collectTypes(rest, types);
    expect(types.has('number')).toBe(false);
    expect(types.has('integer')).toBe(false);
    const widthTypes = new Set<string>();
    collectTypes(width_estimates, widthTypes);
    expect(widthTypes.has('number')).toBe(true);
    expect(json.required).toContain('width_estimates');
    expect(json.additionalProperties).toBe(false);
  });

  it('keeps old analyses without width estimates valid and drops implausible widths', () => {
    expect(AiPhotoAnalysisSchema.safeParse(aiPart).success).toBe(true);
    expect(plausiblePhotoWidths({ sidewalk_m: 2.34, road_m: 400, basis: 'kapı' })).toEqual({ sidewalk_m: 2.3, road_m: null });
    expect(plausiblePhotoWidths(undefined)).toEqual({ sidewalk_m: null, road_m: null });
  });
});
