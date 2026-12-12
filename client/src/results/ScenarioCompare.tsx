import { GOAL_TR, type Scenario } from '@urban2053/shared';
import { displayValue, interventionLabel } from './format';

const METRIC_ROWS: { key: keyof Scenario['metrics']; label: string }[] = [
  { key: 'planted_m2', label: 'Bitkili alan' },
  { key: 'permeable_m2', label: 'Geçirgen alan' },
  { key: 'pedestrian_m2', label: 'Yaya alanı' },
  { key: 'social_m2', label: 'Sosyal alan' },
  { key: 'candidate_used_m2', label: 'Kullanılan aday alan' },
  { key: 'protected_kept_m2', label: 'Korunan alan (dokunulmaz)' },
];

export function ScenarioCompare({ scenarios }: { scenarios: Scenario[] }) {
  if (scenarios.length === 0) return <section aria-labelledby="scenario-heading" className="result-card"><h3 id="scenario-heading">Senaryo karşılaştırması</h3><p>Senaryo bulunmuyor.</p></section>;
  const interventionIds = [...new Set(scenarios.flatMap((scenario) => scenario.allocations.map((item) => item.intervention_id)))];
  const allocated = (scenario: Scenario, id: string) => scenario.allocations.find((item) => item.intervention_id === id)?.area_m2;
  return <section aria-labelledby="scenario-heading" className="result-card">
    <h3 id="scenario-heading">Senaryo karşılaştırması</h3>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Senaryo karşılaştırma tablosu">
      <table className="compare-table">
        <caption className="sr-only">Senaryoların yan yana alan karşılaştırması (m²)</caption>
        <thead><tr><th scope="col">m²</th>{scenarios.map((scenario) => <th scope="col" key={scenario.id}>{GOAL_TR[scenario.goal]}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Durum</th>{scenarios.map((scenario) => <td key={scenario.id}><span className={scenario.valid ? 'status-badge ok' : 'status-badge bad'}>{scenario.valid ? 'Geçerli' : 'Geçersiz'}</span></td>)}</tr>
          <tr className="group-row"><th scope="rowgroup" colSpan={scenarios.length + 1}>Müdahale alanları</th></tr>
          {interventionIds.map((id) => <tr key={id}><th scope="row">{interventionLabel(id)}</th>{scenarios.map((scenario) => <td key={scenario.id}>{allocated(scenario, id) === undefined ? '—' : displayValue(allocated(scenario, id))}</td>)}</tr>)}
          <tr className="group-row"><th scope="rowgroup" colSpan={scenarios.length + 1}>Göstergeler (bir alan birden çok göstergede sayılabilir)</th></tr>
          {METRIC_ROWS.map((row) => <tr key={row.key}><th scope="row">{row.label}</th>{scenarios.map((scenario) => <td key={scenario.id}>{displayValue(scenario.metrics[row.key])}</td>)}</tr>)}
          <tr><th scope="row">Skor (0–1)</th>{scenarios.map((scenario) => <td key={scenario.id}>{displayValue(scenario.score.value)}</td>)}</tr>
        </tbody>
      </table>
    </div>
    <p className="note">Yaya alanı, aday şeritten veya geçirgen yürüyüş yolundan ayrılan payı da içerir; bu yüzden müdahale alanlarının toplamı kullanılan aday alandan küçük görünebilir.</p>
    <div className="scenario-grid">{scenarios.map((scenario) => <article key={scenario.id} className={scenario.valid ? 'scenario valid' : 'scenario invalid'} aria-labelledby={`${scenario.id}-heading`}>
      <h4 id={`${scenario.id}-heading`}>{GOAL_TR[scenario.goal]} <span className={scenario.valid ? 'status-badge ok' : 'status-badge bad'}>{scenario.valid ? 'Geçerli' : 'Geçersiz'}</span></h4>
      {scenario.invalid_reasons.length > 0 && <p role="alert">Neden: {scenario.invalid_reasons.join(' ')}</p>}
      <h5>Kontroller</h5>
      <ul className="check-list">{scenario.checks.map((check) => <li key={check.name}><span aria-hidden="true">{check.passed ? '✓' : '✗'}</span> <strong>{check.passed ? 'Geçti' : 'Kaldı'}:</strong> {check.name}. {check.detail}</li>)}</ul>
      <details><summary>Koşullar, varsayımlar ve skor formülü</summary>
        {scenario.conditions.length > 0 && <><h5>Koşullar</h5><ul>{scenario.conditions.map((item) => <li key={item}>{item}</li>)}</ul></>}
        {scenario.assumptions.length > 0 && <><h5>Varsayımlar</h5><ul>{scenario.assumptions.map((item) => <li key={item}>{item}</li>)}</ul></>}
        <p>Formül: {scenario.score.formula}</p>
      </details>
    </article>)}</div>
  </section>;
}
