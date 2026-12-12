import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import lotFixture from '../../../shared/fixtures/lot.analysis.json' with { type: 'json' };
import { AnalysisSchema, type Analysis } from '@urban2053/shared';
import { ResultsStep } from '../ResultsStep';

describe('C9 sonuç ekranı', () => {
  it('renders the corridor fixture with measurements, climate and cross-section', () => {
    const html = renderToString(<ResultsStep analysis={AnalysisSchema.parse(streetFixture) as Analysis} />);
    expect(html).toContain('Ölçümler');
    expect(html).toContain('Koridor kesiti');
    expect(html).toContain('Bilinmiyor');
    expect(html).toContain('Open-Meteo / ERA5');
  });

  it('renders the lot fixture with scenarios and allocation bar', () => {
    const html = renderToString(<ResultsStep analysis={AnalysisSchema.parse(lotFixture) as Analysis} />);
    expect(html).toContain('Senaryo karşılaştırması');
    expect(html).toContain('Alan dağılımı');
    expect(html).toContain('Geçerli');
  });
});
