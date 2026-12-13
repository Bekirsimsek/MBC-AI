import type { Analysis } from '@urban2053/shared';

/**
 * Saved demos the presenter can open without a network. The server has no list endpoint,
 * so the names here must match files in server/data/demo/ (GET /api/demo/:name).
 */
export type DemoEntry = {
  name: string;
  title: string;
  text: string;
  /** True for made-up fixture data: it must never be presented as a real field analysis. */
  fixture: boolean;
};

export const DEMOS: DemoEntry[] = [
  {
    name: 'ornek-arazi',
    title: 'Örnek boş arazi (İstanbul)',
    text: 'Yaklaşık 600 m² boş arazi, içinde korunan bir bölüm. Sonuç kartlarını ve şemaları ağ olmadan göstermek için; iklim verisi içermez.',
    fixture: true,
  },
];

export const DEMO_BADGE_TR = 'Kayıtlı demo';

/** Fixture data is marked by its entry or by the server's own id/label, whichever says so. */
export function isFixtureDemo(analysis: Analysis, entry: DemoEntry | null): boolean {
  if (entry?.fixture) return true;
  return analysis.id.startsWith('fixture') || /fixture/i.test(analysis.location.label ?? '');
}

/** Plain sentences shown on top of a saved demo's result, so it is never mistaken for a live result. */
export function demoNotice(analysis: Analysis, entry: DemoEntry | null): string[] {
  const lines = ['Bu sonuç önceden kaydedilmiş bir analizdir; şu an canlı hesaplanmadı. Açılırken harita, iklim, yapay zekâ ve uydu servisleri çağrılmadı.'];
  if (isFixtureDemo(analysis, entry)) lines.push('Örnek veri: gerçek bir saha analizi değildir, yalnız ekranları göstermek içindir. İklim ve uydu bilgisi içermez.');
  return lines;
}
