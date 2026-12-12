import type { Measurement } from '@urban2053/shared';
import { displayValue } from './format';
export function CrossSection({ measurements }: { measurements: Measurement[] }) {
  const width = measurements.find((item) => item.key === 'candidate_strip_width')?.value ?? 0;
  const sidewalk = measurements.find((item) => item.key === 'sidewalk_width_min')?.value ?? 0;
  const buffer = 0.2;
  const total = Math.max(sidewalk + buffer + width, 1);
  return <section aria-labelledby="section-heading" className="result-card"><h3 id="section-heading">Koridor kesiti</h3><p>Şematik ölçektir; yerleşim projesi değildir.</p><div className="cross-section" role="img" aria-label="Bina, yaya, tampon, aday şerit ve yol kesiti"><span style={{ flex: 1 }}>Bina</span><span style={{ flex: Math.max(sidewalk, 0.1) / total }}>Yaya<br />{displayValue(sidewalk, 'm')}</span><span style={{ flex: buffer / total }}>Tampon</span><span style={{ flex: Math.max(width, 0.1) / total }}>Aday şerit<br />{displayValue(width, 'm')}</span><span style={{ flex: 1 }}>Yol</span></div><p>Önce: mevcut kaldırım ve yol. Sonra: yaya geçişi, tampon ve aday yeşil şerit.</p></section>;
}
