import type { Analysis, DesignDecision } from '@urban2053/shared';
import { designDecisions } from '@urban2053/shared';

const STATUS_TR: Record<DesignDecision['status'], string> = { answered: 'Hesaplandı', partial: 'Kısmen', missing: 'Veri eksik' };

/** The six street design decisions, each with its sources and, when data is missing, the input that completes it. */
export function DesignDecisions({ analysis }: { analysis: Analysis }) {
  const decisions = designDecisions(analysis);
  if (!decisions) return null;
  const missing = decisions.filter((d) => d.status !== 'answered' && d.unlock);
  return <section className="result-card design-decisions" aria-labelledby="decisions-heading">
    <h3 id="decisions-heading">Tasarım kararları</h3>
    <ol className="decision-list">
      {decisions.map((d) => <li key={d.id} className={`decision decision-${d.status}`}>
        <div className="decision-head"><h4>{d.question}</h4><span className={`status-pill status-${d.status}`}>{STATUS_TR[d.status]}</span></div>
        <p className="decision-answer">{d.answer}</p>
        {(d.detail.length > 0 || d.sources.length > 0) && <details className="decision-more">
          <summary>Neden ve kaynak</summary>
          {d.detail.length > 0 && <ul>{d.detail.map((line) => <li key={line}>{line}</li>)}</ul>}
          {d.sources.length > 0 && <p className="note">Kaynak: {d.sources.join(' · ')}</p>}
        </details>}
        {d.unlock && <p className="decision-unlock"><strong>Tamamlamak için:</strong> {d.unlock}</p>}
      </li>)}
    </ol>
    {missing.length > 0 && <p className="note">Eksik bilgileri girip "Seçenekleri hazırla" ile yeniden hesaplatınca kararlar güncellenir.</p>}
  </section>;
}
