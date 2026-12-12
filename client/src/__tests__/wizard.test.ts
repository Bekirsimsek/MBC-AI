import type { Polygon } from '@urban2053/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import lotFixture from '../../../shared/fixtures/lot.analysis.json' with { type: 'json' };
import { AnalysisSchema, type Analysis } from '@urban2053/shared';
import { canReuseAnalysis, initialWizardState, landUseReady, nextStep, paramsForMode, prevStep, resultSummary, stepsFor, wizardReducer } from '../wizardState';
import { photoTypeError, resizeImageForUpload } from '../lib/imageResize';
import { widthError } from '../PreferencesStep';
import { layersFromGeometry, obstaclesFromGeometry } from '../map/drawTools';

const lot: Analysis = AnalysisSchema.parse(lotFixture);

describe('wizard reducer', () => {
  it('starts with a fresh climate status for a new analysis and ignores late answers for an old one', () => {
    let state = wizardReducer(initialWizardState, { type: 'analysis', analysis: lot });
    expect(state.climate).toBe('idle');
    state = wizardReducer(state, { type: 'climate', id: lot.id, status: 'loading' });
    expect(state.climate).toBe('loading');
    const other = { ...lot, id: 'other' };
    state = wizardReducer(state, { type: 'analysis', analysis: other });
    expect(state.climate).toBe('idle');
    const late = wizardReducer(state, { type: 'climate', id: lot.id, status: 'ready', analysis: lot });
    expect(late).toBe(state);
  });

  it('keeps the climate status when the same analysis is refreshed', () => {
    let state = wizardReducer(initialWizardState, { type: 'analysis', analysis: lot });
    state = wizardReducer(state, { type: 'climate', id: lot.id, status: 'ready' });
    state = wizardReducer(state, { type: 'analysis', analysis: { ...lot, warnings: [] } });
    expect(state.climate).toBe('ready');
  });

  it('moves steps, clears the error and stops loading on error', () => {
    let state = wizardReducer(initialWizardState, { type: 'loading', loading: true });
    state = wizardReducer(state, { type: 'error', error: 'Hata' });
    expect(state).toMatchObject({ loading: false, error: 'Hata' });
    expect(wizardReducer(state, { type: 'step', step: 2 })).toMatchObject({ step: 2, error: null });
  });
});

describe('result summary', () => {
  it('says how many scenarios are valid and lists the warnings', () => {
    const summary = resultSummary(lot);
    expect(summary.valid).toBe(lot.scenarios.filter((s) => s.valid).length);
    expect(summary.warnings).toEqual(lot.warnings);
  });
  it('never reports success without a valid scenario', () => {
    const none = resultSummary({ ...lot, scenarios: lot.scenarios.map((s) => ({ ...s, valid: false })) });
    expect(none.valid).toBe(0);
    expect(none.headline).toMatch(/Uygun bir seçenek çıkmadı/);
    expect(resultSummary({ ...lot, scenarios: [lot.scenarios[0]!] }).headline).toMatch(/Yalnız 1/);
    expect(resultSummary(null).headline).toMatch(/çıkmadı/);
  });
});

describe('photo preparation', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('accepts only JPEG and PNG', () => {
    expect(photoTypeError({ type: 'image/jpeg' })).toBeNull();
    expect(photoTypeError({ type: 'image/png' })).toBeNull();
    expect(photoTypeError({ type: 'image/heic' })).toMatch(/JPEG veya PNG/);
  });
  it('turns a decode failure into a Turkish message', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('The source image could not be decoded.')));
    const file = new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' });
    await expect(resizeImageForUpload(file)).rejects.toThrow('Fotoğraf okunamadı.');
  });
  it('rejects an unsupported type before decoding', async () => {
    const decode = vi.fn();
    vi.stubGlobal('createImageBitmap', decode);
    await expect(resizeImageForUpload(new File([''], 'x.gif', { type: 'image/gif' }))).rejects.toThrow('JPEG veya PNG');
    expect(decode).not.toHaveBeenCalled();
  });
});

