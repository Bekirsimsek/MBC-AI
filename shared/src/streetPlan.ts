import { biggestTreeFitting } from './designDecisions.js';
import { plantingPositions } from './geometry.js';
import { CORRIDOR_EXTRA_PEDESTRIAN_M, GOAL_TR } from './scenarios.js';
import { assessBikeLane } from './bikeLane.js';
import { assessSidewalk, treeClearanceM, TREE_PIT_MIN_M, TREE_STRIP_MIN_M } from './sidewalkStandard.js';
import { designScenario, wideningOption } from './streetDesign.js';
import type { Analysis } from './schemas.js';

/**
 * Bird's-eye schematic plan of one sidewalk, drawn from the computed design (no image model). All widths, positions and
 * counts come from the measurements, the regulation table and the scenario engine.
 */
export type PlanBandKind = 'property' | 'walk' | 'strip' | 'bike' | 'bike_buffer' | 'road';
export interface PlanBand {
  kind: PlanBandKind;
  width_m: number | null;
  label: string;
}
export type StripFill = 'trees' | 'planting' | 'pits_paving' | 'paving' | 'none';
export interface StreetPlan {
  length_m: number;
  /** From the building line to the road. */
  bands: PlanBand[];
  fill: StripFill;
  /** Tree (or plant) positions along the street, metres from the start. */
  trees_m: number[];
  pit_m: number;
  obstacles: { start_m: number; end_m: number; reason: string }[];
  plant_name: string | null;
  /** What the plan shows: a scenario, a regulation-renewed sidewalk, or today's sidewalk with nothing to plant. */
  basis: string;
  /** Plain Turkish: the bicycle path drawn in the plan, or why the street gets none. Null when the road width is unknown. */
  bike_note: string | null;
}

const fmt = (v: number): string => String(Math.round(v * 100) / 100).replace('.', ',');
const value = (a: Analysis, key: string): number | null => a.measurements.find((m) => m.key === key)?.value ?? null;

/**
 * The road band. `road_width` is measured building to building, so it is never shown as the carriageway: the carriageway
 * is only given when both sidewalks can be taken off it (both assumed as wide as the drawn one), and then as "yaklaşık".
 */
function roadBand(roadM: number | null, sidewalkEachM: number | null, when = ''): PlanBand {
  if (roadM === null) return { kind: 'road', width_m: null, label: 'Taşıt yolu (genişlik bilinmiyor)' };
  if (sidewalkEachM === null) return { kind: 'road', width_m: null, label: `Yol binadan binaya ${fmt(roadM)} m (taşıt yolu ölçülmedi)` };
  const carriageway = Math.round((roadM - 2 * sidewalkEachM) * 100) / 100;
  if (carriageway <= 0) return { kind: 'road', width_m: null, label: `Yol binadan binaya ${fmt(roadM)} m: iki yana ${fmt(sidewalkEachM)} m kaldırım sığmıyor` };
  return { kind: 'road', width_m: carriageway, label: `Taşıt yolu yaklaşık ${fmt(carriageway)} m${when} (binadan binaya ${fmt(roadM)} m eksi iki kaldırım)` };
}

/**
 * Adds the bicycle path (between the sidewalk and the carriageway) when the street is wide enough; the carriageway is
 * then what is left after two sidewalks and two paths, the same number the design table gives.
 */
export function streetPlan(analysis: Analysis): StreetPlan | null {
  const plan = sidewalkPlan(analysis);
  if (!plan) return null;
  const bike = assessBikeLane(analysis);
  if (bike.status === 'unknown') return { ...plan, bike_note: null };
  if (bike.status === 'too_narrow') return { ...plan, bike_note: bike.summary };
  const bands = plan.bands.filter((b) => b.kind !== 'road');
  bands.push(
    { kind: 'bike', width_m: bike.path_m, label: `Bisiklet yolu ${fmt(bike.path_m)} m (tek yönlü)` },
    { kind: 'bike_buffer', width_m: bike.buffer_m, label: `Emniyet şeridi ${fmt(bike.buffer_m)} m` },
    { kind: 'road', width_m: bike.carriageway_after_m, label: `Taşıt yolu yaklaşık ${fmt(bike.carriageway_after_m!)} m (binadan binaya ${fmt(bike.road_width_m!)} m eksi iki yanda ${fmt(bike.sidewalk_each_m)} m kaldırım ve bisiklet yolu)` },
  );
  return { ...plan, bands, bike_note: bike.summary };
}

