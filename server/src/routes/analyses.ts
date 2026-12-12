import { Router } from 'express';
import {
  AnalysisSchema, DesignParamsSchema, FieldMeasurementSchema, SiteGeometrySchema,
  UserCorrectionsSchema, PhotoAnalysisSchema, AdviceRequestSchema, adviceFacts, plausiblePhotoWidths, computeMeasurements, filterPlants, buildScenarios, photoFacts, type Analysis,
} from '@urban2053/shared';
import type { AnalysisStore } from '../store.js';
import type { createClimateService } from '../services/openMeteo.js';
import type { loadCatalog } from '../services/catalog.js';
import type { PhotoAnalyzer } from '../services/ai/index.js';
import type { AdviceWriter } from '../services/ai/advice.js';
import { photoBody, readPhoto, PhotoInputError } from '../services/ai/upload.js';
import { demoDirectory, saveDemo, validDemoName } from '../services/demo.js';
import { apiError } from '../errors.js';

const CreateSchema = AnalysisSchema.pick({ location: true, mode: true, goal: true }).strict();
const GeometrySchema = AnalysisSchema.pick({ params: true }).extend({
  geometry: SiteGeometrySchema, field_measurements: FieldMeasurementSchema.array(),
}).strict();
const ScenarioRequest = AnalysisSchema.pick({ goal: true }).extend({ params: DesignParamsSchema }).strict();
const CorrectionsRequest = UserCorrectionsSchema.partial().strict();

export interface AnalysisDependencies {
  measure: typeof computeMeasurements;
  climate: ReturnType<typeof createClimateService>;
  catalog: typeof loadCatalog;
  plants: typeof filterPlants;
  scenarios: typeof buildScenarios;
  photo: PhotoAnalyzer;
  advice: AdviceWriter;
}

type ScenarioRun =
  | { ok: true; analysis: Analysis; plant_candidates: Analysis['plant_candidates']; scenarios: Analysis['scenarios'] }
  | { ok: false; status: number; code: string; message_tr: string; details?: unknown };

// shared/scenarios.ts adds this when climate is missing. It is dropped once climate has arrived, and also when the
// climate step already reported the failure (CLIMATE_FAILED_WARNING says the same thing), so it never shows twice.
const NO_CLIMATE_SCENARIO_WARNING = 'İklim verisi yok; bitki ve yağmur bahçesi önerilerini sahada kontrol edin.';
const CLIMATE_FAILED_WARNING = 'İklim verisi alınamadı; bitki ve yağmur bahçesi önerilerini sahada kontrol edin.';
const CLIMATE_LATE_WARNING = 'İklim verisi senaryolardan sonra geldi; senaryolar yeniden hesaplanamadı, gösterilen senaryolar önceki iklim bilgisiyle üretildi.';
const MOCK_PHOTO_WARNING = 'Deneme verisi: gerçek görsel analiz yapılmadı.';
const CATALOG_PHOTO_WARNING = 'Müdahale kataloğu alınamadı; görsel öneriler sınırlandı.';

/** The drawn geometry plus the photo's rough widths, which the engine uses only where nothing better is known. */
function withPhotoWidths(geometry: NonNullable<Analysis['geometry']>, photo: Analysis['photo']): NonNullable<Analysis['geometry']> {
  const { photo_widths: _old, ...rest } = geometry;
  if (photo?.status !== 'ok' || !photo.width_estimates) return rest;
  const w = plausiblePhotoWidths(photo.width_estimates);
  return w.sidewalk_m === null && w.road_m === null ? rest : { ...rest, photo_widths: w };
}

/** Turkish 422 message for a geometry request that fails the schema, naming the part that is wrong. */
function geometryRequestMessage(issues: { path: PropertyKey[] }[]): string {
  const top = String(issues[0]?.path[0] ?? '');
  if (top === 'field_measurements') return 'Saha ölçüleri sıfırdan büyük sayılar olmalı; boş veya hatalı ölçüyü silin.';
  if (top === 'params') return 'Tasarım parametrelerini kontrol edin: yaya geçişi 0\'dan büyük, tampon ve uç boşluğu negatif olmamalı.';
  if (top === 'geometry') {
    const part = String(issues[0]?.path[1] ?? '');
    if (part === 'excluded_intervals') return 'Engel aralıklarında bitiş başlangıçtan büyük olmalı ve neden yazılmalı.';
    return 'Çizim geçersiz: saha, enkesit veya korunan alan koordinatlarını kontrol edip yeniden çizin.';
  }
  return 'Geometri bilgilerini kontrol edin.';
}

