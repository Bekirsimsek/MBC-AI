import { useState } from 'react';
import type { Analysis, AreaType, PhotoAnalysis } from '@urban2053/shared';
import { getAnalysis, updateObservations, uploadPhoto } from './api';
import { resizeImageForUpload } from './lib/imageResize';

type Props = { analysis: Analysis; onAnalysisChange: (analysis: Analysis) => void };
const areaLabels: Record<AreaType, string> = { street: 'Sokak', avenue: 'Cadde', vacant_lot: 'Boş arazi', other: 'Diğer', unknown: 'Bilinmiyor' };

export function PhotoStep({ analysis, onAnalysisChange }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photo = analysis.photo;

  async function handleUpload() {
    if (!file) { setError('Önce bir fotoğraf seçin.'); return; }
    setLoading(true); setError(null);
    try {
      const resized = await resizeImageForUpload(file);
      await uploadPhoto(analysis.id, resized);
      // Re-read the record: the server also updates warnings and area type.
      onAnalysisChange(await getAnalysis(analysis.id));
    } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : 'Fotoğraf yüklenemedi.'); }
    finally { setLoading(false); }
  }

  async function updateAreaType(value: AreaType) {
    setError(null);
    try { onAnalysisChange(await updateObservations(analysis.id, { area_type: value })); }
    catch (updateError) { setError(updateError instanceof Error ? updateError.message : 'Alan tipi güncellenemedi.'); }
  }

  async function removeObstacle(description: string, removed: boolean) {
    if (!photo || photo.status !== 'ok') return;
    const current = photo.user_corrections.obstacles_removed;
    const next = removed ? [...new Set([...current, description])] : current.filter((item) => item !== description);
    try { onAnalysisChange(await updateObservations(analysis.id, { obstacles_removed: next })); }
    catch (updateError) { setError(updateError instanceof Error ? updateError.message : 'Engel düzeltmesi kaydedilemedi.'); }
  }

  return <section aria-labelledby="photo-heading" className="wizard-step">
    <h2 id="photo-heading">Sokağın fotoğrafı (isteğe bağlı)</h2>
    <p>Sokağın bir fotoğrafını yüklerseniz yapay zekâ kaldırımdaki ağaç, direk gibi engelleri ve zemini tanımaya çalışır. İnsan yüzü veya araç plakası görünmeyen bir fotoğraf seçin; fotoğraf saklanmaz. Bu adımı atlayabilirsiniz.</p>
    <label htmlFor="site-photo">Fotoğraf seçin</label>
    <input id="site-photo" type="file" accept="image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
    <button type="button" onClick={() => void handleUpload()} disabled={loading}>{loading ? 'Analiz ediliyor…' : 'Fotoğrafı analiz et'}</button>
    {error && <p role="alert">{error}</p>}
    {photo?.status === 'failed' && <p role="status">AI analizi tamamlanamadı: {photo.error.message_tr} Fotoğraf adımını atlayıp devam edebilirsiniz.</p>}
    {photo?.status === 'ok' && <PhotoResult photo={photo} onAreaTypeChange={updateAreaType} onObstacleChange={removeObstacle} />}
  </section>;
}

function PhotoResult({ photo, onAreaTypeChange, onObstacleChange }: { photo: Extract<PhotoAnalysis, { status: 'ok' }>; onAreaTypeChange: (value: AreaType) => void; onObstacleChange: (description: string, removed: boolean) => void }) {
  return <div className="photo-result">
    <h3>AI önizlemesi</h3>
    <label htmlFor="area-type">Alan tipi</label>
    <select id="area-type" value={photo.user_corrections.area_type ?? photo.area_type.value} onChange={(event) => onAreaTypeChange(event.target.value as AreaType)}>
      {Object.entries(areaLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    {photo.model === 'mock' ? <p><span className="badge">Deneme verisi</span> Gerçek görsel analizi yapılmadı; sonuç örnektir.</p> : <p>Model: {photo.model} · AI gözlemi, ölçüm değildir.</p>}
    <fieldset><legend>Engeller (yanlış tespit edileni işaretleyip çıkarın)</legend>
      {photo.obstacles.length === 0 ? <p>Engel bulunmadı.</p> : photo.obstacles.map((obstacle, index) => <label key={`${index}-${obstacle.description}`}>
        <input type="checkbox" checked={photo.user_corrections.obstacles_removed.includes(obstacle.description)} onChange={(event) => void onObstacleChange(obstacle.description, event.target.checked)} />
        Çıkar: {obstacle.description}
      </label>)}
    </fieldset>
  </div>;
}
