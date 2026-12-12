import { z } from 'zod';

/**
 * S1 · AI photo analysis response schema (published by P3).
 * Every object is strict (additionalProperties: false) and every field is required.
 * The only numbers are the rough width estimates in `width_estimates` (decided by the project lead, 12 Dec 2026): they are
 * labelled "fotoğraftan tahmin, düşük güven" and always lose to map and tape values. No areas, counts or percentages.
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

/** Rough widths read from the photo, metres; null when the model cannot see it. Bounds are checked in code. */
export const PhotoWidthEstimatesSchema = z.strictObject({
  sidewalk_m: z.number().nullable(),
  road_m: z.number().nullable(),
  basis: z.string(),
});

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
  // Optional so stored analyses from before this field stay valid (S1 is additive-only after 12 Dec 19:30).
  width_estimates: PhotoWidthEstimatesSchema.optional(),
});

/** What the provider must answer: the same object with width_estimates required. */
export const AiPhotoAnalysisRequestSchema = AiPhotoAnalysisSchema.extend({ width_estimates: PhotoWidthEstimatesSchema });

/** Plausible ranges for photo widths; anything outside is dropped as a misreading (prototype parameter). */
export const PHOTO_SIDEWALK_RANGE_M = [0.3, 15] as const;
export const PHOTO_ROAD_RANGE_M = [2, 80] as const;
export function plausiblePhotoWidths(w: PhotoWidthEstimates | undefined): { sidewalk_m: number | null; road_m: number | null } {
  const inRange = (v: number | null | undefined, [lo, hi]: readonly [number, number]) => (typeof v === 'number' && v >= lo && v <= hi ? Math.round(v * 10) / 10 : null);
  return { sidewalk_m: inRange(w?.sidewalk_m, PHOTO_SIDEWALK_RANGE_M), road_m: inRange(w?.road_m, PHOTO_ROAD_RANGE_M) };
}

/** JSON Schema sent to the AI provider (Gemini responseJsonSchema / Groq json_schema strict). */
export function aiPhotoAnalysisJsonSchema() {
  return z.toJSONSchema(AiPhotoAnalysisRequestSchema);
}

export type AreaType = z.infer<typeof AreaTypeSchema>;
export type Certainty = z.infer<typeof CertaintySchema>;
export type ObservationClass = z.infer<typeof ObservationClassSchema>;
export type AiInterventionId = z.infer<typeof AiInterventionIdSchema>;
export type AiPhotoAnalysis = z.infer<typeof AiPhotoAnalysisSchema>;
export type PhotoWidthEstimates = z.infer<typeof PhotoWidthEstimatesSchema>;