export function createAnalysesRouter(store: AnalysisStore, deps: AnalysisDependencies, directory = demoDirectory) {
  const router = Router();

  /** Runs measurements → plant filter → scenarios with the shared engines on the latest stored record. */
  async function runScenarios(id: string, goal: Analysis['goal'], params: Analysis['params']): Promise<ScenarioRun> {
    const catalog = await deps.catalog();
    if (!catalog.ok) return { ok: false, status: 503, code: 'CATALOG_UNAVAILABLE', message_tr: 'Kaynaklı katalog henüz hazır değil.', details: catalog.errors };
    const latest = store.get(id)!;
    if (!latest.geometry) return { ok: false, status: 409, code: 'GEOMETRY_REQUIRED', message_tr: 'Önce alan geometrisini kaydedin.' };
    const measurements = deps.measure(withPhotoWidths(latest.geometry, latest.photo), latest.mode, params, store.getFieldMeasurements(latest.id));
    if (!measurements.ok) {
      const pending = measurements.errors.some(e => e.code === 'NOT_IMPLEMENTED');
      return { ok: false, status: pending ? 503 : 422, code: pending ? 'NOT_IMPLEMENTED' : 'INVALID_GEOMETRY',
        message_tr: measurements.errors[0]?.message_tr ?? 'Ölçüm hesaplanamadı.', details: measurements.errors };
    }
    const values = measurements.value.measurements;
    const plant_candidates = deps.plants(catalog.value.plants, latest.climate, {
      mode: latest.mode, candidate_strip_width_m: values.find(m => m.key === 'candidate_strip_width')?.value ?? null,
      irrigation: params.irrigation, light: params.light,
    });
    const result = deps.scenarios({ mode: latest.mode, goal, params, measurements: values,
      excluded_intervals: latest.geometry.excluded_intervals, climate: latest.climate,
      plant_candidates, interventions: catalog.value.interventions, photo_facts: photoFacts(latest.photo) });
    if (!result.ok) {
      const pending = result.errors.some(e => e.code === 'NOT_IMPLEMENTED');
      return { ok: false, status: pending ? 503 : 422, code: pending ? 'NOT_IMPLEMENTED' : 'SCENARIO_FAILED',
        message_tr: result.errors[0]?.message_tr ?? 'Senaryo oluşturulamadı.', details: result.errors };
    }
    const climateFailed = latest.warnings.includes(CLIMATE_FAILED_WARNING);
    // Measurements are recomputed with the chosen params, so they replace the geometry-step warnings.
    store.setWarnings(id, 'geometry', measurements.warnings);
    const warnings = store.setWarnings(id, 'scenarios',
      result.warnings.filter(w => w !== NO_CLIMATE_SCENARIO_WARNING || (!latest.climate && !climateFailed)));
    const analysis = store.save({ ...latest, goal, params, measurements: values, plant_candidates, scenarios: result.value.scenarios, warnings });
    return { ok: true, analysis, plant_candidates, scenarios: result.value.scenarios };
  }
  router.post('/', (req, res) => {
    const input = CreateSchema.safeParse(req.body);
    if (!input.success) { apiError(res, 400, 'INVALID_REQUEST', 'Analiz bilgilerini kontrol edin.', input.error.issues); return; }
    res.status(201).json(store.create(input.data));
  });
  router.get('/:id', (req, res) => {
    const analysis = store.get(req.params.id);
    if (!analysis) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    res.json(analysis);
  });
  router.put('/:id/geometry', (req, res) => {
    const analysis = store.get(req.params.id);
    if (!analysis) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    const input = GeometrySchema.safeParse(req.body);
    if (!input.success) { apiError(res, 422, 'INVALID_GEOMETRY', geometryRequestMessage(input.error.issues), input.error.issues); return; }
    const { geometry: sent, params, field_measurements } = input.data;
    const { photo_widths: _fromClient, ...geometry } = sent; // photo widths are set by the server only
    if ((analysis.mode === 'corridor' && geometry.site.type !== 'LineString') ||
        (analysis.mode === 'polygon' && geometry.site.type !== 'Polygon')) {
      apiError(res, 422, 'INVALID_GEOMETRY', 'Geometri tipi analiz moduna uygun değil.'); return;
    }
    const result = deps.measure(geometry, analysis.mode, params, field_measurements);
    if (!result.ok) {
      const pending = result.errors.some(e => e.code === 'NOT_IMPLEMENTED');
      apiError(res, pending ? 503 : 422, pending ? 'NOT_IMPLEMENTED' : 'INVALID_GEOMETRY',
        result.errors[0]?.message_tr ?? 'Geometri hesaplanamadı.', result.errors); return;
    }
    store.setWarnings(analysis.id, 'scenarios', []);
    const warnings = store.setWarnings(analysis.id, 'geometry', result.warnings);
    store.save({ ...analysis, geometry, params, measurements: result.value.measurements,
      plant_candidates: [], scenarios: [], warnings });
    store.setFieldMeasurements(analysis.id, field_measurements);
    res.json({ measurements: result.value.measurements, warnings: result.warnings });
  });
  router.post('/:id/photo', (req, res, next) => {
    if (!store.get(req.params.id)) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    next();
  }, photoBody, async (req, res) => {
    let image;
    try { image = await readPhoto(req); }
    catch (error) {
      if (error instanceof PhotoInputError) { apiError(res, error.status, error.code, error.message); return; }
      throw error;
    }
    // The raw bytes are never persisted or logged.
    const catalog = await deps.catalog().catch(() => null);
    const catalogIds = catalog?.ok ? catalog.value.interventions.map(item => item.id) : [];
    const result = await deps.photo.analyze(image, catalogIds).catch(() => null);
    const parsed = PhotoAnalysisSchema.safeParse(result);
    const photo = parsed.success ? parsed.data : PhotoAnalysisSchema.parse({
      status: 'failed', model: deps.photo.name, error: { code: 'AI_ANALYSIS_FAILED',
        message_tr: 'Görsel analiz yapılamadı; harita ve iklim ile devam edebilirsiniz.' },
    });
    const latest = store.get(req.params.id)!;
    const area_type = photo.status === 'ok' && photo.model !== 'mock' && !latest.area_type.confirmed
      ? { value: photo.area_type.value, source: 'ai' as const, confirmed: false } : latest.area_type;
    store.setWarnings(latest.id, 'scenarios', []);
    const warnings = store.setWarnings(latest.id, 'photo', [
      ...(!catalog?.ok ? [CATALOG_PHOTO_WARNING] : []),
      ...(photo.status === 'failed' ? [photo.error.message_tr] : photo.model === 'mock' ? [MOCK_PHOTO_WARNING] : []),
    ]);
    // Recompute the measurements so the photo's widths fill what the map could not give (labelled, lowest priority).
    const remeasured = latest.geometry ? deps.measure(withPhotoWidths(latest.geometry, photo), latest.mode, latest.params, store.getFieldMeasurements(latest.id)) : null;
    const measurements = remeasured?.ok ? remeasured.value.measurements : latest.measurements;
    store.save({ ...latest, photo, area_type, warnings, measurements, scenarios: [] });
    res.json(photo);
  });
  router.patch('/:id/observations', (req, res) => {
    const analysis = store.get(req.params.id);
    if (!analysis) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    const input = CorrectionsRequest.safeParse(req.body);
    if (!input.success) { apiError(res, 400, 'INVALID_REQUEST', 'Düzeltme bilgilerini kontrol edin.', input.error.issues); return; }
    const corrections = input.data;
    const photo = analysis.photo?.status === 'ok'
      ? { ...analysis.photo, user_corrections: { ...analysis.photo.user_corrections, ...corrections } }
      : analysis.photo;
    if ((corrections.obstacles_added || corrections.obstacles_removed) && photo?.status !== 'ok') {
      apiError(res, 409, 'PHOTO_REQUIRED', 'Engel düzeltmesi için önce görsel analiz gereklidir.'); return;
    }
    const area_type = corrections.area_type != null
      ? { value: corrections.area_type, source: 'user' as const, confirmed: true }
      : analysis.area_type;
    const warnings = store.setWarnings(analysis.id, 'scenarios', []);
    res.json(store.save({ ...analysis, area_type, photo, scenarios: [], warnings }));
  });
  router.post('/:id/climate', async (req, res) => {
    const analysis = store.get(req.params.id);
    if (!analysis) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    const climate = await deps.climate(analysis.location).catch(() => null);
    const latest = store.get(analysis.id)!;
    const warnings = store.setWarnings(latest.id, 'climate', climate ? [] : [CLIMATE_FAILED_WARNING]);
    const hadScenarios = latest.scenarios.length > 0;
    store.save({ ...latest, climate, warnings });
    if (hadScenarios) {
      // Climate arrived after scenarios: recompute them with the new climate instead of silently deleting them.
      const rerun = await runScenarios(latest.id, latest.goal, latest.params).catch(() => null);
      if (!rerun?.ok) {
        const current = store.get(latest.id)!;
        store.save({ ...current, warnings: store.setWarnings(latest.id, 'climate', [...(climate ? [] : [CLIMATE_FAILED_WARNING]), CLIMATE_LATE_WARNING]) });
      }
    }
    res.json(climate);
  });
  router.post('/:id/advice', async (req, res) => {
    const analysis = store.get(req.params.id);
    if (!analysis) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    const input = AdviceRequestSchema.safeParse(req.body ?? {});
    if (!input.success) { apiError(res, 400, 'INVALID_REQUEST', 'Yorum isteğini kontrol edin.', input.error.issues); return; }
    if (!analysis.geometry) { apiError(res, 409, 'GEOMETRY_REQUIRED', 'Önce alan geometrisini kaydedin.'); return; }
    const facts = adviceFacts(analysis, input.data);
    if (!facts) { apiError(res, 422, 'ADVICE_STREET_ONLY', 'Yorum yalnız sokak ve cadde analizlerinde hazırlanır.'); return; }
    res.json(await deps.advice.write(facts));
  });
  router.post('/:id/scenarios', async (req, res) => {
    const analysis = store.get(req.params.id);
    if (!analysis) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    if (!analysis.geometry) { apiError(res, 409, 'GEOMETRY_REQUIRED', 'Önce alan geometrisini kaydedin.'); return; }
    const input = ScenarioRequest.safeParse(req.body);
    if (!input.success) { apiError(res, 400, 'INVALID_REQUEST', 'Senaryo tercihlerini kontrol edin.', input.error.issues); return; }
    const { goal, params } = input.data;
    const run = await runScenarios(analysis.id, goal, params);
    if (!run.ok) { apiError(res, run.status, run.code, run.message_tr, run.details); return; }
    res.json({ plant_candidates: run.plant_candidates, scenarios: run.scenarios });
  });
  // Explicit local operator action; never save a partial or invalid design as a finished demo.
  router.post('/:id/demo/:name', async (req, res) => {
    const analysis = store.get(req.params.id);
    if (!analysis) { apiError(res, 404, 'ANALYSIS_NOT_FOUND', 'Analiz bulunamadı.'); return; }
    const name = req.params.name;
    if (!validDemoName(name)) { apiError(res, 400, 'INVALID_DEMO_NAME', 'Demo adı geçersiz.'); return; }
    if (!analysis.geometry || !analysis.measurements.length || !analysis.scenarios.some(s => s.valid)) {
      apiError(res, 409, 'DEMO_INCOMPLETE', 'Demo kaydetmek için geometri, ölçüm ve geçerli senaryo gereklidir.'); return;
    }
    try {
      res.status(201).json(await saveDemo(name, analysis, directory));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        apiError(res, 409, 'DEMO_EXISTS', 'Bu isimde demo zaten kayıtlı. Başka isim seçin.'); return;
      }
      apiError(res, 500, 'DEMO_SAVE_FAILED', 'Demo dosyası kaydedilemedi.');
    }
  });
  return router;
}
