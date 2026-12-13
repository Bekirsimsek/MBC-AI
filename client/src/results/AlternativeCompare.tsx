import type { Analysis } from '@urban2053/shared';
import { compareAlternatives } from '@urban2053/shared';

const RANK_TR = { best: 'en iyi', mid: 'orta', worst: 'en geride', equal: 'eşit', unknown: 'veri yok' } as const;

/** Six-criteria comparison of the design alternatives and the most balanced one, never claimed as an optimum. */
export function AlternativeCompare({ analysis }: { analysis: Analysis }) {
  const c = compareAlternatives(analysis);
  if (!c) return null;
  return <section className="result-card alternative-compare" aria-labelledby="alt-heading">
    <h3 id="alt-heading">Tasarım alternatiflerinin karşılaştırması</h3>
    <p className={c.recommended ? 'recommendation' : 'note'}>{c.recommendation}</p>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Alternatif karşılaştırma tablosu">
      <table className="compare-table criteria-table stack-table">
        <thead><tr><th scope="col">Ölçüt</th>{c.alternatives.map((a) => <th scope="col" key={a.scenario_id} className={a.scenario_id === c.recommended ? 'recommended-col' : undefined}>{a.label}{a.scenario_id === c.recommended && <span className="pill">En dengeli</span>}{!a.valid && <span className="status-badge bad">Uygulanamıyor</span>}</th>)}</tr></thead>
        <tbody>{c.criteria.map((cr) => <tr key={cr.id}>
          <th scope="row">{cr.label}<small>{cr.how}</small></th>
          {c.alternatives.map((a) => { const cell = a.cells[cr.id]; return <td key={a.scenario_id} data-label={a.label + (a.scenario_id === c.recommended ? ' (en dengeli)' : '')} className={`rank-${cell.rank}`}>{cell.display}<small>{RANK_TR[cell.rank]}</small></td>; })}
        </tr>)}
        {c.bike && <tr className="bike-row">
          <th scope="row">{c.bike.label}<small>{c.bike.how}</small></th>
          {c.alternatives.map((a) => <td key={a.scenario_id} data-label={a.label} className="rank-equal">{c.bike!.display}<small>{RANK_TR.equal}</small></td>)}
        </tr>}</tbody>
      </table>
    </div>
    {c.bike && <p className="note bike-note">{c.bike.summary}</p>}
    {c.missing.length > 0 && <ul className="note-list">{c.missing.map((m) => <li key={m}>{m.replace(' TODO(kaynak)', '')}</li>)}</ul>}
  </section>;
}
