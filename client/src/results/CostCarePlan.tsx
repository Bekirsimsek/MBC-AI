import { useState } from 'react';
import {
  CARE_CLIMATE_NOTE_TR, CARE_OWNER_TR, UNIT_TR, careSchedule, costEstimate, formatTry, type Analysis, type CostItemId,
} from '@urban2053/shared';

const num = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');
const YEAR_TR = { 1: '1. yıl', 2: '2. yıl', 3: '3. yıl' } as const;

/** Reads a Turkish-formatted price ("1.250,50"); empty or invalid text means "not entered". */
export function parsePrice(text: string): number | null {
  const t = text.trim().replace(/\s|₺/g, '').replace(/\./g, '').replace(',', '.');
  if (t === '') return null;
  const v = Number(t);
  return Number.isFinite(v) && v >= 0 ? v : null;
}

/**
 * "Maliyet ve bakım takvimi": approximate build cost (quantities from the plan, sourced or user-entered unit prices)
 * and the first three years of watering and pruning. Every number comes from shared/costPlan.
 */
export function CostCarePlan({ analysis, initialOpen = false, initialEstimate = false }: { analysis: Analysis; initialOpen?: boolean; initialEstimate?: boolean }) {
  const [input, setInput] = useState<Partial<Record<CostItemId, string>>>({});
  // The cost part is optional: closed until the user opens it; general estimates only after the user asks.
  const [showCost, setShowCost] = useState(initialOpen);
  const [estimate, setEstimate] = useState(initialEstimate);
  const prices = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, parsePrice(v ?? '')])) as Partial<Record<CostItemId, number | null>>;
  const est = costEstimate(analysis, prices, { estimate });
  const care = careSchedule(analysis);
  if (!est && !care) return null;
  const lot = analysis.mode === 'polygon';
  return <section className="result-card cost-care" aria-labelledby="cost-heading">
    <h3 id="cost-heading">{care ? 'Bakım takvimi ve maliyet' : 'Maliyet'}</h3>
    {care && <>
      <h4>İlk 3 yılın sulama ve budama takvimi</h4>
      <ol className="care-years">{([1, 2, 3] as const).map((y) => <li key={y}>
        <strong>{YEAR_TR[y]}</strong>
        <ul>{care.filter((t) => t.year === y).map((t) => <li key={t.task_tr}><span className="care-when">{t.when_tr}:</span> {t.task_tr} <a className="care-src" href={t.source_url} target="_blank" rel="noreferrer">kaynak</a></li>)}</ul>
      </li>)}</ol>
      <p className="note">{CARE_CLIMATE_NOTE_TR}</p>
      <p className="care-owner"><strong>Kim bakacak?</strong> {CARE_OWNER_TR}</p>
    </>}
    {est && <div className="cost-toggle no-print">
      <button type="button" className="secondary" aria-expanded={showCost} aria-controls="cost-body" onClick={() => setShowCost(!showCost)}>
        {showCost ? 'Maliyet hesabını gizle' : 'Maliyet hesabını göster (isteğe bağlı)'}
      </button>
    </div>}
    {est && showCost && <div id="cost-body">
    <p className="note">Yaklaşık hesap, ihale bedeli değildir. Adetler {lot ? 'alan' : 'sokak'} planından gelir; birim fiyatlar KDV hariçtir. Kaynağı bulunmayan fiyat boş bırakıldı: kendi birim fiyatınızı yazın ya da genel verilerden tahmin isteyin.</p>
      <div className="estimate-row no-print">
        {estimate
          ? <button type="button" className="secondary" onClick={() => setEstimate(false)}>Tahminleri kaldır</button>
          : <button type="button" className="secondary" onClick={() => setEstimate(true)} disabled={est.estimable.length === 0}>Boş fiyatları genel verilerle tahmini doldur</button>}
        <small>{estimate ? 'Tahmin satırları "Tahmin" etiketiyle ve kaynağıyla gösterilir; kendi fiyatınızı yazarsanız o geçerli olur.'
          : est.estimable.length === 0 ? 'Tahmin edilebilecek boş fiyat yok.' : 'Resmi birim fiyat listelerinden en yakın iş kalemi kullanılır; değer uydurulmaz.'}</small>
      </div>
      <dl className="cost-summary">
        <div className="cost-total"><dt>{est.has_estimates ? 'Tahmini toplam (fiyatı olan kalemler)' : 'Fiyatı belli kalemlerin toplamı'}</dt>
          <dd>{est.priced_total_try === null ? 'Fiyat girilmedi' : <>{formatTry(est.priced_total_try)} <small>+ KDV</small></>}</dd>
          {est.unpriced.length > 0 && <small>{est.unpriced.length} kalem fiyatsız, toplama girmedi</small>}</div>
        {est.trees > 0 && <div><dt>Dikilecek ağaç</dt><dd>{est.trees} adet</dd></div>}
        {est.year1_water_m3 !== null && <div><dt>1. yıl sulama suyu</dt><dd>en fazla {num(est.year1_water_m3)} m³</dd></div>}
      </dl>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Yaklaşık maliyet tablosu">
        <table className="cost-table stack-table">
          <thead><tr><th scope="col">Kalem</th><th scope="col">Miktar</th><th scope="col">Birim fiyat (KDV hariç)</th><th scope="col">Tutar</th></tr></thead>
          <tbody>{est.lines.map((l) => <tr key={l.id} className={l.total_try === null ? 'unpriced' : undefined}>
            <td data-label="Kalem">{l.label_tr}{l.estimated && <span className="estimate-badge">Tahmin</span>}{l.detail_tr && <small>{l.detail_tr}</small>}</td>
            <td data-label="Miktar">{num(l.quantity)} {UNIT_TR[l.unit]}</td>
            <td data-label="Birim fiyat (KDV hariç)">
              <label className="price-input">
                <span className="sr-only">{l.label_tr} birim fiyatı, ₺</span>
                <input className={l.unit_price_try !== null && !l.user_price ? 'has-ref' : undefined} inputMode="decimal" placeholder={l.unit_price_try !== null && !l.user_price ? num(l.unit_price_try) : 'Fiyat girin'}
                  value={input[l.id] ?? ''} onChange={(e) => setInput({ ...input, [l.id]: e.target.value })} />
                <span className="price-print" aria-hidden="true">{l.unit_price_try === null ? '—' : num(l.unit_price_try)}</span>
                <span aria-hidden="true">₺/{UNIT_TR[l.unit]}</span>
              </label>
              {l.basis_tr && <small>{l.source_url ? <a href={l.source_url} target="_blank" rel="noreferrer">{l.basis_tr}</a> : l.basis_tr}</small>}
              {l.caveat_tr && <small className="estimate-caveat">Dikkat: {l.caveat_tr}.</small>}
            </td>
            <td data-label="Tutar">{l.total_try === null ? <span className="muted">Fiyat yok</span> : <strong>{formatTry(l.total_try)}</strong>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="note">Miktarlar: {est.basis_tr}.{est.year1_water_m3 !== null && ' Su miktarı yukarıdaki 1. yıl takviminden hesaplandı.'}</p>
    </div>}
    {!care && lot && analysis.params.land_use === 'agriculture' && <p className="note">Tarım ürünleri için ekim ve hasat takvimi bu sürümde yok; ürünün yetiştirme rehberine bakın.</p>}
  </section>;
}
