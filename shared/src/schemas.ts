import { z } from 'zod';
import { AiInterventionIdSchema, AiPhotoAnalysisSchema, AreaTypeSchema } from './aiSchema.js';

/**
 * S1 data contract (published by P3). Every type is derived with z.infer; never hand-write these types.
 * Bump CONTRACT_VERSION on every backward-incompatible change and open the PR as "[contract] ...".
 * Units: SI, with the unit in the field name (length_m, area_m2, temp_c, precip_mm). Unknown = null, never 0.
 */
export const CONTRACT_VERSION = 1;

// ---------- Enums ----------

export const GeometryModeSchema = z.enum(['corridor', 'polygon']);
export const GoalSchema = z.enum(['balanced', 'ecological', 'social']);
export const MeasureMethodSchema = z.enum(['field', 'map', 'photo_calibrated', 'ai_observation']);
export const IrrigationSchema = z.enum(['yes', 'no', 'unknown']);
export const LightSchema = z.enum(['sun', 'part', 'shade', 'unknown']);
export const PlantFitSchema = z.enum(['suitable', 'conditional', 'excluded']);
export const YesNoUnknownSchema = z.enum(['yes', 'no', 'unknown']);
export const LowMediumHighSchema = z.enum(['low', 'medium', 'high']);

export { AreaTypeSchema };

// ---------- GeoJSON (WGS84, [lon, lat]) ----------

export const PositionSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

export const LineStringSchema = z.object({
  type: z.literal('LineString'),
  coordinates: z.array(PositionSchema).min(2),
});

/** Structural check only (closed rings of 4+ positions). Area, kinks and size limits are checked by geometry.ts (C2). */
export const PolygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(PositionSchema).min(4)).min(1),
});

// ---------- Geometry and design parameters ----------

export const ExcludedIntervalSchema = z
  .object({
    start_m: z.number().nonnegative(),
    end_m: z.number().nonnegative(),
    reason: z.string().min(1),
  })
  .refine((i) => i.end_m > i.start_m, { message: 'Aralığın bitişi başlangıcından büyük olmalı.', path: ['end_m'] });

export const SiteGeometrySchema = z.object({
  site: z.union([PolygonSchema, LineStringSchema]), // polygon lot or corridor centre line
  sections: z.array(LineStringSchema), // corridor cross-section lines (sidewalk width)
  protected: z.array(PolygonSchema), // areas to keep (polygon mode)
  excluded_intervals: z.array(ExcludedIntervalSchema), // corridor: entrances, poles, stops
  road_sections: z.array(LineStringSchema).optional(), // corridor: road cross-section, building line to building line (optional)
  estimated_road_section: LineStringSchema.optional(), // corridor: building-to-building line estimated from OSM footprints
  // corridor: sidewalk width read from OSM (a width tag, or half of what the tagged carriageway leaves between buildings)
  // corridor: rough widths from the photo AI (lowest priority, labelled); set by the server after a photo analysis
  photo_widths: z.object({ sidewalk_m: z.number().positive().nullable(), road_m: z.number().positive().nullable() }).optional(),
  map_sidewalk: z.object({ width_m: z.number().positive().max(30), from: z.enum(['osm_tag', 'derived']) }).optional(),
});

/** Prototype design parameters, not regulation. Defaults come from docs/plan.md. */
export const DESIGN_PARAM_DEFAULTS = {
  pedestrian_clear_m: 1.8,
  buffer_m: 0.2,
  end_clearance_m: 1.0,
  allow_vehicle_conversion: false,
  irrigation: 'unknown',
  light: 'unknown',
  land_use: null,
  tree_kind: null,
  farming: null,
  street_use: 'residential',
} as const;

/** Corridor only: the zoning use of the street, which sets the regulation's sidewalk minimums. */
export const StreetUseSchema = z.enum(['residential', 'mixed_commercial', 'industrial', 'central_business', 'public_services']);

/** Polygon (vacant lot) only: what the user wants the lot used for. null = not asked (corridor, old analyses). */
export const LandUseSchema = z.enum(['trees', 'agriculture']);
/** Only with land_use "trees": fruit-bearing or non-fruit (shade/ornamental) trees. */
export const TreeKindSchema = z.enum(['fruit', 'non_fruit']);
/** Only with land_use "agriculture": greenhouse or open-field farming. */
export const FarmingSchema = z.enum(['greenhouse', 'open_field']);

