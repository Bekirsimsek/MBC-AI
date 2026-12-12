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
