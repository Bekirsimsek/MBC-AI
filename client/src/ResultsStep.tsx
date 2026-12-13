import { SidewalkPanel, StreetDesignGuide } from './SidewalkPanel';
import type { Analysis } from '@urban2053/shared';
import { FARMING_TR, LAND_USE_TR, TREE_KIND_TR, assessSidewalk, isOrnamental } from '@urban2053/shared';
import { resultSummary } from './wizardState';
import { AllocationBar } from './results/AllocationBar';
import { ClimateCard } from './results/ClimateCard';
import { CrossSection } from './results/CrossSection';
import { LandUsePlan } from './results/LandUsePlan';
import { MeasurementTable } from './results/MeasurementTable';
import { PlantList } from './results/PlantList';
import { ScenarioCompare } from './results/ScenarioCompare';
import { SourcesPanel } from './results/SourcesPanel';
import { StreetAdvice } from './results/StreetAdvice';
import { DesignDecisions } from './results/DesignDecisions';
import { EcoCard } from './results/EcoCard';
import { StreetDesignTable } from './results/StreetDesignTable';
import { StreetPlanSvg } from './results/StreetPlanSvg';
import { AlternativeCompare } from './results/AlternativeCompare';
import { LotPlanSvg } from './results/LotPlanSvg';
import { SatelliteCheck } from './results/SatelliteCheck';
import { ResultExport } from './results/ResultExport';
import { CostCarePlan } from './results/CostCarePlan';
import { PageNav } from './results/PageNav';
import { PhotoComment } from './PhotoStep';
import { explainResult, keyFacts } from './results/explain';
import { ScenarioStories } from './results/ScenarioStories';
import { climateAdvice, climateSentences } from './results/plain';
import { DEMO_BADGE_TR, demoNotice, type DemoEntry } from './demos';

function choiceLabel(analysis: Analysis): string | null {
  const landUse = analysis.mode === 'polygon' ? analysis.params.land_use : null;
  if (!landUse) return null;
  if (landUse === 'trees' && analysis.params.tree_kind) return `${LAND_USE_TR[landUse]} · ${TREE_KIND_TR[analysis.params.tree_kind]}`;
  if (landUse === 'agriculture' && analysis.params.farming) return `${LAND_USE_TR[landUse]} · ${FARMING_TR[analysis.params.farming]}`;
  return LAND_USE_TR[landUse];
}

