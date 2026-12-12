import { z } from 'zod';

/**
 * S1 · AI photo analysis response schema (published by P3).
 * Every object is strict (additionalProperties: false) and every field is required.
 * There are deliberately NO numeric fields: the model must never produce lengths, areas, counts or percentages.
 * Certainty is qualitative (low | medium | high), never a percentage.
 */

export const AreaTypeSchema = z.enum(['street', 'avenue', 'vacant_lot', 'other', 'unknown']);
export const CertaintySchema = z.enum(['low', 'medium', 'high']);

export const ObservationClassSchema = z.enum([
  'road',
  'sidewalk',
  'building_wall',
  'vehicle',
  'tree',
  'vegetation',
  'bare_ground',
  'asphalt_concrete',
  'bench',
  'pole',
  'stairs',
  'ramp',
  'crosswalk',
  'other',
]);

/** The only interventions the model may recommend. Anything else (e.g. "fountain") is rejected (T16). */
export const AiInterventionIdSchema = z.enum([
  'planting',
  'tree_planting',
  'permeable_paving',
  'rain_garden',
  'shade_structure',
  'accessible_walkway',
  'seating',
  'bike_parking',
]);

export const AiPhotoAnalysisSchema = z.strictObject({
  area_type: z.strictObject({
    value: AreaTypeSchema,
    certainty: CertaintySchema,
    evidence: z.string(),
  }),
  observations: z.array(
    z.strictObject({
      class: ObservationClassSchema,
      description: z.string(),
      certainty: CertaintySchema,
    }),
  ),
  obstacles: z.array(
    z.strictObject({
      type: z.string(),
      description: z.string(),
      blocks_pedestrians: z.enum(['yes', 'no', 'unknown']),
    }),
  ),
  candidate_zones: z.array(
    z.strictObject({
      description: z.string(),
      location_hint: z.string(),
      suggested_uses: z.array(AiInterventionIdSchema),
    }),
  ),
  reference_candidates: z.array(
    z.strictObject({
      object: z.string(),
      why_useful: z.string(),
      size_reliability: z.enum(['low', 'medium']),
    }),
  ),
  recommended_interventions: z.array(
    z.strictObject({
      intervention_id: AiInterventionIdSchema,
      rationale: z.string(),
      conditions: z.array(z.string()),
    }),
  ),
  sustainability_issues: z.array(
    z.strictObject({
      issue: z.string(),
      evidence: z.string(),
    }),
  ),
  unknowns: z.array(z.string()),
});

/** JSON Schema sent to the AI provider (Gemini responseJsonSchema / Groq json_schema strict). */
export function aiPhotoAnalysisJsonSchema() {
  return z.toJSONSchema(AiPhotoAnalysisSchema);
}

export type AreaType = z.infer<typeof AreaTypeSchema>;
export type Certainty = z.infer<typeof CertaintySchema>;
export type ObservationClass = z.infer<typeof ObservationClassSchema>;
export type AiInterventionId = z.infer<typeof AiInterventionIdSchema>;
export type AiPhotoAnalysis = z.infer<typeof AiPhotoAnalysisSchema>;
