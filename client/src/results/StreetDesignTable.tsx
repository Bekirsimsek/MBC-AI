import type { Analysis } from '@urban2053/shared';
import { BASIS_TR, GOAL_TR, streetDesign } from '@urban2053/shared';

/** "Sokağa özel tasarım": each observation of this street → the proposed change → its purpose, with the source. */
export function StreetDesignTable({ analysis }: { analysis: Analysis }) {
  const design = streetDesign(analysis);
  if (!design) return null;
  const links = design.scenario?.valid ? design.scenario.evidence_links ?? [] : [];
  return <section className="result-card street-design" aria-labelledby="street-design-heading">
    <h3 id="street-design-heading">Bu sokağa özel tasarım</h3>
    <p className="note">Fotoğraftaki gözlemler, iklim verisi, harita ve yönetmelik birlikte değerlendirildi. Her satır bu sokakta görülen bir durumu, önerilen dönüşümü ve amacını gösterir; sayılar hesap motorundan gelir.</p>
    {design.rows.length === 0
      ? <p>Tasarım satırı üretmek için yeterli veri yok. Fotoğraf yükleyin ve iklim verisinin gelmesini bekleyin.</p>
      : <div className="table-scroll" tabIndex={0} role="region" aria-label="Sokağa özel tasarım tablosu">
        <table className="design-table">
          <thead><tr><th scope="col">Mevcut durum</th><th scope="col">Önerilen dönüşüm</th><th scope="col">Amaç</th><th scope="col">Dayanak</th></tr></thead>
          <tbody>{design.rows.map((r) => <tr key={`${r.current}|${r.change}`}>
            <td>{r.current}</td><td>{r.change}</td><td>{r.purpose}</td>
            <td><span className={`basis-pill basis-${r.basis}`}>{BASIS_TR[r.basis]}</span><small>{r.source}</small></td>
          </tr>)}</tbody>
        </table>
      </div>}
    {design.photo === 'none' && <p className="note">Fotoğraf yüklenmedi; satırlar yalnız iklim, harita ve yönetmelikten geliyor. Fotoğraf yüklerseniz mevcut ağaçlar, çıplak toprak, zemin ve engeller tasarıma eklenir.</p>}
    {design.photo === 'mock' && <p className="note">Fotoğraf deneme modunda incelendi (deneme verisi); tasarıma ve hesaba katılmadı.</p>}
    {links.length > 0 && <div className="evidence-links">
      <h4>{links.some((l) => l.basis === 'photo') ? 'Yapay zekâ gözlemleri ve iklim verisi hesabı nasıl değiştirdi' : 'İklim verisi hesabı nasıl değiştirdi'} ({GOAL_TR[design.scenario!.goal]} seçenek)</h4>
      <ul>{links.map((l) => <li key={l.observation + l.effect}><strong>{l.basis === 'photo' ? 'Fotoğraf' : 'İklim'}:</strong> {l.observation} → {l.effect}</li>)}</ul>
    </div>}
  </section>;
}
