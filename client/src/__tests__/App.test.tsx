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