export const DesignParamsSchema = z.object({
  pedestrian_clear_m: z.number().positive().default(DESIGN_PARAM_DEFAULTS.pedestrian_clear_m),
  buffer_m: z.number().nonnegative().default(DESIGN_PARAM_DEFAULTS.buffer_m),
  end_clearance_m: z.number().nonnegative().default(DESIGN_PARAM_DEFAULTS.end_clearance_m),
  allow_vehicle_conversion: z.boolean().default(DESIGN_PARAM_DEFAULTS.allow_vehicle_conversion),
  irrigation: IrrigationSchema.default(DESIGN_PARAM_DEFAULTS.irrigation),
  light: LightSchema.default(DESIGN_PARAM_DEFAULTS.light),
  land_use: LandUseSchema.nullable().default(DESIGN_PARAM_DEFAULTS.land_use),
  tree_kind: TreeKindSchema.nullable().default(DESIGN_PARAM_DEFAULTS.tree_kind),
  farming: FarmingSchema.nullable().default(DESIGN_PARAM_DEFAULTS.farming),
  street_use: StreetUseSchema.default(DESIGN_PARAM_DEFAULTS.street_use),
});

// ---------- Measurements ----------

export const MeasurementKeySchema = z.enum([
  'site_area',
  'protected_area',
  'candidate_area',
  'corridor_length',
  'effective_length',
  'sidewalk_width_min',
  'sidewalk_width_max',
  'candidate_strip_width',
  'road_width', // corridor only, when the road was drawn across or measured
]);
export const MeasurementUnitSchema = z.enum(['m', 'm2']);

export const MeasurementSchema = z.object({
  key: MeasurementKeySchema,
  value: z.number().nonnegative().nullable(),
  unit: MeasurementUnitSchema,
  method: MeasureMethodSchema,
  source: z.string().min(1), // e.g. "Harita çizimi (Turf.js, WGS84)"
  uncertainty: z.string().nullable(), // text, never a percentage
  conflict_with: z.array(MeasureMethodSchema), // filled when sources differ by >15 %; never averaged
});

/** A value the user measured on site (tape measure). Zero or negative is rejected (T4). */
export const FieldMeasurementSchema = z.object({
  key: MeasurementKeySchema,
  value: z.number().positive(),
  unit: MeasurementUnitSchema,
  note: z.string().nullable(),
});

// ---------- Climate ----------

export const CLIMATE_SOURCE = 'Open-Meteo Historical Weather API (ERA5)' as const;

export const ClimatePeriodSchema = z.object({ start: z.iso.date(), end: z.iso.date() });

export const ClimateSummarySchema = z.object({
  source: z.literal(CLIMATE_SOURCE),
  period: ClimatePeriodSchema,
  annual_precip_mm: z.number().nonnegative().nullable(),
  summer_precip_mm: z.number().nonnegative().nullable(),
  hottest_month_mean_max_c: z.number().nullable(),
  coldest_month_mean_min_c: z.number().nullable(),
  abs_min_c: z.number().nullable(),
  hot_days_over_30_per_year: z.number().nonnegative().nullable(),
  aridity_index: z.number().nonnegative().nullable(), // annual precipitation / annual ET0
  grid_note: z.string(), // "~25 km ızgara, kentsel mikroklima yansımaz"
});

/** Shape of the Open-Meteo archive "daily" block that summarizeClimate reads. Missing days are null. */
export const OpenMeteoDailySchema = z.object({
  time: z.array(z.iso.date()),
  temperature_2m_max: z.array(z.number().nullable()),
  temperature_2m_min: z.array(z.number().nullable()),
  precipitation_sum: z.array(z.number().nullable()),
  et0_fao_evapotranspiration: z.array(z.number().nullable()),
});

// ---------- Catalog (values are entered by a human with sources; agents never invent them) ----------

export const CatalogSourceSchema = z.object({ field: z.string().min(1), url: z.url() });

export const PlantTypeSchema = z.enum(['tree', 'shrub', 'groundcover', 'grass', 'perennial', 'vegetable']);

