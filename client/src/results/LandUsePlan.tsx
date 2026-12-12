import { landUsePlants, type Analysis } from '@urban2053/shared';
import { FIT_TR } from './format';
import { firstValid } from './explain';

/** Simple lot result: suitable tree groups (non-fruit only), what to check first and why a plan failed. */
export function LandUsePlan({ analysis }: { analysis: Analysis }) {
  const scenario = analysis.scenarios[0] ?? null;
  const valid = firstValid(analysis);
  const landUse = analysis.params.land_use;
  const trees = landUse ? landUsePlants(landUse, analysis.params.tree_kind, analysis.plant_candidates, analysis.params.farming) : [];
  const showTrees = trees.length > 0;
  const heading = landUse === 'agriculture' ? 'Denenebilecek ürünler' : analysis.params.tree_kind === 'fruit' ? 'Denenebilecek meyve ağaçları' : 'Denenebilecek ağaçlar';
  const groupWord = landUse === 'agriculture' ? 'ürün grubu' : 'ağaç grubu';
  const usable = trees.filter((plant) => plant.fit !== 'excluded');
  // Short, readable list: the chosen use first (e.g. greenhouse), without repeating the intervention name on every line.
  const checks = (scenario?.conditions ?? [])
    .filter((item) => !item.includes('TODO(kaynak)'))
    .map((item) => item.replace(/^(Kent tarımı \(bostan, sebze bahçesi\)|Ağaçlandırma): /, ''))
    .map((item) => item.charAt(0).toLocaleUpperCase('tr-TR') + item.slice(1))
    .sort((a, b) => Number(b.startsWith('Sera:')) - Number(a.startsWith('Sera:')))
    .slice(0, 7);
  return <>
    {!valid && scenario && scenario.invalid_reasons.length > 0 && <section className="result-card" aria-labelledby="why-heading">
      <h3 id="why-heading">Neden olmadı?</h3>
      <ul className="plain-list">{scenario.invalid_reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </section>}
    {showTrees && <section className="result-card" aria-labelledby="trees-heading">
      <h3 id="trees-heading">{heading}</h3>
      {usable.length === 0 ? <p>Bu koşullarda katalogdaki {landUse === 'agriculture' ? 'ürün gruplarının' : 'ağaçların'} hiçbiri uygun çıkmadı.</p> : <ul className="tree-list">{usable.map((plant) => <li key={plant.id}>
        <span className="tree-name">{plant.name_tr}</span>
        <span className={`status-badge fit-${plant.fit}`}>{FIT_TR[plant.fit]}</span>
        {plant.allergen_note && <small className="plant-note">Not: {plant.allergen_note}</small>}
      </li>)}</ul>}
      {trees.length > usable.length && <p className="note">{trees.length - usable.length} {groupWord} bu iklim veya koşullar için elendi; gerekçeler ayrıntılarda.</p>}
    </section>}
    {checks.length > 0 && <section className="result-card" aria-labelledby="before-heading">
      <h3 id="before-heading">Başlamadan önce kontrol edin</h3>
      <ul className="check-steps">{checks.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>}
  </>;
}
