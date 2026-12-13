import type { NdviSummary, SoilSummary } from '@urban2053/shared';
import { NDVI_MEANING_TR, monthYearTr, soilMeaningTr } from '@urban2053/shared';

/** Measured vegetation and modelled soil as plain conclusions for the user; cards without data are not shown. */
export function EarthFacts({ ndvi: ndviIn, soil: soilIn }: { ndvi: NdviSummary | null | undefined; soil: SoilSummary | null | undefined; scope?: 'lot' | 'region' }) {
  const ndvi = ndviIn?.status === 'ok' && ndviIn.class ? ndviIn : null;
  const soil = soilIn?.status === 'ok' ? soilIn : null;
  const soilText = soil ? soilMeaningTr(soil) : null;
  if (!ndvi && !soilText) return null;
  const when = monthYearTr(ndvi?.scene_date ?? null);
  return <div className="earth-facts" aria-label="Bitki örtüsü ve toprak">
    {ndvi && <div className="earth-fact">
      <h4>Bitki örtüsü</h4>
      <p>{NDVI_MEANING_TR[ndvi.class!]}</p>
      <small>Uydu ölçümü{when ? `, ${when}` : ''}. Mevsime göre değişebilir.</small>
    </div>}
    {soilText && <div className="earth-fact">
      <h4>Toprak</h4>
      <p>{soilText}</p>
      <small>Bölgesel tahmin; dikimden önce sahada kontrol edin.</small>
    </div>}
  </div>;
}
