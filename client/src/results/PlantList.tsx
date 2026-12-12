import type { PlantCandidate } from '@urban2053/shared';
import { FIT_TR } from './format';

function PlantItem({ plant }: { plant: PlantCandidate }) {
  return <li><strong>{plant.name_tr}</strong> <span className={`status-badge fit-${plant.fit}`}>{FIT_TR[plant.fit]}</span>
    {plant.example_species.length > 0 && <small>Örnek türler: {plant.example_species.join(', ')}</small>}
    <small>Adet: {plant.count === null ? 'bilinmiyor (kaynaklı aralık değeri yok)' : plant.count}</small>
    {plant.reasons.length > 0 && <small>{plant.reasons.join(' ')}</small>}
  </li>;
}

export function PlantList({ plants }: { plants: PlantCandidate[] }) {
  const usable = plants.filter((plant) => plant.fit !== 'excluded');
  const excluded = plants.filter((plant) => plant.fit === 'excluded');
  return <section aria-labelledby="plants-heading" className="result-card">
    <h3 id="plants-heading">Bitki grubu önerileri</h3>
    {plants.length === 0 ? <p>Bitki önerisi yok; senaryolar oluşturulduğunda katalogdan filtrelenir.</p> : <>
      {usable.length > 0 ? <ul className="plant-list">{usable.map((plant) => <PlantItem key={plant.id} plant={plant} />)}</ul> : <p>Bu koşullara uygun bitki grubu bulunamadı.</p>}
      {excluded.length > 0 && <details><summary>Hariç tutulan bitki grupları ({excluded.length})</summary><ul className="plant-list">{excluded.map((plant) => <PlantItem key={plant.id} plant={plant} />)}</ul></details>}
    </>}
  </section>;
}
