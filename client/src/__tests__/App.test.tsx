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
});

describe('alan tercihleri', () => {
  it('asks only tree or agriculture for a lot, then fruit or non-fruit for trees', async () => {
    const { PreferencesStep } = await import('../PreferencesStep');
    const { initialWizardState } = await import('../wizardState');
    const noop = () => {};
    const base = initialWizardState.params;
    const html = renderToString(<PreferencesStep mode="polygon" goal="balanced" params={base} onGoalChange={noop} onParamsChange={noop} />);
    expect(html).toContain('Ağaç');
    expect(html).toContain('Tarım');
    expect(html).not.toContain('Yaya geçiş genişliği');
    expect(html).not.toContain('Meyveli ağaç');
    const trees = renderToString(<PreferencesStep mode="polygon" goal="balanced" params={{ ...base, land_use: 'trees' }} onGoalChange={noop} onParamsChange={noop} />);
    expect(trees).toContain('Meyveli ağaç');
    expect(trees).toContain('Meyvesiz ağaç');
    const corridor = renderToString(<PreferencesStep mode="corridor" goal="balanced" params={base} onGoalChange={noop} onParamsChange={noop} />);
    expect(corridor).toContain('Yaya geçiş genişliği');
  });
});
