import type React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { soilUnavailable, summarizeNdvi, type SoilSummary } from '@urban2053/shared';
import { EarthFacts } from '../results/EarthFacts';

const ndvi = summarizeNdvi({ mean: 0.42, median: 0.4, valid_pixels: 900, percentile_2: 0.1, percentile_98: 0.7 }, { id: 'S2', datetime: '2026-05-20T08:00:00Z', cloud_pct: 0.4 });
const soil: SoilSummary = { status: 'ok', clay_pct: 33.4, sand_pct: 27.3, silt_pct: 39.3, ph: 7.6, organic_carbon_g_per_kg: 18.4, texture: 'clay_loam',
  texture_tr: 'Killi tın', ph_class_tr: 'Hafif bazik (alkali)', depth_label: '0–30 cm', note_tr: '250 m modelden tahmin.', source_tr: 'ISRIC SoilGrids 2.0', source_url: 'https://www.isric.org/explore/soilgrids' };
const html = (el: React.ReactElement) => renderToString(el).replaceAll('<!-- -->', '');

describe('ölçülmüş bitki örtüsü ve toprak', () => {
  it('shows plain conclusions without technical numbers', () => {
    const h = html(<EarthFacts ndvi={ndvi} soil={soil} scope="lot" />);
    expect(h).toContain('Seyrek bitki örtüsü var');
    expect(h).toContain('Mayıs 2026');
    expect(h).toContain('Killi tınlı, suyu iyi tutan');
    expect(h).not.toMatch(/NDVI|0,40|pH|SoilGrids|USGS|250 m/);
  });
  it('mentions limey soil only when it matters', () => {
    expect(html(<EarthFacts ndvi={null} soil={{ ...soil, ph: 8.1 }} scope="lot" />)).toContain('kireçli');
  });
  it('hides a card whose data did not come back', () => {
    const h = html(<EarthFacts ndvi={ndvi} soil={{ ...soilUnavailable(), status: 'no_data' }} scope="lot" />);
    expect(h).toContain('Seyrek bitki örtüsü var');
    expect(h).not.toContain('Toprak');
    expect(html(<EarthFacts ndvi={null} soil={soilUnavailable()} scope="region" />)).toBe('');
    expect(html(<EarthFacts ndvi={null} soil={null} scope="lot" />)).toBe('');
  });
});