describe('preferences', () => {
  it('never reads an empty width as 0', () => {
    expect(widthError('pedestrian_clear_m', '')).toBe('Bir değer girin.');
    expect(widthError('pedestrian_clear_m', '0')).toMatch(/0'dan büyük/);
    expect(widthError('pedestrian_clear_m', '1,8')).toBeNull();
    expect(widthError('buffer_m', '0')).toBeNull();
    expect(widthError('buffer_m', '-1')).toMatch(/negatif/);
  });
});

describe('going back to the drawing step', () => {
  it('restores saved geometry and obstacles as editable layers', () => {
    const layers = layersFromGeometry('polygon', lot.geometry);
    expect(layers.map((l) => l.role)).toEqual(['polygon-site', ...lot.geometry!.protected.map(() => 'polygon-protected')]);
    expect(layersFromGeometry('corridor', lot.geometry)).toEqual([]);
    expect(layersFromGeometry('polygon', null)).toEqual([]);
    expect(obstaclesFromGeometry({ ...lot.geometry!, excluded_intervals: [{ start_m: 1, end_m: 2, reason: 'ağaç' }] }))
      .toEqual([{ start_m: 1, end_m: 2, reason: 'ağaç' }]);
  });
});

describe('returning to the location step', () => {
  const analysis = AnalysisSchema.parse(lotFixture);
  const location = { lat: analysis.location.lat, lng: analysis.location.lon };
  it('keeps the analysis when location and mode are unchanged', () => {
    expect(canReuseAnalysis({ analysis, location, mode: analysis.mode })).toBe(true);
  });
  it('starts a new analysis when the location or mode changed', () => {
    expect(canReuseAnalysis({ analysis, location: { ...location, lat: location.lat + 0.001 }, mode: analysis.mode })).toBe(false);
    expect(canReuseAnalysis({ analysis, location, mode: analysis.mode === 'polygon' ? 'corridor' : 'polygon' })).toBe(false);
    expect(canReuseAnalysis({ analysis: null, location, mode: analysis.mode })).toBe(false);
  });
});

describe('alan (çokgen) akışı', () => {
  it('has the optional photo step for a lot too, in both directions', () => {
    expect(stepsFor('polygon')).toEqual([0, 1, 2, 3, 4]);
    expect(nextStep(1, 'polygon')).toBe(2);
    expect(prevStep(3, 'polygon')).toBe(2);
    expect(nextStep(1, 'corridor')).toBe(2);
    expect(prevStep(3, 'corridor')).toBe(2);
    expect(nextStep(4, 'polygon')).toBe(4);
  });

  it('needs a land use, and a tree kind for trees, only for a lot', () => {
    const base = initialWizardState.params;
    expect(landUseReady('polygon', base)).toBe(false);
    expect(landUseReady('polygon', { ...base, land_use: 'trees' })).toBe(false);
    expect(landUseReady('polygon', { ...base, land_use: 'trees', tree_kind: 'fruit' })).toBe(true);
    expect(landUseReady('polygon', { ...base, land_use: 'agriculture' })).toBe(false);
    expect(landUseReady('polygon', { ...base, land_use: 'agriculture', farming: 'greenhouse' })).toBe(true);
    expect(landUseReady('corridor', base)).toBe(true);
  });

  it('never sends the lot choice with a corridor analysis', () => {
    const params = { ...initialWizardState.params, land_use: 'trees' as const, tree_kind: 'fruit' as const };
    expect(paramsForMode('corridor', params)).toMatchObject({ land_use: null, tree_kind: null, farming: null });
    expect(paramsForMode('polygon', params)).toMatchObject({ land_use: 'trees', tree_kind: 'fruit' });
  });
});

describe('sokak türü: konumdan tahmin, kullanıcı seçimi', () => {
  it('pre-selects a guessed use with its regulation widths, and the user choice wins', async () => {
    const { initialWizardState, wizardReducer } = await import('../wizardState');
    const guessed = wizardReducer(initialWizardState, { type: 'streetGuess', use: 'mixed_commercial', evidence: 'Tıkladığınız yerde kafe var.' });
    expect(guessed).toMatchObject({ streetUseSource: 'guess', streetUseEvidence: 'Tıkladığınız yerde kafe var.' });
    expect(guessed.params).toMatchObject({ street_use: 'mixed_commercial', pedestrian_clear_m: 2, buffer_m: 0.5 });
    const chosen = wizardReducer(guessed, { type: 'streetUse', use: 'residential', roadWidth: null });
    expect(chosen).toMatchObject({ streetUseSource: 'user' });
    expect(wizardReducer(chosen, { type: 'streetGuess', use: 'industrial', evidence: 'x' }).params.street_use).toBe('residential');
  });
  it('asks when the map says nothing, and forgets a guess when the point moves', async () => {
    const { initialWizardState, wizardReducer } = await import('../wizardState');
    expect(wizardReducer(initialWizardState, { type: 'streetGuess', use: null, evidence: null }).streetUseSource).toBeNull();
    const guessed = wizardReducer(initialWizardState, { type: 'streetGuess', use: 'residential', evidence: 'e' });
    expect(wizardReducer(guessed, { type: 'location', location: { lat: 1, lng: 1 } }).streetUseSource).toBeNull();
  });
});

describe('taramadan gelen parça', () => {
  it('keeps the handed-over parcel until the user picks another place', async () => {
    const { initialWizardState, wizardReducer } = await import('../wizardState');
    const site: Polygon = { type: 'Polygon', coordinates: [[[32, 39], [32.001, 39], [32.001, 39.001], [32, 39.001], [32, 39]]] };
    let s = wizardReducer(initialWizardState, { type: 'location', location: { lat: 39.0005, lng: 32.0005 } });
    s = wizardReducer(s, { type: 'draftSite', site });
    expect(s.draftSite).toEqual(site);
    s = wizardReducer(s, { type: 'mode', mode: 'polygon' });
    expect(s.draftSite).toEqual(site);
    expect(wizardReducer(s, { type: 'location', location: { lat: 41, lng: 29 } }).draftSite).toBeNull();
  });
});
