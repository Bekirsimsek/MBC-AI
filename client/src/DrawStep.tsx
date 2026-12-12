import { useMemo, useState } from 'react';
import { DESIGN_PARAM_DEFAULTS, assessSidewalk, regulationParams, type FieldMeasurement, type GeometryMode, type StreetUse, type Measurement, type SiteGeometry } from '@urban2053/shared';
import type { LatLngLiteral } from 'leaflet';
import { saveGeometry } from './api';
import { formatMeasurement, MEASUREMENT_LABEL_TR, HOW_FOUND_TR } from './measurementFormat';
import { DrawingMap } from './map/DrawingMap';
import { SidewalkPanel } from './SidewalkPanel';
import { fieldFromSaved, geometryForMode, layersFromGeometry, obstaclesFromGeometry, previewMeasurements, validObstacles, type DrawnGeometry, type ObstacleDraft } from './map/drawTools';

type DrawStepProps = {
  analysisId?: string | null;
  initialMode?: GeometryMode;
  center?: LatLngLiteral | null;
  onSaved?: (measurements: Measurement[], warnings: string[], geometry: ReturnType<typeof geometryForMode>['geometry']) => void;
  onModeChange?: (mode: GeometryMode) => void;
  lockedMode?: boolean;
  /** Geometry already saved on the server; shown again when the user comes back to this step. */
  savedGeometry?: SiteGeometry | null;
  /** Measurements saved on the server; field (tape) values among them are put back into the inputs. */
  savedMeasurements?: Measurement[];
  /** Street flow: the street's zoning use (guessed from the map or chosen), for the regulation panel. */
  streetUse?: StreetUse;
};

/** Empty input is NaN (unknown), never 0. */
const parseNumberInput = (value: string): number => (value.trim() === '' ? Number.NaN : Number(value));
const numberInputValue = (value: number): string | number => (Number.isFinite(value) ? value : '');

