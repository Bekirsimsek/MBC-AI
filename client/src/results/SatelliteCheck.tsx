import { useEffect, useState } from 'react';
import type { Analysis, EarthFactsResult, Polygon, SatelliteRequest, SatelliteResult } from '@urban2053/shared';
import { LAND_COVER_TR, photoFacts } from '@urban2053/shared';
import { checkSatellite, getEarthFacts } from '../api';
import { EarthFacts } from './EarthFacts';
import { SatelliteFigure } from './SatelliteFigure';

const CERTAINTY_TR = { low: 'düşük', medium: 'orta', high: 'yüksek' } as const;
const AGREEMENT_TR = { consistent: 'Uyumlu', conflict: 'Çelişki', cannot_tell: 'Bu çözünürlükte anlaşılamıyor' } as const;

export function satelliteRequest(analysis: Analysis, landUseTr: string | null): SatelliteRequest | null {
  const site = analysis.geometry?.site;
  if (!site || site.type !== 'Polygon') return null;
  const f = photoFacts(analysis.photo);
  const notes = f ? [...f.existing_trees, ...f.vegetation, ...f.bare_ground, ...f.impervious, ...f.blocking_obstacles].slice(0, 12) : [];
  return { polygon: site as Polygon, land_use_tr: landUseTr, photo_notes_tr: notes };
}

/** The drawn outline over the satellite image, in the image's own pixel frame. */
function Outline({ result }: { result: SatelliteResult }) {
  const img = result.image!;
  const [x0, y0, x1, y1] = img.bbox_3857;
  const pt = ([x, y]: [number, number]) => `${((x - x0) / (x1 - x0)) * img.width_px},${((y1 - y) / (y1 - y0)) * img.height_px}`;
  return <svg viewBox={`0 0 ${img.width_px} ${img.height_px}`} className="satellite-outline" aria-hidden="true">
    {result.outline_3857.map((ring, i) => <polygon key={i} points={ring.map(pt).join(' ')} fill="none" stroke={i ? '#f59e0b' : '#fde047'} strokeWidth="3" />)}
  </svg>;
}

export function SatelliteCheck({ analysis, landUseTr, initial = null, initialEarth = null }: { analysis: Analysis; landUseTr: string | null; initial?: SatelliteResult | null; initialEarth?: EarthFactsResult | null }) {
  const request = satelliteRequest(analysis, landUseTr);
  if (!request) return null;
  // A late response or a tile event from another selection must never label this polygon.
  return <LotCheck key={JSON.stringify(request)} request={request} initial={initial} initialEarth={initialEarth} />;
}

function LotCheck({ request, initial, initialEarth }: {
  request: SatelliteRequest; initial: SatelliteResult | null; initialEarth: EarthFactsResult | null;
}) {
  const [result, setResult] = useState<SatelliteResult | null>(initial);
  const [earth, setEarth] = useState<EarthFactsResult | null>(initialEarth);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const polygonKey = JSON.stringify(request.polygon);
  // Vegetation and soil come without pressing the button: one cached request per opened result, no image and no AI.
  useEffect(() => {
    if (!polygonKey || initial || initialEarth) return;
    let live = true;
    getEarthFacts({ polygon: JSON.parse(polygonKey) as Polygon }).then((r) => { if (live) setEarth(r); }).catch(() => undefined);
    return () => { live = false; };
  }, [polygonKey, initial, initialEarth]);
  const run = () => {
    setBusy(true); setError(null);
    checkSatellite(request).then(setResult).catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
  };
  const r = result?.reading ?? null;
  return <section className="result-card satellite-check" aria-labelledby="satellite-heading" aria-busy={busy}>
    <h3 id="satellite-heading">Uydu görüntüsüyle kontrol</h3>
    <p className="note">Bitki örtüsü ve toprak bilgileri otomatik gelir. Görüntülü kontrolde alanı haritadaki Uydu katmanında görebilirsiniz. Yapay zekâ, Sentinel-2 görüntüsünü ölçümler ve saha notlarıyla karşılaştırır.</p>
    {!result && earth && <EarthFacts ndvi={earth.ndvi} soil={earth.soil} scope="lot" />}
    {!result && <button type="button" className="secondary" onClick={run} disabled={busy}>{busy ? 'Uydu analizi sürüyor…' : 'Uydu görüntüsüyle kontrol et'}</button>}
    {(busy || result || error) && <SatelliteFigure polygon={request.polygon}>
      {result?.image && <figure className="satellite-figure">
        <div className="satellite-frame">
          <img src={result.image.data_url} alt="Sentinel-2 görüntüsünde seçilen alanın sarı sınırı" width={result.image.width_px} height={result.image.height_px} />
          <Outline result={result} />
        </div>
        <figcaption>Sarı çizgi çizdiğiniz sınır. {result.attribution_tr}</figcaption>
        <p className={`satellite-detail detail-${result.detail}`}><strong>Görüntü ayrıntısı: {result.detail === 'low' ? 'düşük' : 'orta'}.</strong> {result.detail_note_tr}</p>
      </figure>}
    </SatelliteFigure>}
    {error && <p role="alert" className="note">Sentinel-2 analizi · {error}</p>}
    {result && <>
      {result.message_tr && <p className="note" role="status">Sentinel-2 analizi · {result.message_tr}</p>}
      <EarthFacts ndvi={result.ndvi} soil={result.soil} scope="lot" />
      {result.checks_tr && result.checks_tr.length > 0 && <ul className="scan-warnings" role="status">{result.checks_tr.map((c) => <li key={c}>{c}</li>)}</ul>}
      {r && <div className="satellite-reading">
        <h4>Yapay zekânın Sentinel-2 yorumu {result.reading_source === 'mock' ? <span className="badge">Deneme verisi</span> : <span className="badge badge-guess">Görsel yorum, tahmin</span>}</h4>
        <p>{r.summary_tr} <small>(güven: {CERTAINTY_TR[r.certainty]})</small></p>
        {r.land_cover.length > 0 && <ul className="advice-list">{r.land_cover.map((c, i) => <li key={i}><strong>{LAND_COVER_TR[c.kind]}:</strong> {c.where_tr}</li>)}</ul>}
        {r.agreement.length > 0 && <>
          <h4>Sizin bilgilerinizle karşılaştırma</h4>
          <ul className="check-rows">{r.agreement.map((a, i) => <li key={i} className={a.status === 'conflict' ? 'check-no' : a.status === 'consistent' ? 'check-yes' : 'check-unknown'}>
            <span aria-hidden="true">{a.status === 'conflict' ? '✗' : a.status === 'consistent' ? '✓' : '?'}</span>
            <div><strong>{a.topic_tr}: {AGREEMENT_TR[a.status]}</strong><p>{a.note_tr}</p></div>
          </li>)}</ul>
        </>}
        {r.unknowns_tr.length > 0 && <p className="note">Görüntüden anlaşılamayanlar: {r.unknowns_tr.join('; ')}</p>}
        {result.model && result.reading_source === 'ai' && <p className="source-attribution">Yorum: {result.model}, uydu görüntüsünden. Sahada doğrulayın.</p>}
      </div>}
    </>}
  </section>;
}
