/**
 * Bicycle path proposal for a street, from "Bisiklet Yolları Yönetmeliği" (Çevre ve Şehircilik Bakanlığı;
 * Resmî Gazete 12.12.2019, sayı 30976). Deterministic: no network, no randomness.
 *
 * The regulation sets no road width above which a bicycle path is required. So the rule here is geometric: a path is
 * proposed only when, after two regulation sidewalks (with their tree strip) and two one-way separated bicycle paths
 * with their safety distance, a minimum carriageway is still left. Below that width the street is too narrow and the
 * result says why.
 */
import type { Analysis } from './schemas.js';
import { assessSidewalk } from './sidewalkStandard.js';

export const BIKE_REGULATION_SOURCE = 'Bisiklet Yolları Yönetmeliği (Resmî Gazete 12.12.2019, sayı 30976)';
export const BIKE_REGULATION_SHORT_TR = 'Bisiklet yolu yönetmeliği (RG 12.12.2019)';

/**
 * Ek-1 Şekil-2a, 3a and 4a: a one-way separated bicycle path ("ayrılmış bisiklet yolu") is drawn 130 cm wide
 * (20 + 90 + 20); the annex notes the widths in the drawings are minimums.
 */
export const BIKE_PATH_ONE_WAY_M = 1.3;
/**
 * md. 7(2)(b) and Ek-3 Tablo-1: for a car speed limit of 50 km/h, a path between the carriageway and the sidewalk (or at
 * sidewalk level) keeps at least 60 cm from the carriageway's right lane line; at least 100 cm where cars park along it.
 */
export const BIKE_BUFFER_M = 0.6;
export const BIKE_BUFFER_PARKING_M = 1.0;
/**
 * Carriageway that must stay for traffic. Prototype parameter (two 3 m lanes), NOT a regulation value: the bicycle and
 * sidewalk regulations give no minimum carriageway; the municipality decides. TODO(kaynak)
 */
export const MIN_CARRIAGEWAY_M = 6.0;

/**
 * fits: fits even with the 1 m safety distance used next to parked cars.
 * fits_no_parking: fits only with the 60 cm safety distance, so only where no car parks along the path.
 * too_narrow: the street cannot take two paths without cutting the sidewalk or the carriageway.
 * unknown: the building-to-building width is not known.
 */
export type BikeLaneStatus = 'fits' | 'fits_no_parking' | 'too_narrow' | 'unknown';

export interface BikeLaneAssessment {
  status: BikeLaneStatus;
  road_width_m: number | null;
  /** Sidewalk kept on each side: today's sidewalk, never narrower than the regulation sidewalk with a tree strip. */
  sidewalk_each_m: number;
  path_m: number;
  /** Safety distance used in the proposal (60 cm, or 100 cm where it also fits with parking). */
  buffer_m: number;
  /** Building-to-building width needed for two paths (with the 60 cm safety distance). */
  needed_road_m: number;
  /** Same, with the 100 cm safety distance used along parked cars. */
  needed_road_parking_m: number;
  /** Carriageway left with both paths; null unless a path is proposed. */
  carriageway_after_m: number | null;
  /** One plain Turkish sentence: the proposal or why there is none. */
  summary: string;
  notes: string[];
  sources: string[];
}

const round2 = (v: number): number => Math.round(v * 100) / 100;
const fmt = (v: number): string => String(round2(v)).replace('.', ',');
const cm = (v: number): string => String(Math.round(v * 100));

