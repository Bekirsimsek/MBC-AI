import type { Analysis, PlanBand } from '@urban2053/shared';
import { streetPlan } from '@urban2053/shared';

const W = 900;
const LEFT = 8;
const PX_PER_M = 26;
const ROAD_DRAWN_M = 4; // the road is only drawn as context, shortened
const MIN_BAND_PX = 16;
/** Rough width of a 13 px bold label; only sizes the box drawn behind it. */
const labelWidth = (text: string) => Math.ceil(text.length * 7.8) + 10;
const FILL: Record<PlanBand['kind'], string> = { property: '#e7e2d8', walk: '#d9d9d9', strip: '#cfe8c4', road: '#6b6f73' };

/** Bird's-eye schematic of one sidewalk and the road, drawn from the computed design (no image model). */
export function StreetPlanSvg({ analysis }: { analysis: Analysis }) {
  const plan = streetPlan(analysis);
  if (!plan) return null;
  const sx = (m: number) => LEFT + (m / plan.length_m) * (W - 2 * LEFT);
  const bands = plan.bands.map((b) => ({ ...b, h: b.kind === 'road' ? ROAD_DRAWN_M * PX_PER_M : Math.max(MIN_BAND_PX, (b.width_m ?? 0) * PX_PER_M) }));
  const buildingH = 34;
  let y = buildingH;
  const placed = bands.map((b) => { const top = y; y += b.h; return { ...b, top }; });
  const H = y + 30;
  const strip = placed.find((b) => b.kind === 'strip');
  const pitW = Math.max(4, (plan.pit_m / plan.length_m) * (W - 2 * LEFT));
  const crown = strip ? Math.min(strip.h * 0.9, 26) : 0;
  return <section className="result-card street-plan" aria-labelledby="plan-heading">
    <h3 id="plan-heading">Kuş bakışı şematik sokak planı</h3>
    <p className="note">{plan.basis}. Şematik plandır, ölçekli çizim değildir: genişlikler okunsun diye uzunluktan farklı ölçekte büyütüldü. Yalnız bir kaldırım gösterilir.</p>
    <div className="plan-scroll" tabIndex={0} role="region" aria-label="Şematik plan (dar ekranda yana kaydırın)">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Şematik plan: ${plan.bands.map((b) => b.label).join(', ')}${plan.trees_m.length ? `, ${plan.trees_m.length} ağaç` : ''}`} className="plan-svg">
      <defs>
        <clipPath id="plan-clip"><rect x={LEFT} y={0} width={W - 2 * LEFT} height={H} /></clipPath>
        <pattern id="paving" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#e6efe1" /><circle cx="4" cy="4" r="1.3" fill="#8aa37d" /></pattern>
        <pattern id="obstacle" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#f3d9d3" /><line x1="0" y1="0" x2="0" y2="6" stroke="#b5523c" strokeWidth="2" /></pattern>
      </defs>
      <rect x={LEFT} y={0} width={W - 2 * LEFT} height={buildingH} fill="#9aa1a8" />
      <text x={W / 2} y={buildingH / 2 + 4} textAnchor="middle" className="plan-label light">Bina cephesi</text>
      {placed.map((b) => <g key={b.kind}>
        <rect x={LEFT} y={b.top} width={W - 2 * LEFT} height={b.h}
          fill={b.kind === 'strip' && (plan.fill === 'paving' || plan.fill === 'pits_paving') ? 'url(#paving)' : b.kind === 'strip' && plan.fill === 'none' ? FILL.walk : FILL[b.kind]} stroke="#fff" />
        {b.kind === 'road' && <line x1={LEFT} x2={W - LEFT} y1={b.top + b.h / 2} y2={b.top + b.h / 2} stroke="#f4f4f4" strokeDasharray="18 14" strokeWidth="2" />}
      </g>)}
      {strip && plan.fill === 'pits_paving' && plan.trees_m.map((t) => <rect key={`pit-${t}`} x={sx(t) - pitW / 2} y={strip.top + 2} width={pitW} height={strip.h - 4} fill="#8b6b4a" />)}
      {plan.obstacles.map((o) => <g key={`${o.start_m}-${o.reason}`}>
        <rect x={sx(o.start_m)} y={strip?.top ?? buildingH} width={Math.max(3, sx(o.end_m) - sx(o.start_m))} height={strip?.h ?? placed[0]!.h} fill="url(#obstacle)" />
        <text x={sx(o.start_m)} y={(strip?.top ?? buildingH) - 2} className="plan-label small">{o.reason}</text>
      </g>)}
      <g clipPath="url(#plan-clip)">{strip && plan.trees_m.map((t) => <circle key={`tree-${t}`} cx={sx(t)} cy={strip.top + strip.h / 2} r={crown / 2 + 4} fill="#3f8f3a" fillOpacity="0.8" stroke="#22561f" />)}</g>
      {placed.map((b) => {
        const baseline = b.top + Math.min(b.h - 3, 14);
        if (b.kind === 'road') return <text key={`label-${b.kind}`} x={LEFT + 6} y={baseline} className="plan-label light">{`${b.label} (kısaltılmış çizildi)`}</text>;
        // A solid box behind the label keeps it readable over tree crowns and pits.
        return <g key={`label-${b.kind}`}>
          <rect x={LEFT + 2} y={baseline - 12} width={labelWidth(b.label)} height={16} rx={3} className="plan-label-box" />
          <text x={LEFT + 6} y={baseline} className="plan-label">{b.label}</text>
        </g>;
      })}
      <line x1={LEFT} x2={W - LEFT} y1={H - 16} y2={H - 16} stroke="#555" />
      <text x={LEFT} y={H - 3} className="plan-label small">0 m</text>
      <text x={W - LEFT} y={H - 3} textAnchor="end" className="plan-label small">{String(Math.round(plan.length_m)).replace('.', ',')} m</text>
    </svg>
    </div>
    <p className="note plan-hint">Dar ekranda planı yana kaydırarak inceleyin.</p>
    <ul className="plan-legend">
      {plan.trees_m.length > 0 && <li><span className="swatch tree" />{plan.trees_m.length} ağaç{plan.plant_name ? `: ${plan.plant_name}` : ''}</li>}
      {plan.fill === 'pits_paving' && <li><span className="swatch pit" />Ağaç çukuru (en az 1 × 1 m) ve arada su geçiren kaplama</li>}
      {plan.fill === 'planting' && <li><span className="swatch green" />Bitkili şerit{plan.plant_name ? `: ${plan.plant_name}` : ''}</li>}
      {plan.fill === 'paving' && <li><span className="swatch paving" />Su geçiren kaplama</li>}
      {plan.obstacles.length > 0 && <li><span className="swatch obstacle" />Engel aralıkları (dikim yapılmaz)</li>}
    </ul>
  </section>;
}
