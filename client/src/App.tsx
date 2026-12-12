import { CONTRACT_VERSION, DESIGN_PARAM_DEFAULTS, type Analysis, type DesignParams, type GeometryMode, type Goal, type Measurement } from '@urban2053/shared';
import { useReducer } from 'react';
import type { LatLngLiteral } from 'leaflet';
import { createAnalysis, saveScenarios } from './api';
import { LocationStep } from './LocationStep';
import { DrawStep } from './DrawStep';
import { PhotoStep } from './PhotoStep';
import { PreferencesStep } from './PreferencesStep';

type Step = 0 | 1 | 2 | 3 | 4;
type State = { step: Step; location: LatLngLiteral | null; mode: GeometryMode; goal: Goal; params: DesignParams; analysis: Analysis | null; measurements: Measurement[]; loading: boolean; error: string | null };
type Action =
  | { type: 'location'; location: LatLngLiteral } | { type: 'mode'; mode: GeometryMode }
  | { type: 'analysis'; analysis: Analysis } | { type: 'step'; step: Step }
  | { type: 'goal'; goal: Goal } | { type: 'params'; params: DesignParams }
  | { type: 'measurements'; measurements: Measurement[] } | { type: 'loading'; loading: boolean }
  | { type: 'error'; error: string | null };

const initialState: State = { step: 0, location: null, mode: 'corridor', goal: 'balanced', params: DESIGN_PARAM_DEFAULTS, analysis: null, measurements: [], loading: false, error: null };
function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'location': return { ...state, location: action.location, error: null };
    case 'mode': return { ...state, mode: action.mode };
    case 'analysis': return { ...state, analysis: action.analysis, error: null };
    case 'step': return { ...state, step: action.step, error: null };
    case 'goal': return { ...state, goal: action.goal };
    case 'params': return { ...state, params: action.params };
    case 'measurements': return { ...state, measurements: action.measurements };
    case 'loading': return { ...state, loading: action.loading };
    case 'error': return { ...state, error: action.error, loading: false };
  }
}

const stepLabels = ['Konum', 'Çizim', 'Fotoğraf', 'Tercihler', 'Sonuç'];
export function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const canAdvance = state.step === 0 ? Boolean(state.location) : state.step === 1 ? Boolean(state.analysis?.geometry) : true;

  async function next() {
    if (state.step === 0) {
      if (!state.location) { dispatch({ type: 'error', error: 'Devam etmek için haritada bir konum seçin.' }); return; }
      dispatch({ type: 'loading', loading: true });
      try {
        const analysis = await createAnalysis({ location: { lat: state.location.lat, lon: state.location.lng, label: null }, mode: state.mode, goal: state.goal });
        dispatch({ type: 'analysis', analysis }); dispatch({ type: 'step', step: 1 }); dispatch({ type: 'loading', loading: false });
      } catch (error) { dispatch({ type: 'error', error: error instanceof Error ? error.message : 'Analiz başlatılamadı.' }); }
      return;
    }
    if (state.step === 1 && !state.analysis?.geometry) { dispatch({ type: 'error', error: 'Devam etmek için geçerli geometriyi kaydedin.' }); return; }
    if (state.step === 3 && state.analysis) {
      dispatch({ type: 'loading', loading: true });
      try {
        const result = await saveScenarios(state.analysis.id, state.goal, state.params);
        dispatch({ type: 'analysis', analysis: { ...state.analysis, goal: state.goal, params: state.params, plant_candidates: result.plant_candidates, scenarios: result.scenarios } });
        dispatch({ type: 'step', step: 4 }); dispatch({ type: 'loading', loading: false });
      } catch (error) { dispatch({ type: 'error', error: error instanceof Error ? error.message : 'Senaryolar oluşturulamadı.' }); }
      return;
    }
    dispatch({ type: 'step', step: Math.min(4, state.step + 1) as Step });
  }

  return <main>
    <h1>URBAN2053</h1>
    <p>Önce alanı anla, sonra ölç, kısıtları kontrol et, en son tasarla.</p>
    <p>Prototip sözleşme sürümü {CONTRACT_VERSION}</p>
    <nav aria-label="Analiz adımları" className="wizard-progress">{stepLabels.map((label, index) => <span key={label} aria-current={state.step === index ? 'step' : undefined} className={state.step >= index ? 'active' : ''}>{index + 1}. {label}</span>)}</nav>
    {state.step === 0 && <section><LocationStep selectedPosition={state.location} onPositionSelect={(position) => dispatch({ type: 'location', location: position })} /><label htmlFor="analysis-mode">Analiz türü</label><select id="analysis-mode" value={state.mode} onChange={(event) => dispatch({ type: 'mode', mode: event.target.value as GeometryMode })}><option value="corridor">Koridor / sokak</option><option value="polygon">Çokgen / boş arazi</option></select></section>}
    {state.step === 1 && state.analysis && <DrawStep analysisId={state.analysis.id} initialMode={state.mode} lockedMode center={state.location} onModeChange={(mode) => dispatch({ type: 'mode', mode })} onSaved={(measurements, _warnings, geometry) => { dispatch({ type: 'measurements', measurements }); dispatch({ type: 'analysis', analysis: { ...state.analysis!, geometry, measurements, params: state.params } }); }} />}
    {state.step === 2 && state.analysis && <PhotoStep analysis={state.analysis} onAnalysisChange={(analysis) => dispatch({ type: 'analysis', analysis })} />}
    {state.step === 3 && <PreferencesStep goal={state.goal} params={state.params} onGoalChange={(goal) => dispatch({ type: 'goal', goal })} onParamsChange={(params) => dispatch({ type: 'params', params })} />}
    {state.step === 4 && <section className="wizard-step"><h2>Sonuç</h2><p role="status">Analiz tamamlandı. Sonuç ekranı C9 görevinde ayrıntılandırılacak.</p><p>Ölçüm sayısı: {state.analysis?.measurements.length ?? state.measurements.length}</p></section>}
    {state.error && <p role="alert">{state.error}</p>}
    {state.loading && <p role="status">İşlem sürüyor…</p>}
    <div className="wizard-navigation"><button type="button" onClick={() => dispatch({ type: 'step', step: Math.max(0, state.step - 1) as Step })} disabled={state.step === 0 || state.loading}>Geri</button><button type="button" onClick={() => void next()} disabled={state.step === 4 || state.loading || (!canAdvance && state.step === 0)}>{state.loading ? 'Bekleyin…' : state.step === 3 ? 'Senaryoları oluştur' : 'İleri'}</button></div>
  </main>;
}
