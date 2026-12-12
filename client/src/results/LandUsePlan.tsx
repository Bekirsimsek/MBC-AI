import type { Analysis } from '@urban2053/shared';
import { FIT_TR } from './format';
import { firstValid } from './explain';

/** Simple lot result: suitable tree groups (non-fruit only), what to check first and why a plan failed. */
export function LandUsePlan({ analysis }: { analysis: Analysis }) {
  const scenario = analysis.scenarios[0] ?? null;
  const valid = firstValid(analysis);
  const showTrees = analysis.params.land_use === 'trees' && analysis.params.tree_kind === 'non_fruit';
  const trees = analysis.plant_candidates.filter((plant) => plant.type === 'tree');
  const usable = trees.filter((plant) => plant.fit !== 'excluded');
  const checks = (scenario?.conditions ?? []).filter((item) => !item.includes('TODO(kaynak)')).slice(0, 6);
  return <>
    {!valid && scenario && scenario.invalid_reasons.length > 0 && <section className="result-card" aria-labelledby="why-heading">
      <h3 id="why-heading">Neden olmadı?</h3>
      <ul className="plain-list">{scenario.invalid_reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </section>}
    {showTrees && <section className="result-card" aria-labelledby="trees-heading">
      <h3 id="trees-heading">Denenebilecek ağaçlar</h3>
      {usable.length === 0 ? <p>Bu koşullarda katalogdaki ağaç gruplarının hiçbiri uygun çıkmadı.</p> : <ul className="tree-list">{usable.map((plant) => <li key={plant.id}>
        <span className="tree-name">{plant.name_tr}</span>
        <span className={`status-badge fit-${plant.fit}`}>{FIT_TR[plant.fit]}</span>
        {plant.example_species.length > 0 && <small><em>{plant.example_species.join(', ')}</em></small>}
      </li>)}</ul>}
      {trees.length > usable.length && <p className="note">{trees.length - usable.length} ağaç grubu bu iklim veya koşullar için elendi; gerekçeler ayrıntılarda.</p>}
    </section>}
    {checks.length > 0 && <section className="result-card" aria-labelledby="before-heading">
      <h3 id="before-heading">Başlamadan önce kontrol edin</h3>
      <ul className="check-steps">{checks.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>}
  </>;
}
