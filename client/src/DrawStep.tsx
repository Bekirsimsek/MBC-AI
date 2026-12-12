import { useEffect, useMemo, useState } from 'react';
import { DESIGN_PARAM_DEFAULTS, assessSidewalk, regulationParams, type FieldMeasurement, type LineString, type GeometryMode, type StreetUse, type Measurement, type SiteGeometry, type Polygon } from '@urban2053/shared';
import type { LatLngLiteral } from 'leaflet';
import { estimateStreetWidths, saveGeometry } from './api';
import { formatMeasurement, MEASUREMENT_LABEL_TR, HOW_FOUND_TR } from './measurementFormat';
import { DrawingMap } from './map/DrawingMap';
import { mapExtras, type WidthLookup } from './map/widthLookup';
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
  /** A parcel handed over from the land scan: drawn on the map until the user saves a drawing. */
  draftSite?: Polygon | null;
  /** Measurements saved on the server; field (tape) values among them are put back into the inputs. */
  savedMeasurements?: Measurement[];
  /** Street flow: the street's zoning use (guessed from the map or chosen), for the regulation panel. */
  streetUse?: StreetUse;
};

/** Empty input is NaN (unknown), never 0. */
const parseNumberInput = (value: string): number => (value.trim() === '' ? Number.NaN : Number(value));
const numberInputValue = (value: number): string | number => (Number.isFinite(value) ? value : '');
const fmt = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',');

