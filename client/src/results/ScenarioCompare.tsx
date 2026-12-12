import type { Scenario } from '@urban2053/shared';
import { displayValue, interventionLabel } from './format';
import { GOAL_STORY_TR, plainReasons } from './plain';

const METRIC_ROWS: { key: keyof Scenario['metrics']; label: string }[] = [
  { key: 'planted_m2', label: 'Ağaç ve bitki dikilen alan' },
  { key: 'permeable_m2', label: 'Yağmur suyunu toprağa geçiren zemin' },
  { key: 'pedestrian_m2', label: 'Yürüme yoluna eklenen alan' },
  { key: 'social_m2', label: 'Oturma ve buluşma alanı' },
  { key: 'candidate_used_m2', label: 'Düzenlenen toplam alan' },
  { key: 'protected_kept_m2', label: 'Olduğu gibi bırakılan alan' },
];

/** Plain side-by-side view of the three options: what each gives, and whether it can be applied, in words. */
export function ScenarioCompare({ scenarios }: { scenarios: Scenario[] }) {
  if (scenarios.length === 0) return <section aria-labelledby="scenario-heading" className="result-card"><h3 id="scenario-heading">Seçeneklerin karşılaştırması</h3><p>Karşılaştırılacak seçenek yok.</p></section>;
  const interventionIds = [...new Set(scenarios.flatMap((scenario) => scenario.allocations.map((item) => item.intervention_id)))];
  const cell = (scenario: Scenario, id: string): string => {
    const item = scenario.allocations.find((a) => a.intervention_id === id);
    if (!item) return '—';
    if (item.area_m2 !== null) return displayValue(item.area_m2);
    if (item.count !== null) return `${item.count} adet`;
    return 'var';
  };
  const title = (scenario: Scenario) => GOAL_STORY_TR[scenario.goal].title;
  return <section aria-labelledby="scenario-heading" className="result-card">
    <h3 id="scenario-heading">Seçeneklerin karşılaştırması</h3>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Seçenek karşılaştırma tablosu">
      <table className="compare-table">
        <caption className="sr-only">Seçeneklerin yan yana alan karşılaştırması (m²)</caption>
        <thead><tr><th scope="col">m²</th>{scenarios.map((scenario) => <th scope="col" key={scenario.id}>{title(scenario)}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Uygulanabilir mi?</th>{scenarios.map((scenario) => <td key={scenario.id}><span className={scenario.valid ? 'status-badge ok' : 'status-badge bad'}>{scenario.valid ? 'Evet' : 'Hayır'}</span></td>)}</tr>
          <tr className="group-row"><th scope="rowgroup" colSpan={scenarios.length + 1}>Neye ne kadar yer ayrılıyor?</th></tr>
          {interventionIds.map((id) => <tr key={id}><th scope="row">{interventionLabel(id)}</th>{scenarios.map((scenario) => <td key={scenario.id}>{cell(scenario, id)}</td>)}</tr>)}
          <tr className="group-row"><th scope="rowgroup" colSpan={scenarios.length + 1}>Sonuçta ne kazanılıyor?</th></tr>
          {METRIC_ROWS.map((row) => <tr key={row.key}><th scope="row">{row.label}</th>{scenarios.map((scenario) => <td key={scenario.id}>{displayValue(scenario.metrics[row.key])}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
    <p className="note">Aynı yer birden çok satırda görünebilir; örneğin bitki dikilen yer aynı zamanda yağmur suyunu toprağa geçirir. Mevcut yürüme yolu her seçenekte korunur; tablo yalnız ona eklenen genişliği gösterir.</p>
    <div className="scenario-grid">{scenarios.map((scenario) => <article key={scenario.id} className={scenario.valid ? 'scenario valid' : 'scenario invalid'} aria-labelledby={`${scenario.id}-heading`}>
      <h4 id={`${scenario.id}-heading`}>{title(scenario)} <span className={scenario.valid ? 'status-badge ok' : 'status-badge bad'}>{scenario.valid ? 'Uygulanabilir' : 'Uygulanamıyor'}</span></h4>
      {scenario.valid
        ? <p className="plain-scenario">Bu seçenek ölçülerinize sığıyor, yürüme yolunu ve dokunulmayacak yerleri koruyor.</p>
        : <div role="alert" className="plain-scenario"><p>Bu seçenek bu alanda uygulanamıyor, çünkü:</p><ul>{plainReasons(scenario.invalid_reasons).map((reason) => <li key={reason}>{reason}</li>)}</ul></div>}
    </article>)}</div>
  </section>;
}
