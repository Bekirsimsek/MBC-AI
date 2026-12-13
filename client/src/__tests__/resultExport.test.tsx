import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import demoFixture from '../../../server/data/demo/ornek-arazi.json' with { type: 'json' };
import lotFixture from '../../../shared/fixtures/lot.analysis.json' with { type: 'json' };
import { AnalysisSchema, type Analysis, type DemoSummary } from '@urban2053/shared';
import { ResultExport, exportFileName, exportJson } from '../results/ResultExport';
import { demoEntryFor } from '../DemoPicker';

const lot = () => AnalysisSchema.parse({ ...structuredClone(lotFixture), is_demo: false }) as Analysis;
const clean = (html: string) => html.replaceAll('<!-- -->', '');

describe('sonucu saklama', () => {
  it('exports the whole analysis as JSON that parses back to the same record', () => {
    const a = lot();
    expect(AnalysisSchema.parse(JSON.parse(exportJson(a)))).toEqual(a);
    expect(exportFileName(a)).toMatch(/^urban2053-\d{4}-\d{2}-\d{2}-[a-zA-Z0-9_-]+\.json$/);
  });
  it('offers the download everywhere and the demo save only on a live result with a valid option', () => {
    const live = clean(renderToString(<ResultExport analysis={lot()} />));
    expect(live).toContain('Sonucu dosya olarak indir');
    expect(live).toContain('Demo adı');
    expect(live).toMatch(/<button[^>]*>Demo olarak kaydet<\/button>/);
    const failed = lot(); failed.scenarios = failed.scenarios.map((s) => ({ ...s, valid: false }));
    const noOption = clean(renderToString(<ResultExport analysis={failed} />));
    expect(noOption).toContain('uygulanabilir seçenek çıkmadı');
    expect(noOption).not.toContain('Demo adı');
    const demo = clean(renderToString(<ResultExport analysis={AnalysisSchema.parse(structuredClone(demoFixture)) as Analysis} />));
    expect(demo).toContain('Sonucu dosya olarak indir');
    expect(demo).toContain('zaten kayıtlı bir demo');
    expect(demo).not.toContain('Demo adı');
  });
});

describe('sunucudaki demo listesi', () => {
  const summary = (over: Partial<DemoSummary>): DemoSummary => ({ name: 'kadikoy-sokak', label: 'Moda Caddesi', mode: 'corridor', fixture: false, created_at: '2026-12-13T08:00:00Z', ...over });
  it('describes a recorded demo from its own record', () => {
    expect(demoEntryFor(summary({}))).toEqual({ name: 'kadikoy-sokak', title: 'Moda Caddesi', text: 'Sokak analizi, 13.12.2026 tarihinde bu bilgisayarda kaydedildi.', fixture: false });
    expect(demoEntryFor(summary({ label: null, mode: 'polygon' })).title).toBe('Arazi analizi (kadikoy-sokak)');
  });
  it('keeps the curated text and the sample label for the bundled sample', () => {
    expect(demoEntryFor(summary({ name: 'ornek-arazi', fixture: true }))).toMatchObject({ title: 'Örnek boş arazi (İstanbul)', fixture: true });
  });
});