export const PlantRecordSchema = z.object({
  id: z.string().min(1),
  name_tr: z.string().min(1),
  example_species: z.array(z.string()),
  type: PlantTypeSchema,
  mature_width_m: z.number().positive().nullable(),
  min_strip_width_m: z.number().positive().nullable(),
  spacing_m: z.number().positive().nullable(),
  min_temp_c: z.number().nullable(),
  water_need: LowMediumHighSchema.nullable(),
  light: z.array(LightSchema.exclude(['unknown'])),
  maintenance: LowMediumHighSchema.nullable(),
  native_tr: YesNoUnknownSchema,
  invasive_risk: YesNoUnknownSchema,
  edible: YesNoUnknownSchema.default('unknown'), // gives an edible crop (fruit, nut, vegetable); "yes" needs a source
  greenhouse: YesNoUnknownSchema.default('unknown'), // named as a greenhouse crop by a source; "yes" needs a source
  // Additive (13 Dec): the source's "Attracts" field lists bees, butterflies or pollinators; "yes" needs a source.
  pollinator: YesNoUnknownSchema.default('unknown'),
  allergen_note: z.string().nullable(), // health note: allergy or toxicity, sourced
  // Trees: height of the sapling at planting, metres (nursery stock standard), sourced; null when no source.
  planting_height_m: z.object({ min: z.number().positive(), max: z.number().positive() }).nullable().default(null),
  // Trees: height growth class from a source that defines it in m/year (see TREE_GROWTH_PER_YEAR_M); null when no source.
  growth_rate: LowMediumHighSchema.nullable().default(null),
  sources: z.array(CatalogSourceSchema),
});

export const InterventionCategorySchema = z.enum(['planted', 'permeable', 'pedestrian', 'social', 'water']);

export const InterventionSchema = z.object({
  id: z.string().min(1),
  name_tr: z.string().min(1),
  category: InterventionCategorySchema,
  min_area_m2: z.number().positive().nullable(), // prototype parameter, not regulation
  min_width_m: z.number().positive().nullable(), // prototype parameter, not regulation
  counts_as: z.array(InterventionCategorySchema),
  requires: z.array(z.string()),
  needs_permission: z.boolean(),
  sources: z.array(CatalogSourceSchema),
});

export const PlantCandidateSchema = PlantRecordSchema.extend({
  fit: PlantFitSchema,
  reasons: z.array(z.string()),
  count: z.number().int().nonnegative().nullable(),
});

export const PlantContextSchema = z.object({
  mode: GeometryModeSchema,
  candidate_strip_width_m: z.number().nonnegative().nullable(),
  irrigation: IrrigationSchema,
  light: LightSchema,
});

// ---------- Photo analysis (AI output + server metadata) ----------

export const UserCorrectionsSchema = z.object({
  area_type: AreaTypeSchema.nullable(),
  obstacles_removed: z.array(z.string()),
  obstacles_added: z.array(z.string()),
});

export const ErrorDetailSchema = z.object({ code: z.string().min(1), message_tr: z.string().min(1) });

export const PhotoAnalysisSchema = z.discriminatedUnion('status', [
  AiPhotoAnalysisSchema.extend({
    status: z.literal('ok'),
    model: z.string().min(1), // "mock" results are labelled "Deneme verisi" in the UI
    user_corrections: UserCorrectionsSchema,
  }),
  z.object({
    status: z.literal('failed'),
    model: z.string().min(1),
    error: ErrorDetailSchema,
  }),
]);

// ---------- Scenarios ----------

/**
 * Photo observations the scenario engine uses (from a live AI photo analysis, never from mock results).
 * Only descriptions and intervention ids: no number from the language model enters the engine here.
 */
export const PhotoFactsSchema = z.object({
  model: z.string().min(1),
  blocking_obstacles: z.array(z.string()),
  existing_trees: z.array(z.string()),
  vegetation: z.array(z.string()),
  bare_ground: z.array(z.string()),
  impervious: z.array(z.string()),
  recommended: z.array(AiInterventionIdSchema),
});

export const EvidenceLinkSchema = z.object({
  basis: z.enum(['photo', 'climate']),
  observation: z.string().min(1),
  effect: z.string().min(1),
});

export const AllocationSchema = z.object({
  intervention_id: z.string().min(1),
  area_m2: z.number().nonnegative().nullable(),
  length_m: z.number().nonnegative().nullable(),
  count: z.number().int().nonnegative().nullable(),
  // Additive (12 Dec): catalog plant chosen for a planting allocation, so water need and tree facts can be looked up.
  plant_id: z.string().nullable().optional(),
});

export const ScenarioSchema = z.object({
  id: z.string().min(1),
  goal: GoalSchema,
  valid: z.boolean(),
  invalid_reasons: z.array(z.string()),
  allocations: z.array(AllocationSchema),
  metrics: z.object({
    planted_m2: z.number().nonnegative(),
    permeable_m2: z.number().nonnegative(),
    pedestrian_m2: z.number().nonnegative(),
    social_m2: z.number().nonnegative(),
    protected_kept_m2: z.number().nonnegative(),
    candidate_used_m2: z.number().nonnegative(),
  }),
  checks: z.array(z.object({ name: z.string().min(1), passed: z.boolean(), detail: z.string() })),
  score: z.object({ value: z.number(), formula: z.string().min(1) }),
  conditions: z.array(z.string()),
  assumptions: z.array(z.string()),
  // Additive (12 Dec): which photo observation or climate fact changed this scenario, and how.
  evidence_links: z.array(EvidenceLinkSchema).optional(),
});

