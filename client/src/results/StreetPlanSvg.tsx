import { useId } from 'react';
import { photoFacts, streetPlan, type Analysis, type PlanBand, type StreetPlan } from '@urban2053/shared';
import { HOW_FOUND_TR } from '../measurementFormat';
import { displayValue } from './format';
import { StreetPlanSymbols } from './StreetPlanSymbols';

const LEFT = 36;
const SPAN = 778;
const RIGHT = LEFT + SPAN;
const TOP = 58;
const INK = '#344b46';
const STRIP_TEXTURE = { trees: 'garden', planting: 'garden', paving: 'paving', pits_paving: 'paving', none: 'walk' } as const;
const TEXTURE_LABEL = {
  property: 'Bina önü payı', walk: 'Kaldırım taşı', garden: 'Bitkili şerit', paving: 'Su geçiren kaplama',
  bike: 'Bisiklet yolu', bike_buffer: 'Emniyet şeridi', road: 'Asfalt', obstacle: 'Engel · dikim yapılmaz',
};

function material(kind: PlanBand['kind'], fill: StreetPlan['fill']) {
  return kind === 'strip' ? STRIP_TEXTURE[fill] : kind;
}

function bandTitle(band: PlanBand, fill: StreetPlan['fill']) {
  switch (band.kind) {
    case 'property': return 'Bina önü payı';
    case 'walk': return fill === 'none' ? 'Kaldırım' : 'Engelsiz yürüme';
    case 'strip': return fill === 'paving' ? 'Geçirgen şerit' : fill === 'planting' ? 'Bitkili şerit' : fill === 'none' ? 'Şerit' : 'Ağaç şeridi';
    case 'bike': return 'Bisiklet yolu';
    case 'bike_buffer': return 'Emniyet şeridi';
    case 'road': return 'Taşıt yolu';
  }
}

