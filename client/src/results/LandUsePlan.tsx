import { TreeFacts } from './TreeFacts';
import { landUsePlants, lotTreeCount, type Analysis } from '@urban2053/shared';
import { firstValid } from './explain';
import { plainReasons, plantFacts, plantWarning, startChecklist } from './plain';

/** The best options are shown in full; the rest open on request, so the result stays short on a phone. */
const SHOWN = 3;

/** Simple lot result: what can be planted (with concrete facts), why a plan failed, and what to do first. */
export function LandUsePlan({ analysis }: { analysis: Analysis }) {
  const scenario = analysis.scenarios[0] ?? null;
  const valid = firstValid(analysis);
  const landUse = analysis.params.land_use;
  const plants = landUse ? landUsePlants(landUse, analysis.params.tree_kind, analysis.plant_candidates, analysis.params.farming) : [];
  const fitsClimate = plants.filter((plant) => plant.fit !== 'excluded');
  const excluded = plants.length - fitsClimate.length;
  // Trees: how many fit the drawn lot on their catalog spacing; a tree that fits zero times is listed apart.
  const counts = new Map(fitsClimate.map((p) => [p.id, landUse === 'trees' ? lotTreeCount(analysis, p) : null]));
  const usable = fitsClimate.filter((p) => counts.get(p.id) !== 0);
  const tooBig = fitsClimate.filter((p) => counts.get(p.id) === 0);
  const heading = landUse === 'agriculture' ? (analysis.params.farming === 'greenhouse' ? 'Serada yetiştirilebilecek ürünler' : 'Ekilebilecek ürünler') : analysis.params.tree_kind === 'fruit' ? 'Dikilebilecek meyve ağaçları' : 'Dikilebilecek ağaçlar';
  const steps = startChecklist(analysis);
  const plantItem = (plant: (typeof usable)[number]) => {
    const warning = plantWarning(plant, analysis);
    return <li key={plant.id}>
      <span className="tree-name">{plant.name_tr}</span>
      {plant.fit === 'suitable' && <span className="status-badge fit-suitable">Bu iklime uygun</span>}
      {counts.get(plant.id) != null && <p className="lot-count"><strong>Bu alana yaklaşık {counts.get(plant.id)} ağaç sığar</strong> <small>(kare düzen, dikim aralığıyla)</small></p>}
      <ul className="fact-chips">{plantFacts(plant).map((fact) => <li key={fact}>{fact}</li>)}</ul>
      <TreeFacts plant={plant} />
      {warning && <small className="plant-warning"><span aria-hidden="true">⚠ </span>{warning}</small>}
      {plant.allergen_note && <small className="plant-note">{plant.allergen_note}</small>}
    </li>;
  };
  return <>
    {!valid && scenario && scenario.invalid_reasons.length > 0 && <section className="result-card" aria-labelledby="why-heading">
      <h3 id="why-heading">Neden olmadı?</h3>
      <ul className="plain-list">{plainReasons(scenario.invalid_reasons).map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </section>}
    {plants.length > 0 && <section className="result-card" aria-labelledby="trees-heading">
      <h3 id="trees-heading">{heading}</h3>
      {usable.length === 0 ? <p>Bu yerin iklimine katalogdaki seçeneklerin hiçbiri uymadı; nedenleri "Ayrıntılar" bölümünde.</p> : <>
      <ul className="tree-list">{usable.slice(0, SHOWN).map(plantItem)}</ul>
      {usable.length > SHOWN && <details className="more-plants">
        <summary>Diğer {usable.length - SHOWN} seçeneği göster</summary>
        <ul className="tree-list">{usable.slice(SHOWN).map(plantItem)}</ul>
      </details>}
      </>}
      {tooBig.length > 0 && <p className="note">Bu alana sığmayan, daha geniş yer isteyen ağaçlar: {tooBig.map((p) => `${p.name_tr} (${String(p.spacing_m).replace('.', ',')} m arayla)`).join(', ')}.</p>}
      {excluded > 0 && <p className="note">{excluded} seçenek bu yerin iklimine uymadığı için listeye alınmadı.</p>}
    </section>}
    {steps.length > 0 && <section className="result-card" aria-labelledby="before-heading">
      <h3 id="before-heading">Başlamadan önce</h3>
      <ol className="check-steps">{steps.map((item) => <li key={item}>{item}</li>)}</ol>
    </section>}
  </>;
}