export const ScenarioInputSchema = z.object({
  mode: GeometryModeSchema,
  goal: GoalSchema,
  params: DesignParamsSchema,
  measurements: z.array(MeasurementSchema),
  excluded_intervals: z.array(ExcludedIntervalSchema),
  climate: ClimateSummarySchema.nullable(),
  plant_candidates: z.array(PlantCandidateSchema),
  interventions: z.array(InterventionSchema),
  // Additive (12 Dec): structured photo observations for the engine; null without a live photo analysis.
  photo_facts: PhotoFactsSchema.nullable().optional(),
});

// ---------- Analysis (one record per site) ----------

export const LocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  label: z.string().nullable(),
});

export const AnalysisSchema = z.object({
  id: z.string().min(1),
  created_at: z.iso.datetime({ offset: true }),
  is_demo: z.boolean(),
  location: LocationSchema,
  mode: GeometryModeSchema,
  area_type: z.object({
    value: AreaTypeSchema,
    source: z.enum(['user', 'ai']),
    confirmed: z.boolean(),
  }),
  goal: GoalSchema,
  geometry: SiteGeometrySchema.nullable(),
  params: DesignParamsSchema,
  measurements: z.array(MeasurementSchema),
  photo: PhotoAnalysisSchema.nullable(), // the photo itself is never stored, only the AI output
  climate: ClimateSummarySchema.nullable(),
  plant_candidates: z.array(PlantCandidateSchema),
  scenarios: z.array(ScenarioSchema),
  warnings: z.array(z.string()),
});

// ---------- Errors ----------

/** HTTP error body used by every endpoint (S3). */
export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message_tr: z.string().min(1),
    details: z.unknown().optional(),
  }),
});

// ---------- Types (always z.infer) ----------

export type GeometryMode = z.infer<typeof GeometryModeSchema>;
export type Goal = z.infer<typeof GoalSchema>;
export type MeasureMethod = z.infer<typeof MeasureMethodSchema>;
export type Position = z.infer<typeof PositionSchema>;
export type LineString = z.infer<typeof LineStringSchema>;
export type Polygon = z.infer<typeof PolygonSchema>;
export type ExcludedInterval = z.infer<typeof ExcludedIntervalSchema>;
export type SiteGeometry = z.infer<typeof SiteGeometrySchema>;
export type DesignParams = z.infer<typeof DesignParamsSchema>;
export type LandUse = z.infer<typeof LandUseSchema>;
export type TreeKind = z.infer<typeof TreeKindSchema>;
export type Farming = z.infer<typeof FarmingSchema>;
export type StreetUse = z.infer<typeof StreetUseSchema>;
export type DesignParamsInput = z.input<typeof DesignParamsSchema>;
export type MeasurementKey = z.infer<typeof MeasurementKeySchema>;
export type Measurement = z.infer<typeof MeasurementSchema>;
export type FieldMeasurement = z.infer<typeof FieldMeasurementSchema>;
export type ClimateSummary = z.infer<typeof ClimateSummarySchema>;
export type OpenMeteoDaily = z.infer<typeof OpenMeteoDailySchema>;
export type PlantRecord = z.infer<typeof PlantRecordSchema>;
export type Intervention = z.infer<typeof InterventionSchema>;
export type PlantCandidate = z.infer<typeof PlantCandidateSchema>;
export type PlantContext = z.infer<typeof PlantContextSchema>;
export type UserCorrections = z.infer<typeof UserCorrectionsSchema>;
export type ErrorDetail = z.infer<typeof ErrorDetailSchema>;
export type PhotoAnalysis = z.infer<typeof PhotoAnalysisSchema>;
export type Allocation = z.infer<typeof AllocationSchema>;
export type PhotoFacts = z.infer<typeof PhotoFactsSchema>;
export type EvidenceLink = z.infer<typeof EvidenceLinkSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;
export type ScenarioInput = z.infer<typeof ScenarioInputSchema>;
export type Location = z.infer<typeof LocationSchema>;
export type Analysis = z.infer<typeof AnalysisSchema>;
export type ApiError = z.infer<typeof ApiErrorSchema>;

/** One saved demo as GET /api/demo lists it; `fixture` marks made-up sample data. */
export const DemoSummarySchema = z.object({
  name: z.string(),
  label: z.string().nullable(),
  mode: GeometryModeSchema,
  fixture: z.boolean(),
  created_at: z.string(),
});
export type DemoSummary = z.infer<typeof DemoSummarySchema>;