/** Only display sizes are bounded. Longitudinal coordinates always use the full shared corridor length. */
function PlanDrawing({ plan, id }: { plan: StreetPlan; id: string }) {
  const x = (m: number) => LEFT + m / plan.length_m * SPAN;
  let bottom = TOP;
  const bands = plan.bands.filter(b => b.width_m !== 0).map(b => {
    const top = bottom;
    const h = b.kind === 'road' ? 92 : Math.max(44, Math.min(132, (b.width_m ?? 1) * 58));
    bottom += h;
    return { ...b, top, h };
  });
  const strip = bands.find(b => b.kind === 'strip');
  const obstacleBand = strip ?? bands.find(b => b.kind === 'walk');
  const pit = plan.pit_m / plan.length_m * SPAN;
  const trees = plan.trees_m.map((m, i) => {
    const previous = plan.trees_m[i - 1] ?? -Infinity;
    const next = plan.trees_m[i + 1] ?? Infinity;
    const gap = Math.min(x(m) - x(previous), x(next) - x(m));
    // Clear the hatched intervals without shifting the planting centres.
    const clearance = plan.obstacles.reduce((limit, o) =>
      Math.min(limit, Math.max(x(o.start_m) - x(m), x(m) - x(o.end_m))), Infinity);
    const scale = Math.min(1, (strip?.h ?? 0) / 55, gap / 65, clearance / 36);
    return { m, gap, scale };
  });
  const showStations = trees.length > 0 && trees.every(t => t.gap >= 60);
  const length = displayValue(plan.length_m, 'm');
  const url = (key: string) => `url(#${id}${key})`;
  return <svg className="plan-svg" viewBox={`0 0 1000 ${bottom + (showStations ? 49 : 24)}`} role="img"
    aria-label={`${length} uzunluğunda şematik sokak planı. ${plan.bands.map(b => b.label).join(', ')}. ${plan.trees_m.length} ağaç.`}>
    <StreetPlanSymbols id={id} />
    <g stroke={INK} fill="none">
      <path d={`M${LEFT} 16V${TOP - 4} M${RIGHT} 16V${TOP - 4} M${LEFT - 8} 29H${RIGHT + 8}`} />
      {[LEFT, RIGHT].map(px => <path key={px} d={`M${px - 5} 34l10-10`} strokeWidth="2.5" />)}
      <path d={`M${RIGHT + 22} ${TOP - 8}V${bottom + 8}`} />
      {[...bands.map(b => b.top), bottom].map(y => <g key={y}>
        <path d={`M${RIGHT + 5} ${y}h28`} />
        <path d={`M${RIGHT + 17} ${y + 5}l10-10`} strokeWidth="2.5" />
      </g>)}
    </g>
    <text x={(LEFT + RIGHT) / 2} y="35" textAnchor="middle" fill={INK} fontSize="19" fontWeight="700"
      stroke="#fafbf7" strokeWidth="12" strokeLinejoin="round" paintOrder="stroke">{length}</text>
    {bands.map(b => <g key={b.kind}>
      <rect x={LEFT} y={b.top} width={SPAN} height={b.h} stroke="#7e897e"
        fill={url(material(b.kind, plan.fill))} />
      {b.kind === 'bike' && <g>
        <path d={`M${LEFT} ${b.top + b.h / 2}h${SPAN}`} stroke="#f4f3e9" strokeWidth="2" strokeDasharray="14 12" />
        {[0.2, 0.5, 0.8].map(f => <use key={f} href={'#' + id + 'bicycle'} x={LEFT + f * SPAN} y={b.top + b.h / 2} />)}
      </g>}
      {b.kind === 'road' && <g>
        <rect x={LEFT} y={b.top} width={SPAN} height="9" fill={url('curb')} stroke="#535e5e" />
        <path d={`M${LEFT} ${b.top + 10}h${SPAN}`} stroke="#343d40" strokeWidth="3" opacity=".55" />
        <path d={`M${LEFT} ${b.top + 51}h${SPAN}`} stroke="#f4f3e9" strokeWidth="2.6" strokeDasharray="26 20" />
      </g>}
      <g transform={`translate(${RIGHT + 39} ${b.top + b.h / 2})`} fill={INK}>
        <text y="-4" fontSize="15">{bandTitle(b, plan.fill)}</text>
        <text y="15" fontSize="17" fontWeight="700">{b.kind === 'road' && b.width_m !== null && '≈ '}{displayValue(b.width_m, 'm')}</text>
      </g>
    </g>)}
    {strip && plan.fill === 'pits_paving' && plan.trees_m.map(t =>
      <rect key={t} x={x(t) - pit / 2} y={strip.top + 2} width={pit} height={strip.h - 4} fill="#947055" stroke="#614935" />)}
    {strip && trees.map(({ m: t, scale }, i) =>
      <g key={t} transform={`translate(${x(t)} ${strip.top + strip.h / 2}) scale(${scale})`}>
        <title>{`Ağaç · ${displayValue(t, 'm')}`}</title>
        <ellipse cx="4" cy="5" rx="30" ry="29" fill="#253a28" opacity=".23" />
        <use href={'#' + id + 'tree'} transform={`rotate(${i * 67})`} />
      </g>)}
    {showStations && <g fill={INK} fontSize="14" transform={`translate(0 ${bottom})`}>
      {trees.map(({ m }) => <g key={m} transform={`translate(${x(m)} 0)`}>
        <path d="M0 0v11" stroke={INK} />
        <circle cy="11" r="2.5" />
        <text y="30" textAnchor="middle">{displayValue(m)}</text>
      </g>)}
      <text x={RIGHT + 39} y="19">Ağaç merkezleri</text>
      <text x={RIGHT + 39} y="35">Başlangıçtan (m)</text>
    </g>}
    {obstacleBand && plan.obstacles.map((o, i) => <g key={i}>
      <title>{o.reason}</title>
      <rect x={x(o.start_m)} y={obstacleBand.top} width={x(o.end_m) - x(o.start_m)} height={obstacleBand.h}
        fill={url('obstacle')} stroke="#943e1a" strokeWidth="1.8" />
      <path d={`M${(x(o.start_m) + x(o.end_m)) / 2} ${obstacleBand.top + obstacleBand.h}l-7 11h14Z`} fill="#943e1a" stroke="white" />
    </g>)}
  </svg>;
}

