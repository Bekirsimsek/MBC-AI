import { DESIGN_PARAM_DEFAULTS, regulationParams, type StreetUse, type Analysis, type DesignParams, type GeometryMode, type Goal, type Polygon } from '@urban2053/shared';
import type { LatLngLiteral } from 'leaflet';

export type Step = 0 | 1 | 2 | 3 | 4;
export type ClimateStatus = 'idle' | 'loading' | 'ready' | 'failed';
export type WizardState = {
  step: Step; location: LatLngLiteral | null; mode: GeometryMode; goal: Goal; params: DesignParams;
  analysis: Analysis | null; climate: ClimateStatus; prefsValid: boolean; loading: boolean; error: string | null;
  placeLabel: string | null;
  /** Corridor: where the street's zoning use came from: a guess from the map, the user's own choice, or not known yet. */
  streetUseSource: 'guess' | 'user' | null;
  streetUseEvidence: string | null;
  /** Street and neighbourhood of the picked point, from the map. */
  streetLabel: string | null;
  /** Lot flow: a parcel handed over from the land scan, drawn for the user on the drawing step until saved. */
  draftSite: Polygon | null;
};
export type WizardAction =
  | { type: 'location'; location: LatLngLiteral } | { type: 'mode'; mode: GeometryMode }
  | { type: 'analysis'; analysis: Analysis } | { type: 'step'; step: Step }
  | { type: 'goal'; goal: Goal } | { type: 'params'; params: DesignParams } | { type: 'prefsValid'; valid: boolean }
  | { type: 'climate'; id: string; status: ClimateStatus; analysis?: Analysis }
  | { type: 'loading'; loading: boolean } | { type: 'error'; error: string | null }
  | { type: 'place'; label: string | null }
  | { type: 'streetGuess'; use: StreetUse | null; evidence: string | null; label?: string | null }
  | { type: 'streetUse'; use: StreetUse; roadWidth: number | null }
  | { type: 'draftSite'; site: Polygon | null }
  | { type: 'demo'; analysis: Analysis } | { type: 'reset' };

export const STEP_LABELS = ['Konum', 'Çizim', 'Fotoğraf', 'Tercihler', 'Sonuç'] as const;

/** Step names in each section's own words. */
export function stepLabel(step: Step, mode: GeometryMode): string {
  if (mode === 'polygon') return ['Konum', 'Alanı çiz', 'Fotoğraf', 'Kullanım', 'Sonuç'][step]!;
  return ['Konum', 'Sokağı çiz', 'Fotoğraf', 'Tercihler', 'Sonuç'][step]!;
}

export const MODE_TITLE_TR: Record<GeometryMode, string> = { polygon: 'Boş arazi yeşillendirme', corridor: 'Sokak / cadde peyzaj tasarımı' };

/** Steps shown for a mode: both sections have the optional photo step. */
export function stepsFor(_mode: GeometryMode): Step[] {
  return [0, 1, 2, 3, 4];
}

export function nextStep(step: Step, mode: GeometryMode): Step {
  const steps = stepsFor(mode);
  return steps[Math.min(steps.length - 1, steps.indexOf(step) + 1)] ?? step;
}

export function prevStep(step: Step, mode: GeometryMode): Step {
  const steps = stepsFor(mode);
  return steps[Math.max(0, steps.indexOf(step) - 1)] ?? step;
}

/** A lot needs a land use, and a tree lot also needs the tree kind. Corridors have no such choice. */
export function landUseReady(mode: GeometryMode, params: DesignParams): boolean {
  if (mode !== 'polygon') return true;
  return (params.land_use === 'agriculture' && params.farming !== null) || (params.land_use === 'trees' && params.tree_kind !== null);
}

/** Params sent with the scenario request: the lot choice never leaks into a corridor analysis. */
export function paramsForMode(mode: GeometryMode, params: DesignParams): DesignParams {
  return mode === 'polygon' ? params : { ...params, land_use: null, tree_kind: null, farming: null };
}

