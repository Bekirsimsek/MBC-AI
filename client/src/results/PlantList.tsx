import { TreeFacts } from './TreeFacts';
import type { Analysis, PlantCandidate } from '@urban2053/shared';
import { plantFacts, plantWarning } from './plain';

function PlantItem({ plant, analysis }: { plant: PlantCandidate; analysis: Pick<Analysis, 'climate' | 'params'> }) {
  const warning = plantWarning(plant, analysis);
  return <li>
    <span className="tree-name">{plant.name_tr}</span>
    {plant.fit === 'suitable' && <span className="status-badge fit-suitable">Bu iklime uygun</span>}
    <ul className="fact-chips">{plantFacts(plant).map((fact) => <li key={fact}>{fact}</li>)}</ul>
    <TreeFacts plant={plant} />
    {warning && <small className="plant-warning"><span aria-hidden="true">⚠ </span>{warning}</small>}
    {plant.allergen_note && <small className="plant-note">{plant.allergen_note}</small>}
  </li>;
}

/** Plants in plain words: sun, water and care chips; only real warnings; ruled-out plants apart with the reason. */
/** Cards shown at once; the rest fold away so a long list does not bury the page. */
const SHOWN = 6;

export function PlantList({ plants, analysis, heading = 'Önerilen bitkiler' }: { plants: PlantCandidate[]; analysis: Pick<Analysis, 'climate' | 'params'>; heading?: string }) {
  const usable = plants.filter((plant) => plant.fit !== 'excluded');
  const excluded = plants.filter((plant) => plant.fit === 'excluded');
  return <section aria-labelledby="plants-heading" className="result-card">
    <h3 id="plants-heading">{heading}</h3>
    {plants.length === 0 ? <p>Henüz bitki önerisi yok; seçenekler hazırlanınca burada görünür.</p> : <>
      {usable.length > 0 ? <>
        <ul className="tree-list">{usable.slice(0, SHOWN).map((plant) => <PlantItem key={plant.id} plant={plant} analysis={analysis} />)}</ul>
        {usable.length > SHOWN && <details className="more-plants"><summary>Diğer uygun bitkiler ({usable.length - SHOWN})</summary><ul className="tree-list">{usable.slice(SHOWN).map((plant) => <PlantItem key={plant.id} plant={plant} analysis={analysis} />)}</ul></details>}
      </> : <p>Katalogdaki bitkilerin hiçbiri bu yere uymadı.</p>}
      {excluded.length > 0 && <details><summary>Bu yere uymayan bitkiler ({excluded.length})</summary><ul className="plain-list">{excluded.map((plant) => <li key={plant.id}><strong>{plant.name_tr}:</strong> {plant.reasons[0] ?? 'Bu yerin koşullarına uymuyor.'}</li>)}</ul></details>}
    </>}
  </section>;
}
