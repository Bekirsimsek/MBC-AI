import type { DesignParams, Measurement } from '@urban2053/shared';
import { displayValue } from './format';

type Band = { label: string; width_m: number | null; className: string };

const SCHEMATIC_M = 1.5; // drawing width for building and road bands; not a measurement
const SCALE = 100; // px per metre in the SVG viewBox
const MIN_LABEL_PX = 90; // narrower bands are labelled in the legend below

function valueOf(measurements: Measurement[], key: Measurement['key']): number | null {
  return measurements.find((item) => item.key === key)?.value ?? null;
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

export function CrossSection({ measurements, params }: { measurements: Measurement[]; params: DesignParams }) {
  const sidewalk = valueOf(measurements, 'sidewalk_width_min');
  const strip = valueOf(measurements, 'candidate_strip_width');
  const body = (() => {
    if (sidewalk === null) return <p>En dar kaldırım genişliği bilinmiyor; kesit çizilemedi. Saha ölçüsü girin veya enkesit çizin.</p>;
    const hasStrip = strip !== null && strip > 0;
    const buffer = hasStrip ? params.buffer_m : 0;
    const pedestrian = Math.max(sidewalk - buffer - (hasStrip ? strip : 0), 0);
    const before: Band[] = [{ label: 'Bina', width_m: null, className: 'cs-building' }, { label: 'Kaldırım', width_m: sidewalk, className: 'cs-walk' }, { label: 'Yol', width_m: null, className: 'cs-road' }];
    const after: Band[] = [{ label: 'Bina', width_m: null, className: 'cs-building' }, ...(hasStrip && buffer > 0 ? [{ label: 'Bina önü payı', width_m: buffer, className: 'cs-buffer' }] : []), { label: 'Yürüme alanı', width_m: pedestrian, className: 'cs-walk' }, ...(hasStrip ? [{ label: 'Yeşil şerit', width_m: strip, className: 'cs-strip' }] : []), { label: 'Yol', width_m: null, className: 'cs-road' }];
    const totalWidth = (SCHEMATIC_M * 2 + sidewalk) * SCALE;
    return <>
      <svg className="cross-section" viewBox={`0 0 ${totalWidth} 180`} role="img" aria-label={`Kesit. Önce: kaldırım ${displayValue(sidewalk, 'm')}. Sonra: ${hasStrip && buffer > 0 ? `bina önü payı ${displayValue(buffer, 'm')}, ` : ''}yürüme alanı ${displayValue(pedestrian, 'm')}${hasStrip ? `, yeşil şerit ${displayValue(strip, 'm')}` : ', yeşil şerit yok'}.`}>
        <Row title="Önce" bands={before} y={0} />
        <Row title="Sonra" bands={after} y={92} />
      </svg>
      <ul className="allocation-legend" aria-label="Sonra kesitindeki bantlar">{after.map((band) => <li key={band.label}><span className={`swatch ${band.className}`} aria-hidden="true" />{band.label}: {band.width_m === null ? 'temsili' : displayValue(band.width_m, 'm')}</li>)}</ul>
      {!hasStrip && <p role="status">Yeşil şerit yok: kaldırımın en dar yeri, bina önü payı ve engelsiz yürüme alanından fazlasına yetmiyor.</p>}
    </>;
  })();
  return <section aria-labelledby="section-heading" className="result-card">
    <h3 id="section-heading">Kaldırım kesiti: önce ve sonra</h3>
    <p>Kaldırımı yandan kesip bakıyormuş gibi düşünün: önce bugünkü hali, altında önerilen hali. Kaldırım bölümleri ölçeklidir; bina ve yol yalnız yer göstermek içindir. Bu bir taslaktır, uygulama projesi değildir.</p>
    {body}
  </section>;
}