export const initialWizardState: WizardState = {
  step: 0, location: null, mode: 'polygon', goal: 'balanced', params: { ...DESIGN_PARAM_DEFAULTS, ...regulationParams('residential', null) },
  analysis: null, climate: 'idle', prefsValid: true, loading: false, error: null, placeLabel: null,
  streetUseSource: null, streetUseEvidence: null, streetLabel: null, draftSite: null,
};

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case 'draftSite': return { ...state, draftSite: action.site };
    // A saved demo opens straight on the result; nothing is requested, so climate is only what the file holds.
    case 'demo': return {
      ...initialWizardState, step: 4, mode: action.analysis.mode, goal: action.analysis.goal,
      params: { ...initialWizardState.params, ...action.analysis.params }, analysis: action.analysis,
      location: { lat: action.analysis.location.lat, lng: action.analysis.location.lon },
      climate: action.analysis.climate ? 'ready' : 'failed', placeLabel: action.analysis.location.label,
    };
    case 'reset': return initialWizardState;
    case 'location': return { ...state, location: action.location, placeLabel: null, streetLabel: null, error: null, draftSite: null, ...(state.streetUseSource === 'guess' ? { streetUseSource: null, streetUseEvidence: null } : {}) };
    case 'streetGuess': {
      state = { ...state, streetLabel: action.label ?? null };
      // The user's own choice always wins over a guess from the map.
      if (state.streetUseSource === 'user' || !action.use) return state.streetUseSource === 'user' ? state : { ...state, streetUseSource: null, streetUseEvidence: null };
      return { ...state, streetUseSource: 'guess', streetUseEvidence: action.evidence, params: { ...state.params, street_use: action.use, ...regulationParams(action.use, null) } };
    }
    case 'streetUse': return { ...state, streetUseSource: 'user', params: { ...state.params, street_use: action.use, ...regulationParams(action.use, action.roadWidth) } };
    case 'place': return { ...state, placeLabel: action.label };
    case 'mode': return { ...state, mode: action.mode };
    case 'analysis': {
      // A new analysis id means a fresh start: its climate lookup has not begun yet.
      const fresh = state.analysis?.id !== action.analysis.id;
      return { ...state, analysis: action.analysis, climate: fresh ? 'idle' : state.climate, error: null };
    }
    case 'step': return { ...state, step: action.step, error: null };
    case 'goal': return { ...state, goal: action.goal };
    case 'params': return { ...state, params: action.params };
    case 'prefsValid': return { ...state, prefsValid: action.valid };
    case 'climate': {
      // Ignore late answers for an analysis the user has already left.
      if (state.analysis?.id !== action.id) return state;
      return { ...state, climate: action.status, analysis: action.analysis ?? state.analysis };
    }
    case 'loading': return { ...state, loading: action.loading };
    case 'error': return { ...state, error: action.error, loading: false };
  }
}

export const CLIMATE_STATUS_TR: Record<ClimateStatus, string> = {
  idle: 'İklim verisi henüz istenmedi.',
  loading: 'İklim verisi arka planda alınıyor…',
  ready: 'İklim verisi alındı (Open-Meteo / ERA5).',
  failed: 'İklim verisi alınamadı; bitki önerilerini sahada kontrol etmeniz gerekecek.',
};

/** What the result step must say honestly: valid scenario count and every warning from the server. */
export function resultSummary(analysis: Analysis | null) {
  const scenarios = analysis?.scenarios ?? [];
  const valid = scenarios.filter((scenario) => scenario.valid).length;
  const landUse = analysis?.mode === 'polygon' ? analysis.params.land_use : null;
  if (landUse) {
    return {
      valid,
      total: scenarios.length,
      warnings: analysis?.warnings ?? [],
      headline: valid > 0 ? 'Bu alan için bir plan hazır.' : 'Bu alan için uygulanabilir bir plan çıkmadı. Nedeni aşağıda.',
    };
  }
  return {
    valid,
    total: scenarios.length,
    warnings: analysis?.warnings ?? [],
    headline: valid >= 2
      ? `${valid} uygun seçenek hazırlandı.`
      : valid === 1
        ? 'Yalnız 1 uygun seçenek çıktı; karşılaştırma için en az iki gerekirdi.'
        : 'Uygun bir seçenek çıkmadı. Nedenler aşağıda.',
  };
}

/** True when the location step can continue with the existing analysis: same mode and same picked location. */
export function canReuseAnalysis(state: Pick<WizardState, 'analysis' | 'location' | 'mode'>): boolean {
  return Boolean(state.analysis && state.location && state.analysis.mode === state.mode &&
    state.analysis.location.lat === state.location.lat && state.analysis.location.lon === state.location.lng);
}
