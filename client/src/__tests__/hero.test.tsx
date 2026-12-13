import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../map/MapView', () => ({ MapView: () => <div>Harita</div> }));
vi.mock('../map/DrawingMap', () => ({ DrawingMap: () => <div>Çizim haritası</div> }));

import { App } from '../App';
import { Hero } from '../hero/Hero';
import { HERO_SLIDES, PRODUCT_NAME_TR, PRODUCT_SLOGAN_TR, wrapSlide } from '../hero/heroSlides';

describe('opening carousel', () => {
  it('shows the name and the slogan on the first slide, which is about street design', () => {
    const html = renderToString(<Hero onStart={() => {}} />);
    expect(PRODUCT_NAME_TR).toBe('Kentİz 2053');
    expect(PRODUCT_SLOGAN_TR).toBe('Sokaktan kente, sürdürülebilir tasarım.');
    expect(html).toContain('<h1 class="hero-title hero-name">Kentİz 2053</h1>');
    expect(html).toContain(PRODUCT_SLOGAN_TR);
    expect(HERO_SLIDES[0]?.kicker).toBe('Sürdürülebilir sokak tasarımı');
    expect(HERO_SLIDES[0]?.task).toBe('corridor');
  });

  it('puts tree planting on every slide after the first', () => {
    expect(HERO_SLIDES.length).toBeGreaterThanOrEqual(3);
    for (const slide of HERO_SLIDES.slice(1)) expect(`${slide.kicker} ${slide.title} ${slide.text}`.toLowerCase()).toMatch(/ağaç|orman/);
    expect(HERO_SLIDES.map((s) => s.task)).toEqual(expect.arrayContaining(['polygon', 'scan']));
  });

  it('can be paused and navigated, and hides inactive slides from assistive tech', () => {
    const html = renderToString(<Hero onStart={() => {}} />);
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('>Durdur<');
    expect(html).toContain('aria-label="Önceki görsel"');
    expect(html).toContain('aria-label="Sonraki görsel"');
    expect(html.match(/aria-roledescription="slide"/g)).toHaveLength(HERO_SLIDES.length);
    expect(html.match(/aria-hidden="true" inert=""/g)).toHaveLength(HERO_SLIDES.length - 1);
    expect(html).toContain('Aşağı kaydırın');
  });

  it('draws its pictures inline, so nothing is fetched from outside', () => {
    const html = renderToString(<Hero onStart={() => {}} />);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toContain('<img');
  });

  it('wraps around both ends', () => {
    expect(wrapSlide(3, 1, 4)).toBe(0);
    expect(wrapSlide(0, -1, 4)).toBe(3);
    expect(wrapSlide(1, 1, 4)).toBe(2);
    expect(wrapSlide(0, 1, 0)).toBe(0);
  });

  it('sits above the existing first screen, which keeps a single h1', () => {
    const html = renderToString(<App />);
    expect(html.indexOf('aria-roledescription="carousel"')).toBeLessThan(html.indexOf('Ne yapmak istiyorsunuz?'));
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('id="uygulama"');
  });
});
