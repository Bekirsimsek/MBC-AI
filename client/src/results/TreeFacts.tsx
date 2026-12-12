import type { PlantRecord } from '@urban2053/shared';
import { treeFacts } from '@urban2053/shared';

/** Spacing, sapling height and yearly growth for a tree, each with its source link; says so when a value has no source. */
export function TreeFacts({ plant }: { plant: PlantRecord }) {
  const facts = treeFacts(plant);
  if (!facts) return null;
  return <dl className="tree-facts">
    {facts.map((f) => <div key={f.label}>
      <dt>{f.label}:</dt>
      <dd>{f.value ?? <span className="muted">Kaynak bulunamadı</span>}
        {f.note && <small> ({f.note})</small>}
        {f.source_url && <> · <a href={f.source_url} target="_blank" rel="noreferrer">kaynak</a></>}</dd>
    </div>)}
  </dl>;
}
