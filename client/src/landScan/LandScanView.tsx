import { useCallback, useState } from 'react';
import type { LatLngLiteral } from 'leaflet';
import type { LandScan, LandScanCell, NdviSummary, ScanBBox, SoilSummary } from '@urban2053/shared';
import { geocode, requestLandScan, type GeocodeResult } from '../api';
import { ScanMap } from './ScanMap';
import { EarthFacts } from '../results/EarthFacts';
import { CLASS_COLOR, CLASS_LABEL_TR, DATA_STATUS_TR, SCAN_ORDER, cellFacts, firstInterestingCell, scanHeadline, selectionStatus } from './scanView';

/** Result panel for a finished scan: legend with counts, the chosen cell's reasons, region notes and sources. */
export type InspectCell = (cell: LandScanCell) => void;

export function ScanResult({ scan, warnings, selected, onCellSelect, onInspectCell, ndvi = null, soil = null }: { scan: LandScan; warnings: string[]; selected: { row: number; col: number } | null; onCellSelect: (cell: { row: number; col: number }) => void; onInspectCell?: InspectCell; ndvi?: NdviSummary | null; soil?: SoilSummary | null }) {
  const cell = scan.cells.find((c) => c.row === selected?.row && c.col === selected?.col) ?? null;
  const good = scan.cells.filter((c) => c.class !== 'unsuitable');
  return (
    <section className="scan-result" aria-labelledby="scan-result-heading">
      <div className="summary-card">
        <div className="summary-head"><h2 id="scan-result-heading">Tarama sonucu</h2><span className="badge">Ön tarama, kesin tespit değil</span><button type="button" className="print-button" onClick={() => window.print()}>Yazdır / PDF kaydet</button></div>
        <p>{scanHeadline(scan)}</p>
        <ul className="plan-legend scan-legend" aria-label="Renklerin anlamı">
          {SCAN_ORDER.map((k) => <li key={k}><span className="swatch" style={{ background: CLASS_COLOR[k] }} aria-hidden="true" />{CLASS_LABEL_TR[k]}: <strong>{scan.counts[k]}</strong> parça</li>)}
        </ul>
        <small>Her parça yaklaşık {scan.cell_size_m} m × {scan.cell_size_m} m. Bölge {String(scan.area_km2).replace('.', ',')} km². Haritada bir parçaya tıklayın ya da aşağıdaki listeden seçin.</small>
      </div>
      {warnings.length > 0 && <ul className="scan-warnings" role="status">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
      {cell && <article className="scan-cell" aria-live="polite">
        <h3><span className={`scan-class scan-class-${cell.class}`}>{CLASS_LABEL_TR[cell.class]}</span> · Parça {cell.row + 1}-{cell.col + 1}</h3>
        <ul className="fact-chips">{cellFacts(cell).map((f) => <li key={f}>{f}</li>)}</ul>
        <h4>Neden?</h4>
        <ul className="scan-reasons">{cell.reasons_tr.map((r) => <li key={r}>{r}</li>)}</ul>
        {onInspectCell && <div className="scan-inspect"><button type="button" className="btn btn-primary" onClick={() => onInspectCell(cell)}>Bu parçayı boş arazi olarak incele</button><p className="note">Parça Boş arazi yeşillendirme bölümüne çizilmiş olarak aktarılır; orada ağaç sayısı, plan, fotoğraf ve uydu kontrolü yapılır.</p></div>}
      </article>}
      {good.length > 0 && <details className="details-panel">
        <summary>Uygun parçaların listesi ({good.length})</summary>
        <div className="details-body"><ul className="scan-cell-list">{good.map((c) => <li key={`${c.row}-${c.col}`}><button type="button" aria-pressed={c.row === selected?.row && c.col === selected?.col} onClick={() => onCellSelect({ row: c.row, col: c.col })}>Parça {c.row + 1}-{c.col + 1} · {CLASS_LABEL_TR[c.class]}</button></li>)}</ul></div>
      </details>}
      {(ndvi?.status === 'ok' || soil?.status === 'ok') && <div className="scan-notes">
        <h3>Bölgenin bitki örtüsü ve toprağı</h3>
        <p className="note">Parça renkleri bu verilerle değişmez; bölge geneli için ek bilgidir.</p>
        <EarthFacts ndvi={ndvi} soil={soil} scope="region" />
      </div>}
      <div className="scan-notes">
        <h3>Bölgenin iklimi</h3>
        <ul>{scan.climate_notes_tr.map((n) => <li key={n}>{n}</li>)}</ul>
        <h3>Bilmeniz gerekenler</h3>
        <ul>{scan.notes_tr.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
      <details className="details-panel">
        <summary>Veri kaynakları ve eşikler</summary>
        <div className="details-body">
          <ul>{DATA_STATUS_TR(scan).map((d) => <li key={d}>{d}</li>)}</ul>
          <table className="scan-params"><thead><tr><th>Eşik</th><th>Değer</th><th>Dayanak</th></tr></thead>
            <tbody>{scan.parameters.map((p) => <tr key={p.key}><td>{p.note_tr.split('.')[0]}</td><td>{String(p.value).replace('.', ',')} {p.unit}</td><td>{p.note_tr.split('. ').slice(1).join('. ') || '—'}{p.url && <> <a href={p.url} target="_blank" rel="noreferrer">kaynak</a></>}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

export function LandScanView({ onInspectCell }: { onInspectCell?: InspectCell } = {}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [flyTo, setFlyTo] = useState<LatLngLiteral | null>(null);
  const [selection, setSelection] = useState<ScanBBox | null>(null);
  const [scan, setScan] = useState<LandScan | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [earth, setEarth] = useState<{ ndvi: NdviSummary | null; soil: SoilSummary | null }>({ ndvi: null, soil: null });
  const [selected, setSelected] = useState<{ row: number; col: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = selectionStatus(selection);

  const onSelect = useCallback((bbox: ScanBBox | null) => { setSelection(bbox); setScan(null); setSelected(null); setError(null); }, []);

  async function search() {
    const q = query.trim();
    if (!q) { setError('Aramak için bir yer adı yazın.'); return; }
    setSearching(true); setError(null);
    try {
      const found = await geocode(q);
      setResults(found);
      if (found.length === 0) setError(`"${q}" bulunamadı. İlçe ve ili birlikte yazın (ör. "Polatlı, Ankara").`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Yer aranamadı.'); }
    finally { setSearching(false); }
  }

  async function run() {
    if (!selection || !status.ok) return;
    setLoading(true); setError(null);
    try {
      const answer = await requestLandScan(selection);
      setScan(answer.scan); setWarnings(answer.warnings); setEarth({ ndvi: answer.ndvi ?? null, soil: answer.soil ?? null });
      const first = firstInterestingCell(answer.scan);
      setSelected(first ? { row: first.row, col: first.col } : null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tarama yapılamadı.'); }
    finally { setLoading(false); }
  }

  return (
    <section className="wizard-step land-scan" aria-labelledby="scan-heading">
      <div>
        <h2 id="scan-heading">Hangi bölgeyi tarayalım?</h2>
        <p>Haritada en fazla 2 km × 2 km bir dikdörtgen seçin. Bölgeyi küçük parçalara böler; her parça için su kaynaklarına uzaklık, eğim, iklim ve bugünkü kullanıma bakarak <strong>tarıma</strong> mı <strong>ağaçlandırmaya</strong> mı uygun olduğunu gösteririz.</p>
        <p className="prototype-note">Bu bir ön taramadır, kesin tespit değildir. Parçalar toprak verisi olmadan sınıflanır; bölge için uydudan ölçülen bitki örtüsü ve 250 m'lik model toprak bilgisi ayrıca gösterilir. Karar vermeden önce toprak analizi ve saha incelemesi gerekir.</p>
      </div>
      <div className="location-search">
        <label htmlFor="scan-query">Yer ara</label>
        <div className="location-search-controls">
          <input id="scan-query" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void search(); }} placeholder="İlçe, köy veya mahalle" />
          <button type="button" onClick={() => void search()} disabled={searching}>{searching ? 'Aranıyor…' : 'Ara'}</button>
        </div>
      </div>
      {results.length > 0 && <ul aria-label="Arama sonuçları">{results.map((r) => <li key={`${r.lat}:${r.lon}`}><button type="button" onClick={() => { setFlyTo({ lat: r.lat, lng: r.lon }); setQuery(r.label ?? query); setResults([]); }}>{r.label ?? 'İsimsiz yer'}</button></li>)}</ul>}
      <ScanMap selection={selection} onSelect={onSelect} scan={scan} selectedCell={selected} onCellSelect={setSelected} flyTo={flyTo} />
      <p role="status" className={status.ok ? 'scan-status' : 'scan-status muted'}>{scan ? 'Tarama tamamlandı. Yeni bir bölge için dikdörtgeni yeniden çizin.' : status.text}</p>
      {!scan && <div><button type="button" className="btn btn-primary" onClick={() => void run()} disabled={!status.ok || loading}>{loading ? 'Taranıyor…' : 'Bölgeyi tara'}</button></div>}
      {loading && <p role="status" className="loading-note">Harita, yükseklik ve iklim verisi alınıyor; harita sunucusu yoğunsa yedek sunucular denenir, bu bir dakikaya kadar sürebilir…</p>}
      {error && <p role="alert" className="error-banner">{error}</p>}
      {scan && <ScanResult scan={scan} warnings={warnings} selected={selected} onCellSelect={setSelected} onInspectCell={onInspectCell} ndvi={earth.ndvi} soil={earth.soil} />}
    </section>
  );
}
