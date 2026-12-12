import { useMemo, useRef, useState } from 'react';
import { computeMeasurements, DESIGN_PARAM_DEFAULTS, type DesignParams, type ExcludedInterval, type FieldMeasurement, type GeometryMode, type Measurement } from '@urban2053/shared';
import { saveGeometry } from './api';
import { DrawingMap } from './map/DrawingMap';
import { geometryForMode, previewMeasurements, type DrawnGeometry, type ObstacleDraft } from './map/drawTools';

type DrawStepProps = {
  analysisId?: string | null;
  initialMode?: GeometryMode;
  onSaved?: (measurements: Measurement[], warnings: string[]) => void;
};

function measurementValue(measurements: readonly Measurement[], key: Measurement['key']): string {
  const measurement = measurements.find((item) => item.key === key);
  if (!measurement || measurement.value === null) return 'bilinmiyor';
  return `${measurement.value} ${measurement.unit}`;
}

export function DrawStep({ analysisId = null, initialMode = 'polygon', onSaved }: DrawStepProps) {
  const [mode, setMode] = useState<GeometryMode>(initialMode);
  const [layers, setLayers] = useState<DrawnGeometry[]>([]);
  const [obstacles, setObstacles] = useState<ObstacleDraft[]>([]);
  const [fieldMeasurements, setFieldMeasurements] = useState<FieldMeasurement[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const params = DESIGN_PARAM_DEFAULTS;
  const geometryResult = useMemo(
    () => geometryForMode(mode, layers, obstacles as ExcludedInterval[]),
    [mode, layers, obstacles],
  );
  const preview = useMemo(
    () => previewMeasurements(mode, geometryResult.geometry, params, fieldMeasurements),
    [mode, geometryResult.geometry, params, fieldMeasurements],
  );
  const measurements = preview?.ok ? preview.value.measurements : [];
  const pendingError = geometryResult.error;
  const hasInvalidObstacle = obstacles.some((item) => !(item.end_m > item.start_m) || !item.reason.trim());

  function changeMode(nextMode: GeometryMode) {
    setMode(nextMode);
    setLayers([]);
    setError(null);
    setSaved(false);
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
      onSaved?.(result.measurements, result.warnings);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Geometri kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="draw-heading" className="draw-step">
      <h2 id="draw-heading">Çizim</h2>
      <div className="mode-switch" role="group" aria-label="Geometri modu">
        <button type="button" aria-pressed={mode === 'corridor'} onClick={() => changeMode('corridor')}>Koridor</button>
        <button type="button" aria-pressed={mode === 'polygon'} onClick={() => changeMode('polygon')}>Çokgen</button>
      </div>
      <p>Çizimleri düzenlemek veya silmek için harita araçlarını kullanın.</p>
      <DrawingMap mode={mode} layers={layers} onLayersChange={setLayers} />

      {mode === 'corridor' && (
        <div className="field-measurements">
          <h3>Saha ölçüleri</h3>
          <label>En dar kaldırım genişliği (m)<input type="number" min="0" step="0.1" onChange={(event) => updateFieldMeasurement('sidewalk_width_min', event.target.value)} /></label>
          <label>En geniş kaldırım genişliği (m)<input type="number" min="0" step="0.1" onChange={(event) => updateFieldMeasurement('sidewalk_width_max', event.target.value)} /></label>
          <h3>Engel aralıkları</h3>
          {obstacles.map((obstacle, index) => (
            <div className="obstacle-row" key={index}>
              <label>Başlangıç (m)<input type="number" min="0" value={obstacle.start_m} onChange={(event) => setObstacles((items) => items.map((item, i) => i === index ? { ...item, start_m: Number(event.target.value) } : item))} /></label>
              <label>Bitiş (m)<input type="number" min="0" value={obstacle.end_m} onChange={(event) => setObstacles((items) => items.map((item, i) => i === index ? { ...item, end_m: Number(event.target.value) } : item))} /></label>
              <label>Neden<input value={obstacle.reason} onChange={(event) => setObstacles((items) => items.map((item, i) => i === index ? { ...item, reason: event.target.value } : item))} /></label>
              <button type="button" onClick={() => setObstacles((items) => items.filter((_, i) => i !== index))}>Sil</button>
            </div>
          ))}
          <button type="button" onClick={() => setObstacles((items) => [...items, { start_m: 0, end_m: 1, reason: '' }])}>Engel aralığı ekle</button>
        </div>
      )}

      <div className="measurement-preview" aria-live="polite">
        <h3>Anlık ölçüm önizlemesi</h3>
        {measurements.length === 0 ? <p>{pendingError ?? 'Geçerli bir çizim tamamlandığında ölçümler burada görünür.'}</p> : measurements.map((measurement) => <p key={measurement.key}>{measurement.key}: {measurementValue(measurements, measurement.key)} · {measurement.source}</p>)}
      </div>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Geometri kaydedildi.</p>}
      <button type="button" onClick={() => void handleSave()} disabled={saving}>{saving ? 'Kaydediliyor…' : 'Geometriyi kaydet'}</button>
    </section>
  );
}
