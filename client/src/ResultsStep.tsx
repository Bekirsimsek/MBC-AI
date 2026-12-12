import { stripZeroExplanation } from './corridorExplain';
import type { Analysis } from '@urban2053/shared';
import { FARMING_TR, LAND_USE_TR, TREE_KIND_TR, isOrnamental, landUsePlants } from '@urban2053/shared';
import { resultSummary } from './wizardState';
import { AllocationBar } from './results/AllocationBar';
import { ClimateCard } from './results/ClimateCard';
import { CrossSection } from './results/CrossSection';
import { LandUsePlan } from './results/LandUsePlan';
import { MeasurementTable } from './results/MeasurementTable';
import { PlantList } from './results/PlantList';
import { ScenarioCompare } from './results/ScenarioCompare';
import { SourcesPanel } from './results/SourcesPanel';
import { explainResult, keyFacts } from './results/explain';
import { ScenarioStories } from './results/ScenarioStories';
import { climateAdvice, climateSentences } from './results/plain';

function choiceLabel(analysis: Analysis): string | null {
  const landUse = analysis.mode === 'polygon' ? analysis.params.land_use : null;
  if (!landUse) return null;
  if (landUse === 'trees' && analysis.params.tree_kind) return `${LAND_USE_TR[landUse]} · ${TREE_KIND_TR[analysis.params.tree_kind]}`;
  if (landUse === 'agriculture' && analysis.params.farming) return `${LAND_USE_TR[landUse]} · ${FARMING_TR[analysis.params.farming]}`;
  return LAND_USE_TR[landUse];
}

export function ResultsStep({ analysis, placeLabel = null }: { analysis: Analysis; placeLabel?: string | null }) {
  const summary = resultSummary(analysis);
  const landUse = analysis.mode === 'polygon' ? analysis.params.land_use : null;
  const facts = keyFacts(analysis);
  const choice = choiceLabel(analysis);
  const climate = analysis.climate;
  return <section className="results-step" aria-labelledby="result-heading">
    <div className="summary-card">
      <div className="summary-head">
        <h2 id="result-heading">Sonuç</h2>
        {choice && <span className="pill">{choice}</span>}
        {analysis.is_demo && <span className="badge">Kayıtlı demo</span>}
        <button type="button" className="print-button" onClick={() => window.print()}>Yazdır / PDF kaydet</button>
      </div>
      <p className={summary.valid > 0 ? 'headline ok' : 'headline bad'} role={summary.valid > 0 ? 'status' : 'alert'}><span aria-hidden="true">{summary.valid > 0 ? '✓ ' : '✗ '}</span>{summary.headline}</p>
      {analysis.mode === 'corridor' && stripZeroExplanation(analysis.measurements, analysis.params) && <div className="strip-zero" role="status"><strong>Neden yer kalmadı?</strong>{stripZeroExplanation(analysis.measurements, analysis.params)!.map((line) => <p key={line}>{line}</p>)}</div>}
      {explainResult(analysis).map((line) => <p key={line} className="explain">{line}</p>)}
      {facts.length > 0 && <dl className="fact-row">{facts.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd><small>{item.note}</small></div>)}</dl>}
    </div>
    <section className="result-card climate-plain" aria-labelledby="place-heading">
      <h3 id="place-heading">{placeLabel ? `${placeLabel}: iklim` : 'Bu yerin iklimi'}</h3>
      {climateSentences(climate).map((line) => <p key={line}>{line}</p>)}
      {climateAdvice(climate, analysis).length > 0 && <ul className="advice-list">{climateAdvice(climate, analysis).map((line) => <li key={line}>{line}</li>)}</ul>}
      {climate && <p className="source-attribution">Kaynak: Open-Meteo / ERA5 (yaklaşık 25 km'lik bölge ortalaması), CC BY 4.0.</p>}
    </section>
    {landUse ? <LandUsePlan analysis={analysis} /> : analysis.mode === 'corridor' ? <><ScenarioStories scenarios={analysis.scenarios} /><CrossSection measurements={analysis.measurements} params={analysis.params} /><PlantList plants={analysis.plant_candidates.filter(isOrnamental)} analysis={analysis} heading="Bu sokağa uygun bitkiler" /></> : <AllocationBar scenarios={analysis.scenarios} measurements={analysis.measurements} />}
    <details className="details-panel">
      <summary>{landUse ? 'Ayrıntılar: tüm ölçüler, iklim tablosu ve kaynaklar' : 'Ayrıntılar: tüm ölçüler, iklim tablosu, seçeneklerin karşılaştırması ve kaynaklar'}</summary>
      <div className="details-body">
        <MeasurementTable measurements={analysis.measurements} />
        <ClimateCard climate={analysis.climate} />
        {!landUse && <ScenarioCompare scenarios={analysis.scenarios} />}
        {analysis.mode === 'polygon' && !landUse && <PlantList plants={analysis.plant_candidates.filter(isOrnamental)} analysis={analysis} />}
        <SourcesPanel analysis={analysis} />
      </div>
    </details>
  </section>;
}