export function DrawStep({ analysisId = null, initialMode = 'polygon', center = null, onSaved, onModeChange, lockedMode = false, savedGeometry = null, savedMeasurements = [], streetUse = 'residential' }: DrawStepProps) {
  const [mode, setMode] = useState<GeometryMode>(initialMode);
  const [layers, setLayers] = useState<DrawnGeometry[]>(() => layersFromGeometry(initialMode, savedGeometry));
  const [obstacles, setObstacles] = useState<ObstacleDraft[]>(() => obstaclesFromGeometry(savedGeometry));
  const [fieldMeasurements, setFieldMeasurements] = useState<FieldMeasurement[]>(() => fieldFromSaved(savedMeasurements));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedWarnings, setSavedWarnings] = useState<string[]>([]);
  const hasFieldWidth = fieldMeasurements.some((item) => item.key === 'sidewalk_width_min');
  const geometryResult = useMemo(
    () => geometryForMode(mode, layers, validObstacles(obstacles), hasFieldWidth),
    [mode, layers, obstacles, hasFieldWidth],
  );
  const params = useMemo(() => {
    const first = previewMeasurements(mode, geometryResult.geometry, DESIGN_PARAM_DEFAULTS, fieldMeasurements);
    const road = first?.ok ? first.value.measurements.find((m) => m.key === 'road_width')?.value ?? null : null;
    return { ...DESIGN_PARAM_DEFAULTS, street_use: streetUse, ...regulationParams(streetUse, road) };
  }, [mode, geometryResult.geometry, fieldMeasurements, streetUse]);
  const preview = useMemo(
    () => previewMeasurements(mode, geometryResult.geometry, params, fieldMeasurements),
    [mode, geometryResult.geometry, params, fieldMeasurements],
  );
  const measurements = preview?.ok ? preview.value.measurements : [];
  const sidewalk = mode === 'corridor' && measurements.length > 0 ? assessSidewalk(measurements, params) : null;
  const previewWarnings = preview?.ok ? preview.warnings : [];
  const pendingError = geometryResult.error ?? (preview && !preview.ok ? preview.errors[0]?.message_tr ?? 'Ölçüm hesaplanamadı.' : null);
  const hasInvalidObstacle = validObstacles(obstacles).length !== obstacles.length;

  function changeMode(nextMode: GeometryMode) {
    setMode(nextMode);
    setLayers([]);
    setError(null);
    setSaved(false);
    onModeChange?.(nextMode);
  }

  function updateFieldMeasurement(key: FieldMeasurement['key'], value: string) {
    const numericValue = Number(value);
    setFieldMeasurements((current) => {
      const rest = current.filter((item) => item.key !== key);
      if (!value || !Number.isFinite(numericValue) || numericValue <= 0) return rest;
      return [...rest, { key, value: numericValue, unit: 'm', note: 'Kullanıcı saha ölçümü' } as FieldMeasurement];
    });
  }

  async function handleSave() {
    setError(null);
    setSaved(false);
    setSavedWarnings([]);
    if (pendingError || !geometryResult.geometry) {
      setError(pendingError ?? 'Geometri eksik.');
      return;
    }
    if (hasInvalidObstacle) {
      setError('Engel aralıklarında bitiş başlangıçtan büyük olmalı ve neden yazılmalı.');
      return;
    }
    if (!analysisId) {
      setError('Geometriyi kaydetmek için önce bir analiz oluşturulmalı.');
      return;
    }
    setSaving(true);
    try {
      const result = await saveGeometry(analysisId, {
        geometry: geometryResult.geometry,
        params,
        field_measurements: fieldMeasurements,
      });
      setSaved(true);
      setSavedWarnings(result.warnings);
      onSaved?.(result.measurements, result.warnings, geometryResult.geometry);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Geometri kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="draw-heading" className="draw-step">
      <h2 id="draw-heading">{mode === 'polygon' ? 'Alanı haritada çizin' : 'Sokağı haritada çizin'}</h2>
      {!lockedMode && <div className="mode-switch" role="group" aria-label="Geometri modu">
        <button type="button" aria-pressed={mode === 'corridor'} onClick={() => changeMode('corridor')}>Koridor</button>
        <button type="button" aria-pressed={mode === 'polygon'} onClick={() => changeMode('polygon')}>Çokgen</button>
      </div>}
      {mode === 'polygon'
        ? <ol className="howto"><li>"Alanın sınırını çiz" düğmesine basın, alanın köşelerine sırayla tıklayın ve ilk noktaya tıklayarak kapatın.</li><li>Ağaç, yapı gibi dokunulmayacak bir yer varsa onu da çizin.</li><li>"Çizimi kaydet" düğmesine basın.</li></ol>
        : <ol className="howto"><li>"Sokak boyunca çizgi çiz" ile kaldırımın başından sonuna bir çizgi çizin.</li><li>"Yolu enine çiz" ile yolu bir binadan karşıdaki binaya çizin (isteğe bağlı); uygulama bu genişliğe göre olması gereken kaldırımı hesaplar.</li><li>Bugünkü kaldırımı da kontrol etmek isterseniz "Kaldırımı enine çiz" ile bina tarafından yol tarafına çizin (isteğe bağlı).</li><li>"Çizimi kaydet" düğmesine basın.</li></ol>}
      {savedGeometry && <p role="note">Kaydedilmiş çizim haritada gösteriliyor. Değiştirirseniz yeniden kaydedin.</p>}
      <DrawingMap mode={mode} layers={layers} onLayersChange={setLayers} center={center} />

      {mode === 'corridor' && (
        <div className="field-measurements">
          <details className="field-details">
          <summary>Şerit metreyle ölçtüyseniz (isteğe bağlı)</summary>
          <p>Haritadaki çizim yeterli. Kaldırımı veya yolu ölçtüyseniz buraya yazabilirsiniz; yazdığınız ölçü çizimden daha doğru kabul edilir.</p>
          <label>En dar kaldırım genişliği (m)<input type="number" min="0" step="0.1" defaultValue={fieldMeasurements.find((f) => f.key === 'sidewalk_width_min')?.value ?? ''} onChange={(event) => updateFieldMeasurement('sidewalk_width_min', event.target.value)} /></label>
          <label>En geniş kaldırım genişliği (m)<input type="number" min="0" step="0.1" defaultValue={fieldMeasurements.find((f) => f.key === 'sidewalk_width_max')?.value ?? ''} onChange={(event) => updateFieldMeasurement('sidewalk_width_max', event.target.value)} /></label>
          <label>Yol genişliği, binadan binaya (m)<input type="number" min="0" step="0.1" defaultValue={fieldMeasurements.find((f) => f.key === 'road_width')?.value ?? ''} onChange={(event) => updateFieldMeasurement('road_width', event.target.value)} /></label>
          </details>
          <h3>Kaldırımdaki engeller (direk, durak, giriş vb.)</h3>
          {obstacles.map((obstacle, index) => (
            <div className="obstacle-row" key={index}>
              <label>Başlangıç (m)<input type="number" min="0" value={numberInputValue(obstacle.start_m)} onChange={(event) => setObstacles((items) => items.map((item, i) => i === index ? { ...item, start_m: parseNumberInput(event.target.value) } : item))} /></label>
              <label>Bitiş (m)<input type="number" min="0" value={numberInputValue(obstacle.end_m)} onChange={(event) => setObstacles((items) => items.map((item, i) => i === index ? { ...item, end_m: parseNumberInput(event.target.value) } : item))} /></label>
              <label>Neden<input value={obstacle.reason} onChange={(event) => setObstacles((items) => items.map((item, i) => i === index ? { ...item, reason: event.target.value } : item))} /></label>
              <button type="button" onClick={() => setObstacles((items) => items.filter((_, i) => i !== index))}>Sil</button>
            </div>
          ))}
          {hasInvalidObstacle && <p>Eksik veya hatalı engel satırları (bitiş başlangıçtan büyük olmalı, neden yazılmalı) ölçüme katılmaz.</p>}
          <button type="button" onClick={() => setObstacles((items) => [...items, { start_m: Number.NaN, end_m: Number.NaN, reason: '' }])}>Engel aralığı ekle</button>
        </div>
      )}

      <div className="measurement-preview" aria-live="polite">
        <h3>Haritadan hesaplanan ölçüler</h3>
        {measurements.length === 0 ? <p>{pendingError ?? 'Geçerli bir çizim tamamlandığında ölçümler burada görünür.'}</p> : measurements.map((measurement) => <p key={measurement.key}>{MEASUREMENT_LABEL_TR[measurement.key]}: {formatMeasurement(measurement)} <span className="note">({HOW_FOUND_TR[measurement.method]})</span></p>)}
      </div>
      {sidewalk && <SidewalkPanel assessment={sidewalk} compact />}
      {sidewalk && <p className="note">Sokağın bölgesini Tercihler adımında değiştirebilirsiniz.</p>}
      {(saved ? savedWarnings : previewWarnings).length > 0 && <div role="status" className="measurement-warnings"><h3>Ölçüm uyarıları</h3><ul>{(saved ? savedWarnings : previewWarnings).map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Çizim kaydedildi. Devam etmek için İleri'ye basın.</p>}
      <button type="button" className="btn btn-primary save-geometry" onClick={() => void handleSave()} disabled={saving}>{saving ? 'Kaydediliyor…' : 'Çizimi kaydet'}</button>
    </section>
  );
}
