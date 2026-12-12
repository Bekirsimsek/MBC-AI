import type { Analysis } from '@urban2053/shared';
import { resultSummary } from './wizardState';
import { AllocationBar } from './results/AllocationBar';
import { ClimateCard } from './results/ClimateCard';
import { CrossSection } from './results/CrossSection';
import { MeasurementTable } from './results/MeasurementTable';
import { PlantList } from './results/PlantList';
import { ScenarioCompare } from './results/ScenarioCompare';
import { SourcesPanel } from './results/SourcesPanel';

export function ResultsStep({ analysis }: { analysis: Analysis }) {
  const summary = resultSummary(analysis);
  return <section className="results-step" aria-labelledby="result-heading">
    <h2 id="result-heading">Sonuç</h2>
    <p role={summary.valid > 0 ? 'status' : 'alert'}>{summary.headline}</p>
    <MeasurementTable measurements={analysis.measurements} />
    <ClimateCard climate={analysis.climate} />
    <ScenarioCompare scenarios={analysis.scenarios} />
    {analysis.mode === 'corridor' ? <CrossSection measurements={analysis.measurements} params={analysis.params} /> : <AllocationBar scenarios={analysis.scenarios} measurements={analysis.measurements} />}
    <PlantList plants={analysis.plant_candidates} />
    <SourcesPanel analysis={analysis} />
  </section>;
}
