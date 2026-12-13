import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../map/MapView', () => ({
  MapView: () => <div>Harita</div>,
}));

vi.mock('../map/DrawingMap', () => ({
  DrawingMap: () => <div>Çizim haritası</div>,
}));

import { App } from '../App';

describe('App skeleton', () => {
  it('renders the product name and describes it as a decision support system', () => {
    const html = renderToString(<App />);
    expect(html).toContain('Kentİz 2053');
    expect(html).toContain('Sokaktan kente, sürdürülebilir tasarım.');
    expect(html).toContain('karar destek sistemi');
    expect(html).toContain('alternatifleri karşılaştıran ve geleceğin şehirlerini şematik planlarla görselleştiren bir karar destek sistemidir.');
  });

  it('starts with two separate sections: lot greening and street landscape design', () => {
    const html = renderToString(<App />);
    expect(html).toContain('Ne yapmak istiyorsunuz?');
    expect(html).toContain('Boş arazi yeşillendirme');
    expect(html).toContain('Sokak / cadde peyzaj tasarımı');
  });

  it('keeps the first screen clean: no step bar, no prototype label, no footer credit line', () => {
    const html = renderToString(<App />);
    expect(html).not.toContain('Analiz adımları');
    expect(html).not.toContain('>Prototip<');
    expect(html).not.toContain('Harita altlığı');
  });
});

describe('alan tercihleri', () => {
  it('asks only tree or agriculture for a lot, then fruit or non-fruit for trees', async () => {
    const { PreferencesStep } = await import('../PreferencesStep');
    const { initialWizardState } = await import('../wizardState');
    const noop = () => {};
    const base = initialWizardState.params;
    const suitability = { suitable: true, reasons: ['Yeşillendirilebilecek 520 m² alan var.'], blocked: {} };
    const html = renderToString(<PreferencesStep mode="polygon" goal="balanced" params={base} onGoalChange={noop} onParamsChange={noop} suitability={suitability} />);
    expect(html).toContain('Ağaç');
    expect(html).toContain('Tarım');
    expect(html).not.toContain('Yayaların rahat yürümesi');
    expect(html).not.toContain('Meyveli ağaç');
    const trees = renderToString(<PreferencesStep mode="polygon" goal="balanced" params={{ ...base, land_use: 'trees' }} onGoalChange={noop} onParamsChange={noop} suitability={suitability} />);
    expect(trees).toContain('Meyveli ağaç');
    expect(trees).toContain('Meyvesiz ağaç');
    const agri = renderToString(<PreferencesStep mode="polygon" goal="balanced" params={{ ...base, land_use: 'agriculture' }} onGoalChange={noop} onParamsChange={noop} suitability={suitability} />);
    expect(agri).toContain('Sera');
    expect(agri).toContain('Açık tarım');
    expect(agri).not.toContain('Meyveli ağaç');
    const corridor = renderToString(<PreferencesStep mode="corridor" goal="balanced" params={base} onGoalChange={noop} onParamsChange={noop} suitability={suitability} />);
    expect(corridor).toContain('Sokak hangi bölgede?');
    expect(corridor).toContain('Engelsiz yürüme alanı');
  });
});
