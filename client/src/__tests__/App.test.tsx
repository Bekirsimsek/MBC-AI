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
  it('renders the product name and Turkish tagline', () => {
    const html = renderToString(<App />);
    expect(html).toContain('URBAN2053');
    expect(html).toContain('Önce alanı anla');
  });

  it('starts with two separate sections: lot greening and street landscape design', () => {
    const html = renderToString(<App />);
    expect(html).toContain('Ne yapmak istiyorsunuz?');
    expect(html).toContain('Boş arazi yeşillendirme');
    expect(html).toContain('Sokak / cadde peyzaj tasarımı');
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
    expect(corridor).toContain('Yayaların rahat yürümesi için boş kalacak genişlik');
  });
});

describe('haritadan seçilen konum', () => {
  it.each([
    [null, '41.196457, 32.625267'],
    ['Merkez, Karabük', 'Merkez, Karabük'],
  ])('arama alanında yer adını veya koordinatları gösterir (%s)', async (label, expected) => {
    const { LocationStep } = await import('../LocationStep');
    const html = renderToString(<LocationStep selectedPosition={{ lat: 41.1964572, lng: 32.6252671 }}
      placeLabel={label} onPositionSelect={() => {}} />);
    expect(html).toContain(`value="${expected}"`);
    expect(html).toContain('Seçilen konum: 41.196457, 32.625267');
  });
});
