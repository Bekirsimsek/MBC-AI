import { CONTRACT_VERSION, GOAL_TR, type GeometryMode } from '@urban2053/shared';
import { useReducer } from 'react';
import { createAnalysis, getAnalysis, requestClimate, saveScenarios } from './api';
import { LocationStep } from './LocationStep';
import { DrawStep } from './DrawStep';
import { PhotoStep } from './PhotoStep';
import { PreferencesStep } from './PreferencesStep';
import { CLIMATE_STATUS_TR, STEP_LABELS, canReuseAnalysis, initialWizardState, resultSummary, wizardReducer, type Step } from './wizardState';

export function App() {
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const canAdvance = state.step === 0 ? Boolean(state.location) : state.step === 3 ? state.prefsValid : true;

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
        dispatch({ type: 'step', step: 1 }); dispatch({ type: 'loading', loading: false });
      } catch (error) { dispatch({ type: 'error', error: error instanceof Error ? error.message : 'Analiz başlatılamadı.' }); }
      return;
    }
    if (state.step === 1 && !state.analysis?.geometry) { dispatch({ type: 'error', error: 'Devam etmek için geçerli geometriyi kaydedin.' }); return; }
    if (state.step === 3 && state.analysis) {
      if (!state.prefsValid) { dispatch({ type: 'error', error: 'Tercihlerdeki hatalı değerleri düzeltin.' }); return; }
      dispatch({ type: 'loading', loading: true });
      try {
        await saveScenarios(state.analysis.id, state.goal, state.params);
        dispatch({ type: 'analysis', analysis: await getAnalysis(state.analysis.id) });
        dispatch({ type: 'step', step: 4 }); dispatch({ type: 'loading', loading: false });
      } catch (error) { dispatch({ type: 'error', error: error instanceof Error ? error.message : 'Senaryolar oluşturulamadı.' }); }
      return;
    }
    dispatch({ type: 'step', step: Math.min(4, state.step + 1) as Step });
  }

  const summary = resultSummary(state.analysis);
  return <main>
    <h1>URBAN2053</h1>
    <p>Önce alanı anla, sonra ölç, kısıtları kontrol et, en son tasarla.</p>
    <p>Prototip sözleşme sürümü {CONTRACT_VERSION}</p>
    <nav aria-label="Analiz adımları" className="wizard-progress">{STEP_LABELS.map((label, index) => <span key={label} aria-current={state.step === index ? 'step' : undefined} className={state.step >= index ? 'active' : ''}>{index + 1}. {label}</span>)}</nav>
    {state.analysis && <p className="climate-status" role="status">{CLIMATE_STATUS_TR[state.climate]}</p>}
    {state.step === 0 && <section><LocationStep selectedPosition={state.location} onPositionSelect={(position) => dispatch({ type: 'location', location: position })} /><label htmlFor="analysis-mode">Analiz türü</label><select id="analysis-mode" value={state.mode} onChange={(event) => dispatch({ type: 'mode', mode: event.target.value as GeometryMode })}><option value="corridor">Koridor / sokak</option><option value="polygon">Çokgen / boş arazi</option></select></section>}
    {state.step === 1 && state.analysis && <DrawStep key={state.analysis.id} analysisId={state.analysis.id} initialMode={state.mode} lockedMode center={state.location} savedGeometry={state.analysis.geometry} savedMeasurements={state.analysis.measurements} onModeChange={(mode) => dispatch({ type: 'mode', mode })} onSaved={() => { void refresh(state.analysis!.id); }} />}
    {state.step === 2 && state.analysis && <PhotoStep analysis={state.analysis} onAnalysisChange={(analysis) => dispatch({ type: 'analysis', analysis })} />}
    {state.step === 3 && <PreferencesStep goal={state.goal} params={state.params} onGoalChange={(goal) => dispatch({ type: 'goal', goal })} onParamsChange={(params) => dispatch({ type: 'params', params })} onValidityChange={(valid) => dispatch({ type: 'prefsValid', valid })} />}
    {state.step === 4 && <section className="wizard-step" aria-labelledby="result-heading">
      <h2 id="result-heading">Sonuç</h2>
      <p role={summary.valid === 0 ? 'alert' : 'status'}>{summary.headline}</p>
      <p>Ölçüm sayısı: {state.analysis?.measurements.length ?? 0}. Ayrıntılı sonuç ekranı C9 görevinde gelecek.</p>
      {summary.total > summary.valid && <ul aria-label="Geçersiz senaryolar">{state.analysis?.scenarios.filter((scenario) => !scenario.valid).map((scenario) => <li key={scenario.id}>{GOAL_TR[scenario.goal]} senaryosu: {scenario.invalid_reasons.join(' ') || 'neden belirtilmedi'}</li>)}</ul>}
      {summary.warnings.length > 0 && <><h3>Uyarılar</h3><ul>{summary.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></>}
    </section>}
    {state.error && <p role="alert">{state.error}</p>}
    {state.loading && <p role="status">İşlem sürüyor…</p>}
    <div className="wizard-navigation"><button type="button" onClick={() => dispatch({ type: 'step', step: Math.max(0, state.step - 1) as Step })} disabled={state.step === 0 || state.loading}>Geri</button><button type="button" onClick={() => void next()} disabled={state.step === 4 || state.loading || !canAdvance}>{state.loading ? 'Bekleyin…' : state.step === 3 ? 'Senaryoları oluştur' : 'İleri'}</button></div>
  </main>;
}
