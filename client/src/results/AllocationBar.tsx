import type { Scenario } from '@urban2053/shared';
import { displayValue } from './format';
export function AllocationBar({ scenario }: { scenario: Scenario | null }) {
  if (!scenario) return null;
  const total = Math.max(scenario.metrics.candidate_used_m2, 1);
  return <section aria-labelledby="allocation-heading" className="result-card"><h3 id="allocation-heading">Alan dağılımı</h3><p>Dağılım şemasıdır, yerleşim değildir.</p><div className="allocation-bar" aria-label="Senaryo alan dağılımı">{scenario.allocations.map((allocation) => <span key={allocation.intervention_id} style={{ flex: Math.max(allocation.area_m2 ?? 0, 0.01) / total }} title={`${allocation.intervention_id}: ${displayValue(allocation.area_m2, 'm²')}`} />)}</div><p>Korunan alan: {displayValue(scenario.metrics.protected_kept_m2, 'm²')} · Kullanılan aday alan: {displayValue(scenario.metrics.candidate_used_m2, 'm²')}</p></section>;
}
