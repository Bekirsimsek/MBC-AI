import type { Analysis } from '@urban2053/shared';
import { resultSummary } from './wizardState';
import { AllocationBar } from './results/AllocationBar';
import { ClimateCard } from './results/ClimateCard';
import { CrossSection } from './results/CrossSection';
import { MeasurementTable } from './results/MeasurementTable';
import { ScenarioCompare } from './results/ScenarioCompare';
import { SourcesPanel } from './results/SourcesPanel';
export function ResultsStep({ analysis }: { analysis: Analysis }) {
  const summary = resultSummary(analysis);
  return <section className="results-step" aria-labelledby="result-heading"><h2 id="result-heading">Sonuç</h2><p role={summary.valid > 0 ? 'status' : 'alert'}>{summary.headline}</p><MeasurementTable measurements={analysis.measurements} /><ClimateCard climate={analysis.climate} /><ScenarioCompare scenarios={analysis.scenarios} />{analysis.mode === 'corridor' ? <CrossSection measurements={analysis.measurements} /> : <AllocationBar scenario={analysis.scenarios.find((item) => item.valid) ?? analysis.scenarios[0] ?? null} />}<SourcesPanel analysis={analysis} /></section>;
}
