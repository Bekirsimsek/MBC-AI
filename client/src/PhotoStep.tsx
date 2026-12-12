import { useEffect, useState } from 'react';
import type { Analysis, AreaType, PhotoAnalysis } from '@urban2053/shared';
import { getAnalysis, getHealth, updateObservations, uploadPhoto } from './api';
import { resizeImageForUpload } from './lib/imageResize';
import { photoCommentary } from './lib/photoCommentary';

type Props = { analysis: Analysis; onAnalysisChange: (analysis: Analysis) => void };
const areaLabels: Record<AreaType, string> = { street: 'Sokak', avenue: 'Cadde', vacant_lot: 'Boş arazi', other: 'Diğer', unknown: 'Bilinmiyor' };

export function PhotoStep({ analysis, onAnalysisChange }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<'live' | 'mock' | 'off' | null>(null);
  const photo = analysis.photo;
  useEffect(() => { getHealth().then((h) => setAiMode(h.ai_mode ?? null)).catch(() => setAiMode(null)); }, []);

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
    <h2 id="photo-heading">{analysis.mode === 'polygon' ? 'Alanın fotoğrafı (isteğe bağlı)' : 'Sokağın fotoğrafı (isteğe bağlı)'}</h2>
    <p>{analysis.mode === 'polygon'
      ? 'Alanın bir fotoğrafını yüklerseniz yapay zekâ mevcut ağaçları, çıplak toprağı, beton veya asfalt zemini ve engelleri tanımaya çalışır; bunlar plana eklenir.'
      : 'Sokağın bir fotoğrafını yüklerseniz yapay zekâ kaldırımdaki ağaç, direk gibi engelleri ve zemini tanımaya çalışır.'} İnsan yüzü veya araç plakası görünmeyen bir fotoğraf seçin; fotoğraf saklanmaz. Bu adımı atlayabilirsiniz.</p>
    {aiMode === 'off' && <AiOffNotice />}
    {aiMode === 'mock' && <p className="prototype-note"><span className="badge">Deneme modu</span> Sunucu deneme modunda; fotoğraf gerçekten incelenmez, sonuç örnek veridir.</p>}
    <label htmlFor="site-photo">Fotoğraf seçin</label>
    <input id="site-photo" type="file" accept="image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
    <button type="button" onClick={() => void handleUpload()} disabled={loading || aiMode === 'off'}>{loading ? 'Analiz ediliyor…' : 'Fotoğrafı analiz et'}</button>
    {error && <p role="alert">{error}</p>}
    {photo?.status === 'failed' && (photo.error.code === 'AI_NOT_CONFIGURED' ? <AiOffNotice /> : <p role="status">Fotoğraf analiz edilemedi: {photo.error.message_tr} Bu adımı atlayıp devam edebilirsiniz; ölçüler haritadan hesaplanır.</p>)}
    {photo?.status === 'ok' && <PhotoResult photo={photo} onAreaTypeChange={updateAreaType} onObstacleChange={removeObstacle} />}
  </section>;
}

/** Photo analysis needs an AI key on the server; says what to set, and that the step can be skipped. */
export function AiOffNotice() {
  return <div className="ai-off" role="status">
    <h3>Fotoğraf analizi şu an kapalı</h3>
    <p>Bu bilgisayardaki sunucuda yapay zekâ anahtarı tanımlı değil. Fotoğraf adımını atlayabilirsiniz; ölçüler ve öneriler haritadaki çizimden hesaplanır.</p>
    <details><summary>Açmak için (bir kez yapılır)</summary><ol>
      <li><a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a> üzerinden ücretsiz bir Gemini API anahtarı alın.</li>
      <li><code>server/.env</code> dosyasına <code>AI_PROVIDER=gemini</code> ve <code>GEMINI_API_KEY=anahtarınız</code> satırlarını yazın.</li>
      <li>Sunucuyu kapatıp <code>npm run dev</code> ile yeniden başlatın.</li>
    </ol><p className="note">Anahtar yalnız bu dosyada durur, depoya gönderilmez. Ücretsiz katmanda gönderilen fotoğraflar Google tarafından kullanılabilir; yüz ve plaka içermeyen kendi fotoğraflarınızı seçin.</p></details>
  </div>;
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
    <PhotoComment photo={photo} />
  </div>;
}

export function PhotoComment({ photo }: { photo: Extract<PhotoAnalysis, { status: 'ok' }> }) {
  if (photo.model === 'mock') return <div className="photo-comment"><h4>Yapay zekânın yorumu</h4><p><span className="badge">Deneme verisi</span> Sunucu deneme modunda olduğu için fotoğraf yorumlanmadı. Gerçek yorum için sunucuda yapay zekâ anahtarı tanımlayın.</p></div>;
  const comment = photoCommentary(photo);
  return <div className="photo-comment" aria-labelledby="photo-comment-heading">
    <h4 id="photo-comment-heading">{comment.title}</h4>
    {comment.paragraphs.map((line) => <p key={line}>{line}</p>)}
    {comment.unknowns.length > 0 && <p className="note">Fotoğraftan anlaşılamayanlar: {comment.unknowns.join(' ')}</p>}
    <p className="note">Bu yorum yapay zekânın fotoğraftan gördükleridir; genişlik tahmini dışında ölçü içermez. Yanlış tespit edilen engeli yukarıdan çıkarabilirsiniz.</p>
  </div>;
}
