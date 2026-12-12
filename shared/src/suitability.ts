/**
 * Is a drawn lot suitable for greening at all, and which uses can it take? Deterministic, from the measured areas,
 * the climate-filtered catalog and the prototype minimum area. "Suitable" means no blocker was found in the data;
 * soil, ownership and underground lines are still checked on site.
 */
import { landUsePlants, PROTOTYPE_MIN_AREA_M2 } from './scenarios.js';
import type { ClimateSummary, Measurement, PlantCandidate } from './schemas.js';

export type LandOption = 'trees_fruit' | 'trees_non_fruit' | 'agriculture_open_field' | 'agriculture_greenhouse';

export interface Suitability {
  /** true: suitable, false: not suitable, null: cannot be decided yet (no drawing). */
  suitable: boolean | null;
  /** Plain Turkish reasons, most important first. */
  reasons: string[];
  /** Options the climate rules out, with the reason; options not listed are open. */
  blocked: Partial<Record<LandOption, string>>;
}

const fmt = (v: number): string => String(v >= 100 ? Math.round(v) : Math.round(v * 100) / 100).replace('.', ',');

const OPTION_PLANTS: Record<LandOption, (plants: PlantCandidate[]) => PlantCandidate[]> = {
  trees_fruit: (p) => landUsePlants('trees', 'fruit', p),
  trees_non_fruit: (p) => landUsePlants('trees', 'non_fruit', p),
  agriculture_open_field: (p) => landUsePlants('agriculture', null, p, 'open_field'),
  agriculture_greenhouse: (p) => landUsePlants('agriculture', null, p, 'greenhouse'),
};

const OPTION_TR: Record<LandOption, string> = {
  trees_fruit: 'meyve ağaçlarının',
  trees_non_fruit: 'gölge ve süs ağaçlarının',
  agriculture_open_field: 'açık tarım ürünlerinin',
  agriculture_greenhouse: 'sera ürünlerinin',
};

export function siteSuitability(measurements: Measurement[], climate: ClimateSummary | null, plants: PlantCandidate[]): Suitability {
  const value = (key: Measurement['key']) => measurements.find((m) => m.key === key)?.value ?? null;
  const candidate = value('candidate_area');
  const site = value('site_area');
  if (candidate === null || site === null) return { suitable: null, reasons: ['Önce alanı haritada çizip kaydedin.'], blocked: {} };
  if (candidate <= 0) {
    return { suitable: false, reasons: ['Dokunulmayacak olarak işaretlediğiniz yerler alanın tamamını kaplıyor; yeşillendirilecek yer kalmıyor.'], blocked: {} };
  }
  if (candidate < PROTOTYPE_MIN_AREA_M2) {
    return {
      suitable: false,
      reasons: [`Kullanılabilir alan yalnız ${fmt(candidate)} m²; ağaç veya bostan için en az ${fmt(PROTOTYPE_MIN_AREA_M2)} m² gerekir (örnek değer).`],
      blocked: {},
    };
  }
  const blocked: Partial<Record<LandOption, string>> = {};
  if (climate) {
    for (const option of Object.keys(OPTION_PLANTS) as LandOption[]) {
      // A greenhouse shelters crops from the open-air climate, so the climate filter does not rule it out.
      if (option === 'agriculture_greenhouse') continue;
      const group = OPTION_PLANTS[option](plants);
      if (group.length > 0 && group.every((p) => p.fit === 'excluded')) {
        blocked[option] = `Bu yerin iklimine (soğuk veya kuraklık) katalogdaki ${OPTION_TR[option]} hiçbiri uymuyor.`;
      }
    }
  }
  const openOptions = (Object.keys(OPTION_PLANTS) as LandOption[]).filter((o) => !blocked[o] && OPTION_PLANTS[o](plants).length > 0);
  if (plants.length > 0 && openOptions.length === 0) {
    return { suitable: false, reasons: ['Bu yerin iklimine katalogdaki ağaç ve ürünlerin hiçbiri uymuyor.', ...Object.values(blocked)], blocked };
  }
  const reasons = [`Yeşillendirilebilecek ${fmt(candidate)} m² alan var.`];
  if (site - candidate > 0.5) reasons.push(`Dokunulmayacak ${fmt(site - candidate)} m² alan hesaba katılmadı.`);
  reasons.push(climate ? 'Bölgenin iklimi en az bir yeşillendirme seçeneğine uyuyor.' : 'Bölgenin iklim verisi olmadığı için yalnız alanın büyüklüğüne bakıldı.');
  return { suitable: true, reasons, blocked };
}
