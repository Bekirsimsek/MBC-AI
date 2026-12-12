import { TreeFacts } from './TreeFacts';
import { landUsePlants, type Analysis } from '@urban2053/shared';
import { firstValid } from './explain';
import { plainReasons, plantFacts, plantWarning, startChecklist } from './plain';

/** Simple lot result: what can be planted (with concrete facts), why a plan failed, and what to do first. */
export function LandUsePlan({ analysis }: { analysis: Analysis }) {
  const scenario = analysis.scenarios[0] ?? null;
  const valid = firstValid(analysis);
  const landUse = analysis.params.land_use;
  const plants = landUse ? landUsePlants(landUse, analysis.params.tree_kind, analysis.plant_candidates, analysis.params.farming) : [];
  const usable = plants.filter((plant) => plant.fit !== 'excluded');
  const excluded = plants.length - usable.length;
  const heading = landUse === 'agriculture' ? (analysis.params.farming === 'greenhouse' ? 'Serada yetiştirilebilecek ürünler' : 'Ekilebilecek ürünler') : analysis.params.tree_kind === 'fruit' ? 'Dikilebilecek meyve ağaçları' : 'Dikilebilecek ağaçlar';
  const steps = startChecklist(analysis);
  return <>
    {!valid && scenario && scenario.invalid_reasons.length > 0 && <section className="result-card" aria-labelledby="why-heading">
      <h3 id="why-heading">Neden olmadı?</h3>
      <ul className="plain-list">{plainReasons(scenario.invalid_reasons).map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </section>}
    {plants.length > 0 && <section className="result-card" aria-labelledby="trees-heading">
      <h3 id="trees-heading">{heading}</h3>
      {usable.length === 0 ? <p>Bu yerin iklimine katalogdaki seçeneklerin hiçbiri uymadı; nedenleri "Ayrıntılar" bölümünde.</p> : <ul className="tree-list">{usable.map((plant) => {
        const warning = plantWarning(plant, analysis);
        return <li key={plant.id}>
          <span className="tree-name">{plant.name_tr}</span>
          {plant.fit === 'suitable' && <span className="status-badge fit-suitable">Bu iklime uygun</span>}
          <ul className="fact-chips">{plantFacts(plant).map((fact) => <li key={fact}>{fact}</li>)}</ul>
          <TreeFacts plant={plant} />
          {warning && <small className="plant-warning"><span aria-hidden="true">⚠ </span>{warning}</small>}
          {plant.allergen_note && <small className="plant-note">{plant.allergen_note}</small>}
        </li>;
      })}</ul>}
      {excluded > 0 && <p className="note">{excluded} seçenek bu yerin iklimine uymadığı için listeye alınmadı.</p>}
    </section>}
    {steps.length > 0 && <section className="result-card" aria-labelledby="before-heading">
      <h3 id="before-heading">Başlamadan önce</h3>
      <ol className="check-steps">{steps.map((item) => <li key={item}>{item}</li>)}</ol>
    </section>}
  </>;
}
