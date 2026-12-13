import type { Analysis, PlanBand, StreetPlan } from '@urban2053/shared';
import { streetPlan } from '@urban2053/shared';
import { displayValue } from './format';

type Band = { label: string; width_m: number | null; className: string };

const SCHEMATIC_M = 1.5; // drawing width for building and road bands; not a measurement
const SCALE = 100; // px per metre in the SVG viewBox
const MIN_LABEL_PX = 90; // narrower bands are labelled in the legend below

const CLASS: Record<Exclude<PlanBand['kind'], 'road'>, string> = { property: 'cs-buffer', walk: 'cs-walk', strip: 'cs-strip', bike: 'cs-bike', bike_buffer: 'cs-bike-buffer' };

/**
 * The "after" bands come from the same computed plan as the bird's-eye plan (shared streetPlan), so both drawings show
 * the same widths for the same scenario. Zero-width bands are left out.
 */
export function afterBands(plan: StreetPlan): Band[] {
  const label = (b: PlanBand): string => b.kind === 'property' ? 'Bina önü payı' : b.kind === 'walk' ? 'Yürüme alanı'
    : b.kind === 'bike' ? 'Bisiklet yolu' : b.kind === 'bike_buffer' ? 'Emniyet şeridi'
    : plan.fill === 'paving' ? 'Su geçiren şerit' : 'Yeşil şerit';
  const sidewalk = plan.bands.filter((b) => b.kind !== 'road' && (b.width_m ?? 0) > 0)
    .map((b) => ({ label: label(b), width_m: b.width_m, className: CLASS[b.kind as keyof typeof CLASS] }));
  return [{ label: 'Bina', width_m: null, className: 'cs-building' }, ...sidewalk, { label: 'Yol', width_m: null, className: 'cs-road' }];
}

function Row({ title, bands, y }: { title: string; bands: Band[]; y: number }) {
  let x = 0;
  return <g transform={`translate(0 ${y})`}>
    <text x={0} y={14} className="cs-title">{title}</text>
    {bands.map((band) => {
      const width = (band.width_m ?? SCHEMATIC_M) * SCALE;
      const rect = <g key={band.label} transform={`translate(${x} 22)`}>
        <rect width={width} height={56} className={band.className} />
        {width >= MIN_LABEL_PX && <><text x={width / 2} y={24} textAnchor="middle">{band.label}</text>
        <text x={width / 2} y={44} textAnchor="middle">{band.width_m === null ? 'temsili' : displayValue(band.width_m, 'm')}</text></>}
      </g>;
      x += width;
      return rect;
    })}
  </g>;
}

/**
 * No computed plan (no valid scenario): today's sidewalk split with the same design parameters the plan uses (building
 * band, then walking band, then the candidate strip on the road side), so the numbers still match the measurements.
 */
export function measuredPlan(analysis: Analysis, sidewalk: number): StreetPlan {
  const strip = analysis.measurements.find((m) => m.key === 'candidate_strip_width')?.value ?? null;
  const hasStrip = strip !== null && strip > 0;
  const buffer = hasStrip ? analysis.params.buffer_m : 0;
  return { length_m: 0, fill: 'planting', trees_m: [], pit_m: 0, obstacles: [], plant_name: null, basis: '', bike_note: null,
    bands: [{ kind: 'property', width_m: buffer, label: '' }, { kind: 'walk', width_m: Math.max(sidewalk - buffer - (hasStrip ? strip : 0), 0), label: '' },
      { kind: 'strip', width_m: hasStrip ? strip : 0, label: '' }, { kind: 'road', width_m: null, label: '' }] };
}

const sum = (bands: Band[]) => bands.reduce((s, b) => s + (b.width_m ?? SCHEMATIC_M), 0);

export function CrossSection({ analysis }: { analysis: Analysis }) {
  const sidewalk = analysis.measurements.find((m) => m.key === 'sidewalk_width_min')?.value ?? null;
  const plan = streetPlan(analysis);
  const body = (() => {
    if (sidewalk === null) return <p>En dar kaldırım genişliği bilinmiyor; kesit çizilemedi. Saha ölçüsü girin veya enkesit çizin.</p>;
    const before: Band[] = [{ label: 'Bina', width_m: null, className: 'cs-building' }, { label: 'Kaldırım', width_m: sidewalk, className: 'cs-walk' }, { label: 'Yol', width_m: null, className: 'cs-road' }];
    const after = afterBands(plan ?? measuredPlan(analysis, sidewalk));
    const middle = after.slice(1, -1);
    const hasStrip = middle.some((b) => b.className === 'cs-strip');
    const totalWidth = Math.max(sum(before), sum(after)) * SCALE;
    return <>
      <svg className="cross-section" viewBox={`0 0 ${totalWidth} 180`} role="img" aria-label={`Kesit. Önce: kaldırım ${displayValue(sidewalk, 'm')}. Sonra: ${middle.map((b) => `${b.label.toLocaleLowerCase('tr')} ${displayValue(b.width_m ?? 0, 'm')}`).join(', ')}${hasStrip ? '' : ', yeşil şerit yok'}.`}>
        <Row title="Önce" bands={before} y={0} />
        <Row title="Sonra" bands={after} y={92} />
      </svg>
      <ul className="allocation-legend" aria-label="Sonra kesitindeki bantlar">{after.map((band) => <li key={band.label}><span className={`swatch ${band.className}`} aria-hidden="true" />{band.label}: {band.width_m === null ? 'temsili' : displayValue(band.width_m, 'm')}</li>)}</ul>
      {!hasStrip && <p role="status">Yeşil şerit yok: kaldırımın en dar yeri, bina önü payı ve engelsiz yürüme alanından fazlasına yetmiyor.</p>}
    </>;
  })();
  return <section aria-labelledby="section-heading" className="result-card">
    <h3 id="section-heading">Kaldırım kesiti: önce ve sonra</h3>
    <p>Kaldırımı yandan kesip bakıyormuş gibi düşünün: önce bugünkü hali, altında önerilen hali. Kaldırım bölümleri ölçeklidir; bina ve yol yalnız yer göstermek içindir. "Sonra" satırı kuş bakışı planla aynı hesaptan gelir. Bu bir taslaktır, uygulama projesi değildir.</p>
    {body}
  </section>;
}