function sidewalkPlan(analysis: Analysis): Omit<StreetPlan, 'bike_note'> | null {
  if (analysis.mode !== 'corridor') return null;
  const length = value(analysis, 'corridor_length');
  if (length === null || length <= 0) return null;
  const s = assessSidewalk(analysis.measurements, analysis.params);
  const road = value(analysis, 'road_width');
  const excluded = analysis.geometry?.excluded_intervals ?? [];
  const obstacles = excluded.map((i) => ({ start_m: Math.max(0, i.start_m), end_m: Math.min(length, i.end_m), reason: i.reason }));
  // Trees stand at the pit centre: half a pit at least from every obstacle and street end (whole pit stays clear).
  const c = treeClearanceM(analysis.params.end_clearance_m);

  const scenario = s.planting === 'none' ? null : designScenario(analysis);
  if (scenario?.valid) {
    const width = value(analysis, 'candidate_strip_width') ?? 0;
    const extra = Math.min(CORRIDOR_EXTRA_PEDESTRIAN_M[scenario.goal], width);
    const strip = Math.max(0, width - extra);
    const has = (id: string) => scenario.allocations.find((a) => a.intervention_id === id && ((a.area_m2 ?? 0) > 0 || (a.count ?? 0) > 0));
    const tree = has('tree_planting');
    const plantId = tree?.plant_id ?? has('planting')?.plant_id ?? null;
    const plant = plantId ? analysis.plant_candidates.find((p) => p.id === plantId) ?? null : null;
    const fill: StripFill = tree && has('permeable_paving') ? 'pits_paving' : tree ? 'trees' : has('planting') ? 'planting' : has('permeable_paving') ? 'paving' : 'none';
    const trees = tree ? plantingPositions(length, excluded, c, plant?.spacing_m ?? null) ?? [] : [];
    return {
      length_m: length,
      bands: [
        { kind: 'property', width_m: analysis.params.buffer_m, label: `Bina önü ${fmt(analysis.params.buffer_m)} m` },
        { kind: 'walk', width_m: analysis.params.pedestrian_clear_m + extra, label: `Engelsiz yürüme ${fmt(analysis.params.pedestrian_clear_m + extra)} m` },
        { kind: 'strip', width_m: strip, label: `${fill === 'paving' ? 'Su geçiren şerit' : 'Yeşil şerit'} ${fmt(strip)} m` },
        roadBand(road, s.sidewalk_min_m),
      ],
      fill, trees_m: trees, pit_m: TREE_PIT_MIN_M, obstacles, plant_name: plant?.name_tr ?? null,
      basis: `${GOAL_TR[scenario.goal]} seçenek, bugünkü kaldırım${extra > 0 ? `; yürüme alanı ${fmt(extra * 100)} cm genişletildi, yeşil şerit o kadar daraldı` : ''}`,
    };
  }
  if (s.planting === null) {
    const tree = biggestTreeFitting(analysis.plant_candidates, TREE_STRIP_MIN_M);
    return {
      length_m: length,
      bands: [
        { kind: 'property', width_m: s.required.property_m, label: `Bina önü ${fmt(s.required.property_m)} m` },
        { kind: 'walk', width_m: s.required.net_walk_m, label: `Engelsiz yürüme ${fmt(s.required.net_walk_m)} m` },
        { kind: 'strip', width_m: TREE_STRIP_MIN_M, label: `Ağaç şeridi ${fmt(TREE_STRIP_MIN_M)} m` },
        roadBand(road, s.required.property_m + s.required.net_walk_m + TREE_STRIP_MIN_M, ', iki kaldırım böyle yenilenirse'),
      ],
      fill: tree ? 'trees' : 'planting',
      trees_m: tree ? plantingPositions(length, excluded, c, tree.spacing_m) ?? [] : [],
      pit_m: TREE_PIT_MIN_M, obstacles, plant_name: tree?.name_tr ?? null,
      basis: 'Yönetmeliğe göre yenilenmiş kaldırım (bugünkü kaldırım ölçülmedi)',
    };
  }
  const widen = s.planting === 'none' ? wideningOption(analysis) : null;
  if (widen?.tree) {
    return {
      length_m: length,
      bands: [
        { kind: 'property', width_m: s.required.property_m, label: `Bina önü ${fmt(s.required.property_m)} m` },
        { kind: 'walk', width_m: s.required.net_walk_m, label: `Engelsiz yürüme ${fmt(s.required.net_walk_m)} m` },
        { kind: 'strip', width_m: TREE_STRIP_MIN_M, label: `Yeni ağaç şeridi ${fmt(TREE_STRIP_MIN_M)} m` },
        roadBand(road, widen.target_m, ', iki kaldırım genişlerse'),
      ],
      fill: 'trees', trees_m: plantingPositions(length, excluded, c, widen.tree.spacing_m) ?? [], pit_m: TREE_PIT_MIN_M, obstacles,
      plant_name: widen.tree.name_tr,
      basis: `Öneri: bugünkü ${fmt(widen.sidewalk_now_m)} m kaldırım ${fmt(widen.target_m)} m'ye genişletilirse`,
    };
  }
  if (s.planting !== 'none') return null;
  const total = s.sidewalk_min_m ?? 0;
  return {
    length_m: length,
    bands: [
      { kind: 'walk', width_m: total, label: `Bugünkü kaldırım ${fmt(total)} m (bitki şeridi yok)` },
      roadBand(road, s.sidewalk_min_m),
    ],
    fill: 'none', trees_m: [], pit_m: TREE_PIT_MIN_M, obstacles, plant_name: null,
    basis: 'Bugünkü kaldırım: yürüme alanı korununca bitki şeridi kalmıyor',
  };
}
