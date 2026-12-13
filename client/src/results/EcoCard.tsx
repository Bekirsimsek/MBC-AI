import { ecoCard, type Analysis, type EcoLevel, type EcoRowId } from '@urban2053/shared';
import './ecoCard.css';

const ICON: Record<EcoRowId, string> = { shade: '🌳', carbon: '🍃', water: '💧', pollinator: '🐝' };
const LEVEL_TR: Record<Exclude<EcoLevel, null>, string> = { good: 'İyi', fair: 'Orta', weak: 'Zayıf' };

/** "Ekolojik karne": shade, carbon, rain water and pollinator support of the design, each with its method and sources. */
export function EcoCard({ analysis }: { analysis: Analysis }) {
  const card = ecoCard(analysis);
  if (!card) return null;
  return <section className="result-card eco-card" aria-labelledby="eco-card-heading">
    <div className="eco-head">
      <h3 id="eco-card-heading">Ekolojik karne</h3>
      <span className="eco-estimate">Tahmin</span>
    </div>
    <p className="note">Bu tasarımın doğaya katkısı: {card.basis}. Değerler ağaçlar olgunlaştığındaki durumu gösterir; her satırın nasıl hesaplandığı ve kaynağı altında.</p>
    <ul className="eco-grid">
      {card.rows.map((row) => <li key={row.id} className={`eco-tile${row.level ? ` eco-${row.level}` : ''}`}>
        <div className="eco-tile-head"><span aria-hidden="true">{ICON[row.id]}</span><h4>{row.label}</h4></div>
        <p className="eco-value">{row.value ?? 'Bilinmiyor'}</p>
        {row.level && <p className="eco-level"><strong>{LEVEL_TR[row.level]}</strong>{row.level_text ? `: ${row.level_text}` : ''}</p>}
        <p className="eco-meaning">{row.meaning}</p>
        <details className="eco-method">
          <summary>Nasıl hesaplandı?</summary>
          <p>{row.method}</p>
          <p className="eco-sources">Kaynak: {row.sources.map((s, i) => <span key={s.label}>{i > 0 && ' · '}{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a> : s.label}</span>)}</p>
        </details>
      </li>)}
    </ul>
    {card.notes.map((n) => <p key={n} className="note">{n}</p>)}
  </section>;
}
