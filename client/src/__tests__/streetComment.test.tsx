import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import { AnalysisSchema, type Analysis, type PhotoAnalysis } from '@urban2053/shared';
import { getAdvice } from '../api';
import { photoCommentary } from '../lib/photoCommentary';
import { ResultsStep } from '../ResultsStep';

type OkPhoto = Extract<PhotoAnalysis, { status: 'ok' }>;
const street = () => AnalysisSchema.parse(structuredClone(streetFixture)) as Analysis;
const live = (): OkPhoto => ({ ...(street().photo as OkPhoto), model: 'gemini-2.5-flash' });

describe('fotoğraf adımındaki yapay zekâ yorumu', () => {
  it('reads the sidewalk, trees, obstacles and problems in plain Turkish', () => {
    const c = photoCommentary(live());
    const text = c.paragraphs.join(' ');
    expect(c.title).toBe('Yapay zekânın yorumu');
    expect(text).toContain('Kaldırım ve zemin: Örnek veri: beton kaplı kaldırım.');
    expect(text).toContain('Ağaç ve yeşil: fotoğrafta ağaç veya bitki görülmedi.');
    expect(text).toContain('Engeller: Örnek veri: aydınlatma direği.');
    expect(text).toContain('Dikkat çeken sorunlar: Geçirimsiz yüzey');
    expect(text).not.toMatch(/\d/);
  });

  it('says when an obstacle blocks wheelchairs and leaves out obstacles the user removed', () => {
    const photo = live();
    const blocking = { ...photo, obstacles: [{ type: 'araç', description: 'Kaldırıma park etmiş araç', blocks_pedestrians: 'yes' as const }] };
    expect(photoCommentary(blocking).paragraphs.join(' ')).toContain('tekerlekli sandalye');
    const removed = { ...photo, user_corrections: { ...photo.user_corrections, obstacles_removed: ['Örnek veri: aydınlatma direği.'] } };
    expect(photoCommentary(removed).paragraphs.join(' ')).toContain('engel görülmedi');
  });
});

describe('sonuçtaki sokak yorumu', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the advice section on a street result while it loads', () => {
    const html = renderToString(<ResultsStep analysis={street()} streetLabel="Kale Sokak" />);
    expect(html).toContain('Yorum hazırlanıyor');
  });

  it('posts the place and the guess evidence, and returns null when the server cannot be reached', async () => {
    const advice = { source: 'rules', model: null, comment_tr: 'Yorum', recommendations_tr: ['Öneri'], fallback_reason_tr: 'Anahtar yok' };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(advice), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await getAdvice('a 1', { place_label: 'Kale Sokak', street_use_evidence: null })).toEqual(advice);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/analyses/a%201/advice');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ place_label: 'Kale Sokak', street_use_evidence: null });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await getAdvice('a', {})).toBeNull();
  });
});

describe('önerilerin dayanağı', () => {
  it('labels each recommendation with its data, and an unbacked one as a guess', async () => {
    const { AdviceList } = await import('../results/StreetAdvice');
    const advice = { source: 'ai' as const, model: 'g', comment_tr: 'Yorum', recommendations_tr: ['Direği taşıyın.', 'Gölgelik düşünün.'], recommendations_basis: ['photo' as const, 'general' as const], fallback_reason_tr: null };
    const html = renderToString(<AdviceList advice={advice} />).replaceAll('<!-- -->', '');
    expect(html).toContain('Dayanak: fotoğraftaki gözlem');
    expect(html).toContain('Tahmin');
  });
});

describe('genişlik tahminleri', () => {
  it('shows the photo width estimate with its basis and low confidence', async () => {
    const photo = { ...live(), width_estimates: { sidewalk_m: 2, road_m: 11.5, basis: 'Kapıya göre' } };
    expect(photoCommentary(photo).paragraphs.join(' ')).toContain('Genişlik tahmini (fotoğraftan, düşük güven): kaldırım yaklaşık 2 m, yol binadan binaya yaklaşık 11,5 m. Neye göre: Kapıya göre.');
  });

  it('turns the map lookup into geometry extras only when it succeeded', async () => {
    const { mapExtras } = await import('../map/widthLookup');
    const { SIDEWALK_DERIVED_SOURCE } = await import('@urban2053/shared');
    const section = { type: 'LineString' as const, coordinates: [[29, 41], [29, 41.0001]] as [number, number][] };
    const road = { width_m: 11, section, samples_used: 5, samples_total: 6, min_m: 10, max_m: 12, certainty: 'high' as const };
    const street = { street_name: null, carriageway_m: 6, sidewalk_m: 2.5, sidewalk_source: SIDEWALK_DERIVED_SOURCE, has_sidewalk: 'unknown' as const };
    expect(mapExtras({ status: 'done', value: { road, street } })).toEqual({ estimated_road_section: section, map_sidewalk: { width_m: 2.5, from: 'derived' } });
    expect(mapExtras({ status: 'done', value: { road: null, street: { ...street, sidewalk_m: null } } })).toEqual({});
    expect(mapExtras({ status: 'failed', message: 'x' })).toEqual({});
  });
});
