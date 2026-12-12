import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import lotFixture from '../../../shared/fixtures/lot.analysis.json' with { type: 'json' };
import plantsCatalog from '../../../server/data/catalog/plants.json' with { type: 'json' };
import { AnalysisSchema, DesignParamsSchema, type Analysis, type PlantRecord, type Suitability } from '@urban2053/shared';
import { LandUseStep } from '../PreferencesStep';
import { chosenOption, lotReady, lotSuitability } from '../lotSuitability';

const lot = (): Analysis => AnalysisSchema.parse(structuredClone(lotFixture));
const catalog = plantsCatalog as PlantRecord[];
const params = DesignParamsSchema.parse({});
const render = (suitability: Suitability, p = params) => renderToString(<LandUseStep params={p} onParamsChange={() => undefined} suitability={suitability} />);

describe('lot suitability gate', () => {
  it('finds the lot fixture suitable and asks the greening options', () => {
    const s = lotSuitability(lot(), catalog);
    expect(s.suitable).toBe(true);
    const html = render(s);
    expect(html).toContain('Bu alan yeşillendirmeye uygun görünüyor');
    expect(html).toContain('Ağaç');
    expect(html).toContain('Tarım');
  });

  it('says plainly why a tiny lot is not suitable and hides the options', () => {
    const analysis = lot();
    analysis.measurements = analysis.measurements.map((m) => (m.key === 'candidate_area' || m.key === 'site_area' ? { ...m, value: 2 } : m));
    const s = lotSuitability(analysis, catalog);
    expect(s.suitable).toBe(false);
    const html = render(s);
    expect(html).toContain('Bu alan yeşillendirmeye uygun değil');
    expect(html).toContain('2 m²');
    expect(html).not.toContain('Kullanım');
    expect(lotReady({ ...params, land_use: 'trees', tree_kind: 'fruit' }, s)).toBe(false);
  });

  it('waits for the drawing before deciding', () => {
    expect(lotSuitability(null, null).suitable).toBeNull();
    expect(render(lotSuitability(null, null))).not.toContain('Kullanım');
  });

  it('disables an option the climate rules out and explains it on the card', () => {
    const s: Suitability = { suitable: true, reasons: ['ok'], blocked: { trees_fruit: 'Soğuk.' } };
    const html = render(s, { ...params, land_use: 'trees' });
    expect(html).toContain('Uygun değil: Soğuk.');
    expect(html).toMatch(/value="fruit"[^>]*disabled|disabled[^>]*value="fruit"/);
    expect(lotReady({ ...params, land_use: 'trees', tree_kind: 'fruit' }, s)).toBe(false);
    expect(lotReady({ ...params, land_use: 'trees', tree_kind: 'non_fruit' }, s)).toBe(true);
  });

  it('maps each complete choice to one option', () => {
    expect(chosenOption({ ...params, land_use: 'agriculture', farming: 'greenhouse' })).toBe('agriculture_greenhouse');
    expect(chosenOption({ ...params, land_use: 'trees' })).toBeNull();
  });
});