export function DrawStep({ analysisId = null, initialMode = 'polygon', center = null, onSaved, onModeChange, lockedMode = false, savedGeometry = null, savedMeasurements = [], streetUse = 'residential', draftSite = null }: DrawStepProps) {
  const [mode, setMode] = useState<GeometryMode>(initialMode);
  const [layers, setLayers] = useState<DrawnGeometry[]>(() => layersFromGeometry(initialMode,
    savedGeometry ?? (draftSite && initialMode === 'polygon' ? { site: draftSite, sections: [], protected: [], excluded_intervals: [] } : null)));
  const [obstacles, setObstacles] = useState<ObstacleDraft[]>(() => obstaclesFromGeometry(savedGeometry));
  const [fieldMeasurements, setFieldMeasurements] = useState<FieldMeasurement[]>(() => fieldFromSaved(savedMeasurements));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedWarnings, setSavedWarnings] = useState<string[]>([]);
  const [advanced, setAdvanced] = useState(() => Boolean(savedGeometry?.sections.length || savedGeometry?.road_sections?.length));
  const [lookup, setLookup] = useState<WidthLookup>({ status: 'idle' });
  const hasFieldWidth = fieldMeasurements.some((item) => item.key === 'sidewalk_width_min');
  const drawn = useMemo(
    () => geometryForMode(mode, layers, validObstacles(obstacles), hasFieldWidth),
    [mode, layers, obstacles, hasFieldWidth],
  );
  // The street line, as a stable key: the map lookup runs once per line, not on every render.
  const siteKey = mode === 'corridor' && drawn.geometry?.site.type === 'LineString' ? JSON.stringify(drawn.geometry.site.coordinates) : '';
  useEffect(() => {
    if (!siteKey) { setLookup({ status: 'idle' }); return; }
    let live = true;
    setLookup({ status: 'loading' });
    const timer = setTimeout(() => {
      void estimateStreetWidths({ type: 'LineString', coordinates: JSON.parse(siteKey) as LineString['coordinates'] }).then((result) => {
        if (live) setLookup(result.ok ? { status: 'done', value: result.value } : { status: 'failed', message: result.message });
      });
    }, 600);
    return () => { live = false; clearTimeout(timer); };
  }, [siteKey]);
  const geometryResult = useMemo(
    () => (drawn.geometry && mode === 'corridor' ? { ...drawn, geometry: { ...drawn.geometry, ...mapExtras(lookup) } } : drawn),
    [drawn, mode, lookup],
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
      return [...rest, { key, value: numericValue, unit: 'm', note: 'Kullanıcının girdiği değer' } as FieldMeasurement];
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
        ? <ol className="howto"><li>"Alanın sınırını çiz" düğmesine basın, alanın köşelerine sırayla tıklayın ve ilk noktaya tıklayarak kapatın.</li><li>Ağaç, yapı gibi dokunulmayacak bir yer varsa onu da çizin.</li><li>Alan küçükse önce haritayı "+" ile yakınlaştırın; köşeler birbirine çok yakın olunca çizim kapanmaz.</li><li>"Çizimi kaydet" düğmesine basın.</li></ol>
        : <ol className="howto"><li>"Sokak boyunca çizgi çiz" ile sokağın başından sonuna bir çizgi çizin, son noktaya iki kez tıklayın.</li><li>Yolun ve kaldırımın genişliği haritadan kendiliğinden bulunur. Doğrusunu biliyorsanız aşağıya yazın.</li><li>"Çizimi kaydet" düğmesine basın.</li></ol>}
      {!savedGeometry && draftSite && <p role="note">Taramada seçtiğiniz parça haritaya çizildi. İsterseniz köşelerini düzeltin, sonra "Çizimi kaydet" düğmesine basın.</p>}
      {savedGeometry && <p role="note">Kaydedilmiş çizim haritada gösteriliyor. Değiştirirseniz yeniden kaydedin.</p>}
      <DrawingMap mode={mode} layers={layers} onLayersChange={setLayers} center={center} advanced={advanced} estimatedSection={lookup.status === 'done' ? lookup.value.road?.section ?? null : null} />

      {mode === 'corridor' && (
        <div className="field-measurements">
          <StreetWidthCard lookup={lookup} hasLine={Boolean(siteKey)} />
          <div className="typed-widths">
            <p>Doğrusunu biliyorsanız yazın; yazdığınız değer haritadan ve fotoğraftan gelen tahminin önüne geçer.</p>
            <label>Yol genişliği, binadan binaya (m)<input type="number" min="0" step="0.1" defaultValue={fieldMeasurements.find((f) => f.key === 'road_width')?.value ?? ''} onChange={(event) => updateFieldMeasurement('road_width', event.target.value)} /></label>
            <label>En dar kaldırım genişliği (m)<input type="number" min="0" step="0.1" defaultValue={fieldMeasurements.find((f) => f.key === 'sidewalk_width_min')?.value ?? ''} onChange={(event) => updateFieldMeasurement('sidewalk_width_min', event.target.value)} /></label>
          </div>
          <details className="field-details" open={advanced} onToggle={(event) => setAdvanced(event.currentTarget.open)}>
            <summary>Gelişmiş: yolu ve kaldırımı haritada elle ölçün</summary>
            <p>Harita araç çubuğuna "Yolu enine çiz" ve "Kaldırımı enine çiz" düğmeleri eklendi. Elle çizdiğiniz çizgi haritadan bulunan tahminin önüne geçer.</p>
            <label>En geniş kaldırım genişliği (m)<input type="number" min="0" step="0.1" defaultValue={fieldMeasurements.find((f) => f.key === 'sidewalk_width_max')?.value ?? ''} onChange={(event) => updateFieldMeasurement('sidewalk_width_max', event.target.value)} /></label>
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
      {sidewalk && <p className="note">Kaldırımın yönetmeliğe uygun olup olmadığı, sokağın bölgesine göre Tercihler adımında gösterilir.</p>}
      {(saved ? savedWarnings : previewWarnings).length > 0 && <div role="status" className="measurement-warnings"><h3>Ölçüm uyarıları</h3><ul>{(saved ? savedWarnings : previewWarnings).map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Çizim kaydedildi. Devam etmek için İleri'ye basın.</p>}
      <button type="button" className="btn btn-primary save-geometry" onClick={() => void handleSave()} disabled={saving}>{saving ? 'Kaydediliyor…' : 'Çizimi kaydet'}</button>
    </section>
  );
}

/** What the map says about the street's widths, each with where it came from. */
function StreetWidthCard({ lookup, hasLine }: { lookup: WidthLookup; hasLine: boolean }) {
  return <div className="street-widths" aria-live="polite">
    <h3>Yol ve kaldırım genişliği</h3>
    {!hasLine && <p>Sokak çizgisini çizdiğinizde yolun ve kaldırımın genişliği haritadan bulunur.</p>}
    {hasLine && lookup.status === 'loading' && <p role="status">Genişlik haritadan bulunuyor…</p>}
    {hasLine && lookup.status === 'failed' && <p role="status">{lookup.message}</p>}
    {lookup.status === 'done' && <dl className="width-facts">
      <div><dt>Yol (binadan binaya)</dt><dd>{lookup.value.road ? `${fmt(lookup.value.road.width_m)} m` : 'Bulunamadı'}</dd>
        <small>{lookup.value.road
          ? <><span className="badge">Haritadan tahmin edildi</span> OpenStreetMap bina izlerine göre {lookup.value.road.samples_used} noktada ölçüldü ({fmt(lookup.value.road.min_m)}–{fmt(lookup.value.road.max_m)} m). Bina önünde bahçe varsa gerçek yol daha dardır.</>
          : 'Haritada sokağın iki yanında bina bulunamadı. Biliyorsanız aşağıya yazın.'}</small></div>
      <div><dt>Kaldırım</dt><dd>{lookup.value.street.sidewalk_m ? `${fmt(lookup.value.street.sidewalk_m)} m` : lookup.value.street.has_sidewalk === 'no' ? 'Haritaya göre kaldırım yok' : 'Haritada yok'}</dd>
        <small>{lookup.value.street.sidewalk_m
          ? <><span className="badge">Haritadan tahmin edildi</span> {lookup.value.street.sidewalk_source?.replace(/^Haritadan tahmin edildi: /, '')}.</>
          : 'Fotoğraf yüklerseniz yapay zekâ fotoğraftan tahmin eder; biliyorsanız aşağıya yazın.'}</small></div>
      {lookup.value.street.carriageway_m !== null && <div><dt>Taşıt yolu</dt><dd>{fmt(lookup.value.street.carriageway_m)} m</dd><small>OpenStreetMap genişlik etiketi</small></div>}
    </dl>}
  </div>;
}
