import type { Analysis } from '@urban2053/shared';

export function SourcesPanel({ analysis }: { analysis: Analysis }) {
  const photo = analysis.photo;
  const unknowns = photo?.status === 'ok' ? photo.unknowns : [];
  const photoSource = photo === null ? 'Fotoğraf yüklenmedi.' : photo.model === 'mock' ? 'Deneme verisi; gerçek fotoğraf incelemesi yapılmadı.' : 'Yapay zekâ ile incelendi; bunlar gözlemdir, ölçü değildir.';
  return <section aria-labelledby="sources-heading" className="result-card">
    <h3 id="sources-heading">Kaynaklar ve saha notları</h3>
    <ul>
      <li>Ölçüler: haritada çizdiğiniz şekilden hesaplandı.</li>
      <li>İklim: {analysis.climate ? 'Open-Meteo Historical Weather API (ERA5), CC BY 4.0; yaklaşık 25 km ızgara.' : 'İklim verisi alınamadı; iklim kaynağı kullanılmadı.'}</li>
      {analysis.mode === 'corridor' && <li>Fotoğraf: {photoSource}</li>}
      <li>Bitki bilgileri: kaynaklı bitki listemiz (her değerin kaynağı kayıtlıdır).</li>
      <li>Harita altlığı: © OpenStreetMap contributors.</li>
    </ul>
    <h4>Bilinmeyenler</h4>
    {unknowns.length > 0 ? <ul>{unknowns.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Fotoğraftan bildirilen bilinmeyen yok.</p>}
    <h4>Uyarılar</h4>
    {analysis.warnings.length > 0 ? <ul>{analysis.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul> : <p>Uyarı yok.</p>}
    <h4>Sahada doğrulanacaklar</h4>
    <p>Mülkiyet, yer altı altyapısı, erişilebilirlik ve drenaj yerinde doğrulanmalıdır.</p>
  </section>;
}
