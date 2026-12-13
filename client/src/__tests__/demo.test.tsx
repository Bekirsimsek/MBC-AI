import { renderToString } from 'react-dom/server';
import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import demoFixture from '../../../server/data/demo/ornek-arazi.json' with { type: 'json' };
import lotFixture from '../../../shared/fixtures/lot.analysis.json' with { type: 'json' };
import { AnalysisSchema, type Analysis } from '@urban2053/shared';
import { getDemo } from '../api';
import { DEMOS, demoNotice, isFixtureDemo } from '../demos';
import { DemoPicker } from '../DemoPicker';
import { ResultsStep } from '../ResultsStep';
import { initialWizardState, wizardReducer } from '../wizardState';

vi.mock('../map/MapView', () => ({ MapView: () => <div>Harita</div> }));
vi.mock('../map/DrawingMap', () => ({ DrawingMap: () => <div>Çizim haritası</div> }));
import { App } from '../App';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const demo = () => AnalysisSchema.parse(structuredClone(demoFixture)) as Analysis;
const clean = (html: string) => html.replaceAll('<!-- -->', '');

describe('Kayıtlı demolar', () => {
  it('lists only demos that exist on the server disk', () => {
    for (const entry of DEMOS) expect(existsSync(new URL(`../../../server/data/demo/${entry.name}.json`, import.meta.url))).toBe(true);
  });

  it('offers saved demos on the first screen without opening a map', () => {
    const html = clean(renderToString(<App />));
    expect(html).toContain('Kayıtlı demolar');
    expect(html).toContain('Canlı sonuç değildir');
  });

  it('labels the sample as fixture data, not a real field analysis', () => {
    const html = clean(renderToString(<DemoPicker onOpen={() => {}} />));
    expect(html).toContain('Örnek boş arazi (İstanbul)');
    expect(html).toContain('Kayıtlı demo');
    expect(html).toContain('gerçek saha analizi değil');
  });

  it('opens a demo straight on the result step with no climate lookup started', () => {
    const state = wizardReducer({ ...initialWizardState, step: 2, error: 'eski' }, { type: 'demo', analysis: demo() });
    expect(state.step).toBe(4);
    expect(state.mode).toBe('polygon');
    expect(state.analysis?.is_demo).toBe(true);
    expect(state.placeLabel).toContain('Örnek veri');
    expect(state.placeLabel).not.toContain('fixture');
    expect(state.climate).not.toBe('loading');
    expect(state.error).toBeNull();
    expect(wizardReducer(state, { type: 'reset' })).toEqual(initialWizardState);
  });

  it('shows the demo notice on the result and hides the satellite check, which needs the network', () => {
    const html = clean(renderToString(<ResultsStep analysis={demo()} demoEntry={DEMOS[0]} />));
    expect(html).toContain('Kayıtlı demo');
    expect(html).toContain('şu an canlı hesaplanmadı');
    expect(html).toContain('gerçek bir saha analizi değildir');
    expect(html).not.toContain('Uydu görüntüsüyle kontrol');
  });

  it('keeps the satellite check on a live lot result', () => {
    const lot = AnalysisSchema.parse({ ...structuredClone(lotFixture), params: { ...lotFixture.params, land_use: 'trees', tree_kind: 'fruit' } }) as Analysis;
    const html = clean(renderToString(<ResultsStep analysis={lot} />));
    expect(html).not.toContain('şu an canlı hesaplanmadı');
    expect(html).toContain('Uydu görüntüsüyle kontrol');
  });

  it('flags fixture data from the server label even without a catalog entry', () => {
    expect(isFixtureDemo(demo(), null)).toBe(true);
    expect(demoNotice({ ...demo(), id: 'saha-1', location: { lat: 41, lon: 29, label: 'Kadıköy' } }, null)).toHaveLength(1);
  });

  it('reads a demo from the local server only and refuses a non-demo record', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(demoFixture), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getDemo('ornek-arazi')).resolves.toMatchObject({ is_demo: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/demo/ornek-arazi');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...demoFixture, is_demo: false }), { status: 200 }));
    await expect(getDemo('ornek-arazi')).rejects.toThrow('demo değil');
  });

  it('shows the server message when a demo file is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message_tr: 'Geçerli kayıtlı demo bulunamadı.' } }), { status: 404 })));
    await expect(getDemo('yok')).rejects.toThrow('Geçerli kayıtlı demo bulunamadı.');
  });
});