export function ResultsStep({ analysis, placeLabel = null, streetLabel = null, streetUseEvidence = null, demoEntry = null }: { analysis: Analysis; placeLabel?: string | null; streetLabel?: string | null; streetUseEvidence?: string | null; demoEntry?: DemoEntry | null }) {
  const summary = resultSummary(analysis);
  const landUse = analysis.mode === 'polygon' ? analysis.params.land_use : null;
  const facts = keyFacts(analysis);
  const choice = choiceLabel(analysis);
  const climate = analysis.climate;
  const sidewalk = analysis.mode === 'corridor' ? assessSidewalk(analysis.measurements, analysis.params) : null;
  const noPlanting = sidewalk?.planting === 'none';
  // Street drawn without today's sidewalk: the result is the sidewalk the street should have, and a design for it.
  const designMode = sidewalk !== null && sidewalk.planting === null;
  const m = (v: number) => String(v).replace('.', ',');
  const headline = noPlanting ? 'Bu kaldırım bitkilendirmeye uygun değil.'
    : designMode ? `Bu sokakta kaldırım en az ${m(sidewalk!.required.total_m)} m olmalı; ağaçlı bir kaldırım için en az ${m(sidewalk!.with_trees_m)} m.` : summary.headline;
  const headlineOk = designMode || (!noPlanting && summary.valid > 0);
  const explain = noPlanting ? [sidewalk!.notes[2]!, 'Bu yüzden bitki önerilmiyor; aşağıda yönetmeliğe göre eksikler ve kaldırım için yapılabilecekler var.']
    : designMode ? ['Bugünkü kaldırım ölçülmediği için aşağıdaki öneri, kaldırım yönetmeliğe göre yenilendiğinde yapılabilecek peyzajı anlatır.'] : explainResult(analysis);
  const streetPlants = analysis.plant_candidates.filter(isOrnamental).filter((p) => sidewalk?.planting !== 'low_planting' || p.type !== 'tree');
  return <section className="results-step" aria-labelledby="result-heading">
    <div className="summary-card">
      <div className="summary-head">
        <h2 id="result-heading">Sonuç</h2>
        {choice && <span className="pill">{choice}</span>}
        {analysis.is_demo && <span className="badge">{DEMO_BADGE_TR}</span>}
        <button type="button" className="print-button" onClick={() => window.print()}>Yazdır / PDF kaydet</button>
      </div>
      {analysis.is_demo && <div className="demo-notice" role="note" aria-label={DEMO_BADGE_TR}>{demoNotice(analysis, demoEntry).map((line) => <p key={line}>{line}</p>)}</div>}
      <p className={headlineOk ? 'headline ok' : 'headline bad'} role={headlineOk ? 'status' : 'alert'}><span aria-hidden="true">{headlineOk ? '✓ ' : '✗ '}</span>{headline}</p>
      {explain.map((line) => <p key={line} className="explain">{line}</p>)}
      {facts.length > 0 && <dl className="fact-row">{facts.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd><small>{item.note}</small></div>)}</dl>}
    </div>
    <PageNav />
    {(sidewalk || landUse) && <StreetDesignTable analysis={analysis} />}
    {landUse && <LotPlanSvg analysis={analysis} />}
    {/* The satellite check calls outside services; a saved demo stays offline. */}
    {landUse && !analysis.is_demo && <SatelliteCheck analysis={analysis} landUseTr={choiceLabel(analysis)} />}
    {landUse && analysis.photo?.status === 'ok' && <section className="result-card" aria-label="Fotoğraf yorumu"><PhotoComment photo={analysis.photo} /></section>}
    {sidewalk && <StreetPlanSvg analysis={analysis} />}
    {!landUse && !noPlanting && !designMode && <AlternativeCompare analysis={analysis} />}
    {sidewalk && <DesignDecisions analysis={analysis} />}
    {!noPlanting && <EcoCard analysis={analysis} />}
    <section className="result-card climate-plain" aria-labelledby="place-heading">
      <h3 id="place-heading">{placeLabel ? `${placeLabel}: iklim` : 'Bu yerin iklimi'}</h3>
      {climateSentences(climate).map((line) => <p key={line}>{line}</p>)}
      {climateAdvice(climate, analysis).length > 0 && <ul className="advice-list">{climateAdvice(climate, analysis).map((line) => <li key={line}>{line}</li>)}</ul>}
      {climate && <p className="source-attribution">Kaynak: Open-Meteo / ERA5 (yaklaşık 25 km'lik bölge ortalaması), CC BY 4.0.</p>}
    </section>
    {sidewalk && <SidewalkPanel assessment={sidewalk} />}
    {sidewalk && <StreetDesignGuide assessment={sidewalk} />}
    {sidewalk && !analysis.is_demo && <StreetAdvice analysis={analysis} placeLabel={streetLabel ?? placeLabel} streetUseEvidence={streetUseEvidence} />}
    {landUse ? <LandUsePlan analysis={analysis} /> : designMode ? <PlantList plants={streetPlants} analysis={analysis} heading="Yenilenen kaldırım için önerilen ağaç ve bitkiler" /> : sidewalk ? (!noPlanting && <><CrossSection analysis={analysis} /><PlantList plants={streetPlants} analysis={analysis} heading={sidewalk.planting === 'low_planting' ? 'Bu kaldırıma uygun alçak bitkiler' : 'Bu sokağa uygun ağaç ve bitkiler'} /><ScenarioStories scenarios={analysis.scenarios} /></>) : <AllocationBar scenarios={analysis.scenarios} measurements={analysis.measurements} />}
    {!noPlanting && <CostCarePlan analysis={analysis} />}
    <details className="details-panel">
      <summary>{landUse || designMode || noPlanting ? 'Ayrıntılar: tüm ölçüler, iklim tablosu ve kaynaklar' : 'Ayrıntılar: tüm ölçüler, iklim tablosu, seçeneklerin karşılaştırması ve kaynaklar'}</summary>
      <div className="details-body">
        <MeasurementTable measurements={analysis.measurements} />
        <ClimateCard climate={analysis.climate} />
        {!landUse && !noPlanting && !designMode && <ScenarioCompare scenarios={analysis.scenarios} />}
        {analysis.mode === 'polygon' && !landUse && <PlantList plants={analysis.plant_candidates.filter(isOrnamental)} analysis={analysis} />}
        <SourcesPanel analysis={analysis} />
      </div>
    </details>
    <ResultExport analysis={analysis} />
  </section>;
}
