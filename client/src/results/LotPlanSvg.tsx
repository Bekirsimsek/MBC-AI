import { useState } from 'react';
import type { Analysis } from '@urban2053/shared';
import { LOT_GRID_NOTE_TR, defaultLotTree, landUsePlants, lotLayout, lotTreeCount } from '@urban2053/shared';

const W = 640;
const PAD = 24;
const fmt = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

/** Bird's-eye schematic of the drawn lot with the trees on a square grid at the chosen tree's catalog spacing. */
export function LotPlanSvg({ analysis }: { analysis: Analysis }) {
  const first = defaultLotTree(analysis);
  const [treeId, setTreeId] = useState<string | null>(first?.tree.id ?? null);
  if (analysis.mode !== 'polygon' || analysis.params.land_use !== 'trees' || !first) return null;
  const options = landUsePlants('trees', analysis.params.tree_kind, analysis.plant_candidates)
    .filter((p) => p.fit !== 'excluded' && p.spacing_m !== null)
    .map((tree) => ({ tree, count: lotTreeCount(analysis, tree) ?? 0 }))
    .filter((x) => x.count > 0);
  const chosen = options.find((o) => o.tree.id === treeId) ?? first;
  const layout = lotLayout(analysis, chosen.tree.spacing_m)!;
  // Fit the width, but keep a small lot from filling the screen: at most 420 px tall.
  const scale = Math.min((W - 2 * PAD) / Math.max(layout.width_m, 1), 420 / Math.max(layout.height_m, 1));
  const H = Math.round(layout.height_m * scale + 2 * PAD + 20);
  const xs = Math.min(...layout.outline.map((p) => p[0]));
  const ys = Math.min(...layout.outline.map((p) => p[1]));
  const px = (p: [number, number]) => `${PAD + (p[0] - xs) * scale},${PAD + (layout.height_m - (p[1] - ys)) * scale}`;
  const r = Math.max(3, (layout.spacing_m / 2) * scale * 0.9);
  const bar = [5, 10, 20, 50, 100].find((m) => m * scale > 60) ?? 100;
  return <section className="result-card lot-plan" aria-labelledby="lot-plan-heading">
    <h3 id="lot-plan-heading">Kuş bakışı şematik alan planı</h3>
    <label className="lot-plan-pick">Ağaç türü
      <select value={chosen.tree.id} onChange={(event) => setTreeId(event.target.value)}>
        {options.map((o) => <option key={o.tree.id} value={o.tree.id}>{o.tree.name_tr}: {o.count} ağaç, {fmt(o.tree.spacing_m!)} m arayla</option>)}
      </select>
    </label>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Şematik alan planı: ${chosen.count} ağaç, ${fmt(chosen.tree.spacing_m!)} m arayla`} className="plan-svg">
      <defs><pattern id="lot-keep" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f3d9d3" /><line x1="0" y1="0" x2="0" y2="6" stroke="#b5523c" strokeWidth="2" /></pattern></defs>
      <polygon points={layout.outline.map(px).join(' ')} fill="#eef5e9" stroke="#176b3a" strokeWidth="2" />
      {layout.holes.map((h, i) => <polygon key={i} points={h.map(px).join(' ')} fill="url(#lot-keep)" stroke="#b5523c" />)}
      {layout.trees.map((t, i) => { const [cx, cy] = px(t).split(',').map(Number); return <circle key={i} cx={cx} cy={cy} r={r} fill="#3f8f3a" fillOpacity="0.75" stroke="#22561f" />; })}
      <line x1={PAD} x2={PAD + bar * scale} y1={H - 12} y2={H - 12} stroke="#333" strokeWidth="2" />
      <text x={PAD + bar * scale + 6} y={H - 8} className="plan-label small">{bar} m</text>
    </svg>
    <ul className="plan-legend">
      <li><span className="swatch tree" />{chosen.count} ağaç: {chosen.tree.name_tr} (daire, ağacın {fmt(chosen.tree.spacing_m!)} m'lik dikim aralığını gösterir)</li>
      {layout.holes.length > 0 && <li><span className="swatch obstacle" />Dokunulmayacak yer</li>}
    </ul>
    <p className="note">Şematik plandır, uygulama projesi değildir. {LOT_GRID_NOTE_TR}</p>
  </section>;
}
