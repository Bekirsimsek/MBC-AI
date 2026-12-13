import { type Analysis, type GeometryMode, type PlantRecord } from '@urban2053/shared';
import { Suspense, lazy, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createAnalysis, getAnalysis, getPlantCatalog, requestClimate, reverseGeocode, saveScenarios } from './api';
import { LocationStep } from './LocationStep';
import { DrawStep } from './DrawStep';
import { PhotoStep } from './PhotoStep';
import { PreferencesStep } from './PreferencesStep';
import { ResultsStep } from './ResultsStep';
import { DemoPicker } from './DemoPicker';
import { DEMO_BADGE_TR, type DemoEntry } from './demos';
import { Hero } from './hero/Hero';
import { PRODUCT_NAME_TR, PRODUCT_SLOGAN_TR, type HeroTask } from './hero/heroSlides';
import { SCAN_TITLE_TR } from './landScan/scanView';
import { lotReady, lotSuitability } from './lotSuitability';
import { CLIMATE_STATUS_TR, MODE_TITLE_TR, canReuseAnalysis, stepLabel, initialWizardState, landUseReady, nextStep, paramsForMode, prevStep, stepsFor, wizardReducer } from './wizardState';

const MODE_OPTIONS: { value: GeometryMode; title: string; text: string }[] = [
  { value: 'polygon', title: MODE_TITLE_TR.polygon, text: 'Boş bir arsayı ağaçlandırın ya da bostan yapın. Sadece alanı çizip ağaç mı tarım mı istediğinizi seçersiniz.' },
  { value: 'corridor', title: MODE_TITLE_TR.corridor, text: 'Bir sokağın kaldırımına ağaç, bitki ve oturma yeri ekleyin. Kaldırım ölçüsü ve isteğe bağlı fotoğraf istenir.' },
];

// Loaded only when the scan section is opened, so the two wizard sections never load its map code.
const LandScanView = lazy(() => import('./landScan/LandScanView').then((m) => ({ default: m.LandScanView })));
const CityReportView = lazy(() => import('./city/CityReportView').then((m) => ({ default: m.CityReportView })));

/** Third section: a separate screening tool with its own screen; it never touches the wizard's state. */
const SCAN_OPTION = { title: SCAN_TITLE_TR, text: 'Haritada bir bölge seçin; su kaynakları, eğim ve iklime göre hangi yerlerin tarıma ya da ağaçlandırmaya uygun olduğunu renkli haritada görün.' };

/** Fourth choice: saved results that open offline, for the jury demo. */
/** Fifth choice: a city-wide report from open data with a 2053 plan; separate from the wizard. */
const CITY_OPTION = { title: 'Şehir karnesi 2053', text: 'Bir şehir seçin; karbon emisyonu, hava kirliliği ve iklim verisiyle bugünkü durumunu görün, yapay zekâdan 2053 için sürdürülebilir kent önerileri alın.' };

const DEMO_OPTION = { title: 'Kayıtlı demolar', text: 'Önceden kaydedilmiş bir analizi internet olmadan doğrudan sonuç ekranında açın. Canlı sonuç değildir, öyle etiketlenir.' };

/** Brings the app (below the opening carousel) to the top of the screen. */
function scrollToApp(smooth = true) {
  if (typeof document === 'undefined') return;
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById('uygulama')?.scrollIntoView?.({ behavior: smooth && !reduced ? 'smooth' : 'auto', block: 'start' });
}