/** The same SVG swatches are used on screen and paper, including when print backgrounds are disabled. */
function PlanLegend({ plan, id }: { plan: StreetPlan; id: string }) {
  const materials = new Set<string>(plan.bands.filter(b => b.width_m !== 0).map(b => material(b.kind, plan.fill)));
  if (plan.obstacles.length) materials.add('obstacle');
  return <div className="street-key">
    <h4>Lejant</h4>
    <ul>
      {plan.trees_m.length > 0 && <li><svg viewBox="-33 -33 66 66" aria-hidden="true"><use href={'#' + id + 'tree'} /></svg>Önerilen ağaç</li>}
      {Object.entries(TEXTURE_LABEL).map(([key, label]) => materials.has(key) && <li key={key}>
        <svg viewBox="0 0 32 24" aria-hidden="true">
          <rect x=".5" y=".5" width="31" height="23" rx="2" stroke="#819183" fill={`url(#${id}${key})`} />
        </svg>{label}
      </li>)}
      {plan.fill === 'pits_paving' && plan.trees_m.length > 0 && <li>
        <svg viewBox="0 0 32 24" aria-hidden="true"><rect x="5" y="1" width="22" height="22" fill="#947055" stroke="#614935" /></svg>
        Ağaç çukuru (en az {displayValue(plan.pit_m)} × {displayValue(plan.pit_m, 'm')})
      </li>}
    </ul>
  </div>;
}

export function StreetPlanSvg({ analysis }: { analysis: Analysis }) {
  const id = useId();
  const raw = streetPlan(analysis);
  if (!raw) return null;
  // The shared plan clips endpoints to the corridor. An interval beyond its end can be empty.
  const plan = { ...raw, obstacles: raw.obstacles.filter(o => o.end_m > o.start_m) };
  const road = plan.bands.find(b => b.kind === 'road');
  const hasStrip = plan.bands.some(b => b.kind === 'strip' && b.width_m !== 0);
  const observations = photoFacts(analysis.photo)?.blocking_obstacles ?? [];
  const sources = analysis.measurements.filter(m => m.value !== null && ['corridor_length', 'sidewalk_width_min', 'road_width'].includes(m.key));
  return <section className="result-card street-plan" aria-labelledby={id + 'heading'}>
    <header>
      <h3 id={id + 'heading'}>Kuş bakışı şematik sokak planı</h3>
      <span>Teorik tasarım</span>
    </header>
    <p className="street-basis"><strong>{hasStrip ? 'Senaryo' : 'Mevcut durum'}</strong> {plan.basis}</p>
    <div className="plan-scroll" tabIndex={0} role="region" aria-label="Şematik plan (dar ekranda yana kaydırın)">
      <PlanDrawing plan={plan} id={id} />
    </div>
    <p className="note plan-hint">Dar ekranda planı yana kaydırarak inceleyin.</p>
    <div className="street-summary">
      {plan.trees_m.length > 0 && <strong>{plan.trees_m.length} ağaç</strong>}
      {plan.fill === 'planting' && <strong>Bitkilendirme</strong>}
      {plan.fill === 'paving' && <strong>Su geçiren kaplama</strong>}
      {plan.plant_name && (plan.trees_m.length > 0 || plan.fill === 'planting') && <span>{plan.plant_name}</span>}
      {plan.bands.some(b => b.kind === 'bike') && <strong>Bisiklet yolu</strong>}
      {road && <span>{road.label}</span>}
    </div>
    {plan.bike_note && <p className="street-bike-note"><strong>Bisiklet yolu</strong> {plan.bike_note}</p>}
    <PlanLegend plan={plan} id={id} />
    {plan.obstacles.length > 0 && <div className="street-exclusions">
      <h4>İşaretlenen engeller</h4>
      <ul>{plan.obstacles.map((o, i) => <li key={i}><strong>{displayValue(o.start_m)}–{displayValue(o.end_m, 'm')}</strong> {o.reason}</li>)}</ul>
    </div>}
    {observations.length > 0 && <p className="street-observations"><strong>Fotoğraftaki engeller</strong> (konumları bilinmediği için çizilmedi) · {observations.join(' · ')}</p>}
    <footer>
      <p>Plan tek kaldırımı gösterir, ölçekli çizim değildir. Bant genişlikleri, yüzeyler ve sembol boyutları temsilidir. Bina konumları gösterilmez.</p>
      <p>Ölçü kaynakları · {sources.map(m => `${m.key === 'corridor_length' ? 'Uzunluk' : m.key === 'road_width' ? 'Yol' : 'Kaldırım'} (${HOW_FOUND_TR[m.method]})`).join(' · ')}</p>
    </footer>
  </section>;
}
