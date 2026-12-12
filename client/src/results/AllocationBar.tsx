import { GOAL_TR, type Measurement, type Scenario } from '@urban2053/shared';
import { displayValue, interventionLabel } from './format';

type Segment = { key: string; label: string; area_m2: number; className: string };

function Bar({ title, segments, total }: { title: string; segments: Segment[]; total: number }) {
  const shown = segments.filter((segment) => segment.area_m2 > 0);
  return <div className="allocation-row">
    <p className="allocation-title">{title}</p>
    <div className="allocation-bar" role="img" aria-label={`${title}: ${shown.map((segment) => `${segment.label} ${displayValue(segment.area_m2, 'm²')}`).join(', ')}`}>
      {shown.map((segment) => <span key={segment.key} className={segment.className} style={{ flexGrow: segment.area_m2 / total }} title={`${segment.label}: ${displayValue(segment.area_m2, 'm²')}`} />)}
    </div>
    <ul className="allocation-legend">{shown.map((segment) => <li key={segment.key}><span className={`swatch ${segment.className}`} aria-hidden="true" />{segment.label}: {displayValue(segment.area_m2, 'm²')} (%{displayValue(Math.round((segment.area_m2 / total) * 100))})</li>)}</ul>
  </div>;
}

export function AllocationBar({ scenarios, measurements }: { scenarios: Scenario[]; measurements: Measurement[] }) {
  const value = (key: Measurement['key']) => measurements.find((item) => item.key === key)?.value ?? null;
  const site = value('site_area');
  const protectedArea = value('protected_area');
  const candidate = value('candidate_area');
  return <section aria-labelledby="allocation-heading" className="result-card">
    <h3 id="allocation-heading">Alan dağılımı</h3>
    <p>Dağılım şemasıdır, yerleşim değildir: alanların sahada nereye düşeceğini göstermez.</p>
    {site === null || site <= 0 || candidate === null ? <p>Saha veya aday alan bilinmiyor; dağılım çizilemedi.</p> : <>
      <Bar title="Önce" total={site} segments={[{ key: 'candidate', label: 'Aday alan', area_m2: candidate, className: 'seg-candidate' }, { key: 'protected', label: 'Korunan alan', area_m2: protectedArea ?? 0, className: 'seg-protected' }]} />
      {scenarios.map((scenario) => {
        const used = scenario.allocations.reduce((sum, item) => sum + (item.area_m2 ?? 0), 0);
        const segments: Segment[] = [
          ...scenario.allocations.map((item, index) => ({ key: item.intervention_id, label: interventionLabel(item.intervention_id), area_m2: item.area_m2 ?? 0, className: `seg-${index % 4}` })),
          { key: 'unused', label: 'Ayrılmamış', area_m2: candidate - used >= 1 ? candidate - used : 0, className: 'seg-candidate' },
          { key: 'protected', label: 'Korunan alan', area_m2: protectedArea ?? 0, className: 'seg-protected' },
        ];
        return <Bar key={scenario.id} title={`Sonra · ${GOAL_TR[scenario.goal]}${scenario.valid ? '' : ' (geçersiz)'}`} total={site} segments={segments} />;
      })}
    </>}
  </section>;
}