export function App() {
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const [scanning, setScanning] = useState(false);
  const [picking, setPicking] = useState(false);
  const [cityReport, setCityReport] = useState(false);
  const [demoEntry, setDemoEntry] = useState<DemoEntry | null>(null);
  const isDemo = state.analysis?.is_demo === true && state.step === 4;
  // The opening carousel sits above the first screen only; once a task is under way the app starts at the top.
  const showHero = state.step === 0;
  const lastStep = useRef(state.step);
  useEffect(() => {
    const from = lastStep.current; lastStep.current = state.step;
    if (from === state.step) return;
    if (state.step === 0) scrollToApp(false); else if (from === 0) window.scrollTo?.({ top: 0 });
  }, [state.step]);
  function startFromHero(task: HeroTask) {
    if (task === 'scan') pickTask('scan');
    else if (task) { pickTask('wizard'); dispatch({ type: 'mode', mode: task }); }
    scrollToApp();
  }
  function pickTask(task: 'wizard' | 'scan' | 'demo' | 'city') { setScanning(task === 'scan'); setPicking(task === 'demo'); setCityReport(task === 'city'); }
  function openDemo(analysis: Analysis, entry: DemoEntry) {
    setDemoEntry(entry); setPicking(false); setScanning(false);
    dispatch({ type: 'demo', analysis });
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  }
  /** Leaving a demo starts over from the first screen; the demo never mixes with a live analysis. */
  function leaveDemo() { setDemoEntry(null); dispatch({ type: 'reset' }); setPicking(true); }
  const [catalog, setCatalog] = useState<PlantRecord[] | null>(null);
  const needsCatalog = state.mode === 'polygon' && state.step === 3 && catalog === null;
  // One catalog read per session, on the lot flow; without it the gate still checks the area.
  useEffect(() => { if (needsCatalog) getPlantCatalog().then(setCatalog).catch(() => setCatalog([])); }, [needsCatalog]);
  const suitability = useMemo(() => lotSuitability(state.analysis, catalog), [state.analysis, catalog]);
  const prefsReady = state.mode === 'polygon' ? landUseReady(state.mode, state.params) && lotReady(state.params, suitability) : state.prefsValid && state.streetUseSource !== null;
  const canAdvance = state.step === 0 ? Boolean(state.location) : state.step === 3 ? prefsReady : true;
  const steps = stepsFor(state.mode);

  /** Climate runs in the background; the server recomputes scenarios if it arrives after them. */
  function startClimate(id: string) {
    dispatch({ type: 'climate', id, status: 'loading' });
    requestClimate(id)
      .then(async (climate) => dispatch({ type: 'climate', id, status: climate ? 'ready' : 'failed', analysis: await getAnalysis(id) }))
      .catch(() => dispatch({ type: 'climate', id, status: 'failed' }));
  }

  async function refresh(id: string) {
    try { dispatch({ type: 'analysis', analysis: await getAnalysis(id) }); }
    catch (error) { dispatch({ type: 'error', error: error instanceof Error ? error.message : 'Analiz güncellenemedi.' }); }
  }

  async function next() {
    if (state.step === 0) {
      if (!state.location) { dispatch({ type: 'error', error: 'Devam etmek için haritada bir konum seçin.' }); return; }
      // Coming back to this step without changing location or mode keeps the analysis (drawing, photo, climate).
      if (canReuseAnalysis(state)) {
        dispatch({ type: 'step', step: 1 });
        return;
      }
      dispatch({ type: 'loading', loading: true });
      try {
        const analysis = await createAnalysis({ location: { lat: state.location.lat, lon: state.location.lng, label: null }, mode: state.mode, goal: state.goal });
        dispatch({ type: 'analysis', analysis });
        startClimate(analysis.id);
        // One reverse lookup per new analysis, in the background; the place name is display only.
        void reverseGeocode(state.location.lat, state.location.lng).then((label) => dispatch({ type: 'place', label }));
        dispatch({ type: 'step', step: 1 }); dispatch({ type: 'loading', loading: false });
      } catch (error) { dispatch({ type: 'error', error: error instanceof Error ? error.message : 'Analiz başlatılamadı.' }); }
      return;
    }
    if (state.step === 1 && !state.analysis?.geometry) { dispatch({ type: 'error', error: 'Devam etmek için önce çizimi yapıp "Çizimi kaydet" düğmesine basın.' }); return; }
    if (state.step === 3 && state.analysis) {
      if (!prefsReady) { dispatch({ type: 'error', error: state.mode === 'polygon' ? (suitability.suitable === false ? 'Bu alan yeşillendirmeye uygun değil.' : 'Devam etmek için bir seçim yapın.') : state.streetUseSource === null ? 'Sokağın hangi bölgede olduğunu seçin.' : 'Tercihlerdeki hatalı değerleri düzeltin.' }); return; }
      dispatch({ type: 'loading', loading: true });
      try {
        await saveScenarios(state.analysis.id, state.goal, paramsForMode(state.mode, state.params));
        dispatch({ type: 'analysis', analysis: await getAnalysis(state.analysis.id) });
        dispatch({ type: 'step', step: 4 }); dispatch({ type: 'loading', loading: false });
      } catch (error) { dispatch({ type: 'error', error: error instanceof Error ? error.message : 'Senaryolar oluşturulamadı.' }); }
      return;
    }
    dispatch({ type: 'step', step: nextStep(state.step, state.mode) });
  }

  /** Land scan → lot flow: the chosen parcel becomes the lot's location and a ready drawing. */
  function inspectCell(cell: { center: { lat: number; lon: number }; bounds: { south: number; west: number; north: number; east: number } }) {
    const b = cell.bounds;
    setScanning(false);
    dispatch({ type: 'mode', mode: 'polygon' });
    dispatch({ type: 'location', location: { lat: cell.center.lat, lng: cell.center.lon } });
    dispatch({ type: 'draftSite', site: { type: 'Polygon', coordinates: [[[b.west, b.south], [b.east, b.south], [b.east, b.north], [b.west, b.north], [b.west, b.south]]] } });
    dispatch({ type: 'step', step: 0 });
    scrollToApp();
  }

  const primaryLabel = state.loading ? 'Bekleyin…' : state.step === 3 ? (state.mode === 'polygon' ? 'Planı oluştur' : 'Seçenekleri hazırla') : 'İleri';
  return <div className="app-shell">
    {showHero && <Hero onStart={startFromHero} />}
    <header className="app-header" id="uygulama">
      <div className="app-header-inner">
        <div className="brand"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 14-14 14Z" /><path d="M5 19 13 11" /></svg></span><div>{showHero ? <p className="brand-name">{PRODUCT_NAME_TR}</p> : <h1>{PRODUCT_NAME_TR}</h1>}<p className="tagline">{PRODUCT_SLOGAN_TR}</p></div></div>
      </div>
    </header>
    <main className="app-main">
      {state.step > 0 && <p className="mode-banner">{isDemo && <span className="badge">{DEMO_BADGE_TR}</span>}{MODE_TITLE_TR[state.mode]}{state.placeLabel ? ` · ${state.placeLabel}` : ''}</p>}
      {/* The first screen only picks the task; the task's own steps appear once it has started. */}
      {!scanning && !isDemo && state.step > 0 && <nav aria-label="Analiz adımları" className="wizard-progress"><ol>{steps.map((step, index) => <li key={step} aria-current={state.step === step ? 'step' : undefined} className={state.step === step ? 'current' : steps.indexOf(state.step) > index ? 'done' : ''}><span className="step-dot" aria-hidden="true">{steps.indexOf(state.step) > index ? '✓' : index + 1}</span><span className="step-label">{stepLabel(step, state.mode)}</span></li>)}</ol></nav>}
      {state.analysis && state.step < 4 && <p className="climate-status" role="status"><span className={`climate-dot ${state.climate}`} aria-hidden="true" />{CLIMATE_STATUS_TR[state.climate]}</p>}
      <div className="step-card">
        {state.step === 0 && <section className="wizard-step">
          <p className="product-intro">{PRODUCT_NAME_TR}, mevcut şehir dokusunu yapay zekâ ile analiz eden; iklim, erişilebilirlik ve fiziksel kısıtları birlikte değerlendirerek sürdürülebilir sokak ve boş arazi tasarımları üreten, tarıma ve ağaçlandırmaya uygun arazileri tarayan, alternatifleri karşılaştıran ve geleceğin şehirlerini şematik planlarla görselleştiren bir karar destek sistemidir.</p>
          <fieldset className="choice-group mode-choice"><legend><h2>Ne yapmak istiyorsunuz?</h2></legend><div className="choice-grid">{MODE_OPTIONS.map((option) => <label key={option.value} className={`choice-card big${!scanning && !picking && !cityReport && state.mode === option.value ? ' selected' : ''}`}><input type="radio" name="analysis-mode" value={option.value} checked={!scanning && !picking && !cityReport && state.mode === option.value} onChange={() => { pickTask('wizard'); dispatch({ type: 'mode', mode: option.value }); }} /><span className="choice-title">{option.title}</span><span className="choice-text">{option.text}</span></label>)}<label className={`choice-card big${scanning ? ' selected' : ''}`}><input type="radio" name="analysis-mode" value="scan" checked={scanning} onChange={() => pickTask('scan')} /><span className="choice-title">{SCAN_OPTION.title}</span><span className="choice-text">{SCAN_OPTION.text}</span></label><label className={`choice-card big${cityReport ? ' selected' : ''}`}><input type="radio" name="analysis-mode" value="city" checked={cityReport} onChange={() => pickTask('city')} /><span className="choice-title">{CITY_OPTION.title}</span><span className="choice-text">{CITY_OPTION.text}</span></label><label className={`choice-card big demo-choice${picking ? ' selected' : ''}`}><input type="radio" name="analysis-mode" value="demo" checked={picking} onChange={() => pickTask('demo')} /><span className="choice-title">{DEMO_OPTION.title}</span><span className="choice-text">{DEMO_OPTION.text}</span></label></div></fieldset>
          {cityReport ? <Suspense fallback={<p role="status" className="loading-note">Şehir karnesi açılıyor…</p>}><CityReportView /></Suspense> : picking ? <DemoPicker onOpen={openDemo} /> : scanning ? <Suspense fallback={<p role="status" className="loading-note">Tarama ekranı açılıyor…</p>}><LandScanView onInspectCell={inspectCell} /></Suspense> : <LocationStep selectedPosition={state.location} onPositionSelect={(position) => dispatch({ type: 'location', location: position })} onStreetInfo={(info) => dispatch({ type: 'streetGuess', use: info?.street_use ?? null, evidence: info?.street_use_evidence ?? null, label: info?.label ?? null })} />}</section>}
        {state.step === 1 && state.analysis && <DrawStep key={state.analysis.id} draftSite={state.draftSite} analysisId={state.analysis.id} initialMode={state.mode} lockedMode center={state.location} savedGeometry={state.analysis.geometry} savedMeasurements={state.analysis.measurements} onModeChange={(mode) => dispatch({ type: 'mode', mode })} onSaved={() => { void refresh(state.analysis!.id); }} streetUse={state.params.street_use} />}
        {state.step === 2 && state.analysis && <PhotoStep analysis={state.analysis} onAnalysisChange={(analysis) => dispatch({ type: 'analysis', analysis })} />}
        {state.step === 3 && <PreferencesStep mode={state.mode} goal={state.goal} params={state.params} onGoalChange={(goal) => dispatch({ type: 'goal', goal })} onParamsChange={(params) => dispatch({ type: 'params', params })} onValidityChange={(valid) => dispatch({ type: 'prefsValid', valid })} suitability={suitability} measurements={state.analysis?.measurements ?? []} streetUseSource={state.streetUseSource} streetUseEvidence={state.streetUseEvidence} onStreetUseChange={(use) => dispatch({ type: 'streetUse', use, roadWidth: state.analysis?.measurements.find((m) => m.key === 'road_width')?.value ?? null })} />}
        {state.step === 4 && state.analysis && <ResultsStep analysis={state.analysis} demoEntry={isDemo ? demoEntry : null} placeLabel={state.placeLabel} streetLabel={state.streetLabel} streetUseEvidence={state.streetUseSource === 'guess' ? state.streetUseEvidence : null} />}
        {state.error && <p role="alert" className="error-banner">{state.error}</p>}
        {state.loading && <p role="status" className="loading-note">İşlem sürüyor…</p>}
      </div>
      {isDemo ? <div className="wizard-navigation"><button type="button" className="btn btn-secondary" onClick={leaveDemo}>Demodan çık</button></div> : !scanning && !picking && !cityReport && <div className="wizard-navigation"><button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: 'step', step: prevStep(state.step, state.mode) })} disabled={state.step === 0 || state.loading}>Geri</button>{state.step < 4 && <button type="button" className="btn btn-primary" onClick={() => void next()} disabled={state.loading || !canAdvance}>{primaryLabel}</button>}</div>}
    </main>
  </div>;
}