export function assessBikeLane(analysis: Pick<Analysis, 'measurements' | 'params'>): BikeLaneAssessment {
  const s = assessSidewalk(analysis.measurements, analysis.params);
  const road = s.road_width_m;
  // The path never takes the sidewalk's tree strip: today's sidewalk, or the regulation sidewalk with trees if wider.
  const sidewalk = round2(Math.max(s.sidewalk_min_m ?? 0, s.with_trees_m));
  const need = (buffer: number) => round2(2 * (sidewalk + BIKE_PATH_ONE_WAY_M + buffer) + MIN_CARRIAGEWAY_M);
  const needed = need(BIKE_BUFFER_M);
  const neededParking = need(BIKE_BUFFER_PARKING_M);
  const sources = [`${BIKE_REGULATION_SOURCE}, md. 4, md. 7, Ek-1 ve Ek-3`, 'Kaldırım yönetmeliği (RG 7.11.2023)'];
  const rule = `İki yana ${fmt(sidewalk)} m kaldırım, ${fmt(BIKE_PATH_ONE_WAY_M)} m bisiklet yolu ve en az ${cm(BIKE_BUFFER_M)} cm emniyet mesafesi, ortada en az ${fmt(MIN_CARRIAGEWAY_M)} m taşıt yolu için binadan binaya en az ${fmt(needed)} m gerekir.`;
  const notes = [
    rule,
    `Yönetmelik bisiklet yolunu taşıt yolu ile kaldırım arasına, taşıt yönünde tek yönlü olarak koyar ve kaldırımda bisiklet sürülmesine izin vermez; bu yüzden bisiklet yolu kaldırımdaki yürüme alanından ve ağaç şeridinden alınmaz.`,
    `Şehir içi hız sınırı 50 km/sa varsayıldı. Hız 70 km/sa ise emniyet mesafesi en az 100 cm, daha yüksekse 150 cm olur.`,
    `Taşıt yoluna bırakılan ${fmt(MIN_CARRIAGEWAY_M)} m (iki şerit) yönetmelik değeri değil, prototip varsayımıdır; son karar belediyenindir.`,
  ];
  const base = { road_width_m: road, sidewalk_each_m: sidewalk, path_m: BIKE_PATH_ONE_WAY_M, needed_road_m: needed, needed_road_parking_m: neededParking, notes, sources };

  if (road === null) {
    return { ...base, status: 'unknown', buffer_m: BIKE_BUFFER_M, carriageway_after_m: null,
      summary: `Yol genişliği bilinmediği için bisiklet yolu değerlendirilemedi. ${rule}` };
  }
  if (road + 1e-9 < needed) {
    return { ...base, status: 'too_narrow', buffer_m: BIKE_BUFFER_M, carriageway_after_m: null,
      summary: `Bisiklet yolu önerilmedi: yol binadan binaya ${fmt(road)} m, iki yana yönetmeliğe uygun bisiklet yolu için en az ${fmt(needed)} m gerekir (${fmt(needed - road)} m eksik). Bisiklet yolu ancak kaldırımı veya ağaç şeridini daraltarak sığar; bu sokakta yaya ve ağaç önceliklidir. Araç hızı düşükse paylaşımlı yol (taşıtla ortak, yer işaretli) belediyeyle değerlendirilebilir.` };
  }
  const parking = road + 1e-9 >= neededParking;
  const buffer = parking ? BIKE_BUFFER_PARKING_M : BIKE_BUFFER_M;
  const after = round2(road - 2 * (sidewalk + BIKE_PATH_ONE_WAY_M + buffer));
  return { ...base, status: parking ? 'fits' : 'fits_no_parking', buffer_m: buffer, carriageway_after_m: after,
    summary: `Bisiklet yolu önerilir: yol binadan binaya ${fmt(road)} m. İki yana ${fmt(BIKE_PATH_ONE_WAY_M)} m genişliğinde tek yönlü ayrılmış bisiklet yolu, taşıt yolundan ${cm(buffer)} cm emniyet şeridiyle ayrılır; taşıt yoluna ${fmt(after)} m kalır.${parking ? '' : ` Yol boyunca araç parkı varsa emniyet mesafesi 100 cm olmalı; bunun için ${fmt(neededParking)} m gerekir, bu yüzden bisiklet yolu boyunca park kaldırılmalı.`}` };
}
