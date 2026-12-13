import type { NdviSummary, SoilSummary } from '@urban2053/shared';
import { NDVI_CLASS_URL, SOIL_PH_URL, SOIL_TEXTURE_URL } from '@urban2053/shared';

const dec = (v: number | null, digits = 2) => (v === null ? '—' : v.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const pct = (v: number | null) => (v === null ? '—' : `%${v.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}`);

/** Measured vegetation and modelled topsoil, labelled with their sources; numbers come from the services, never from AI. */
export function EarthFacts({ ndvi: ndviIn, soil: soilIn, scope }: { ndvi: NdviSummary | null | undefined; soil: SoilSummary | null | undefined; scope: 'lot' | 'region' }) {
  // A card without a value adds nothing: show only the measurements that came back.
  const ndvi = ndviIn?.status === 'ok' ? ndviIn : null;
  const soil = soilIn?.status === 'ok' ? soilIn : null;
  if (!ndvi && !soil) return null;
  const where = scope === 'lot' ? 'alanın' : 'bölgenin';
  return <div className="earth-facts" aria-label="Ölçülmüş bitki örtüsü ve toprak verisi">
    {ndvi && <div className="earth-fact">
      <h4>Ölçülmüş bitki örtüsü (NDVI) <span className="badge">Uydu ölçümü</span></h4>
      {ndvi.status === 'ok' ? <>
        <p><strong>{ndvi.class_tr}</strong> — {where} NDVI ortancası {dec(ndvi.median)} (ortalama {dec(ndvi.mean)}; çoğu piksel {dec(ndvi.p2)} ile {dec(ndvi.p98)} arasında).</p>
        <small>{ndvi.note_tr} Sahne: {ndvi.scene_date ?? 'tarih bilinmiyor'}{ndvi.cloud_pct !== null ? `, bulut %${dec(ndvi.cloud_pct, 1)}` : ''}. {ndvi.source_tr}. <a href={NDVI_CLASS_URL} target="_blank" rel="noreferrer">Sınıf sınırları (USGS)</a></small>
      </> : <p className="note">{ndvi.note_tr}</p>}
    </div>}
    {soil && <div className="earth-fact">
      <h4>Toprak ({soil.depth_label}) <span className="badge">Model tahmini, 250 m</span></h4>
      {soil.status === 'ok' ? <>
        <p><strong>{soil.texture_tr}</strong> — kil {pct(soil.clay_pct)}, kum {pct(soil.sand_pct)}, silt {pct(soil.silt_pct)}{soil.ph !== null && <>; pH {dec(soil.ph, 1)} ({soil.ph_class_tr?.toLocaleLowerCase('tr')})</>}{soil.organic_carbon_g_per_kg !== null && <>; organik karbon {dec(soil.organic_carbon_g_per_kg, 1)} g/kg</>}.</p>
        <small>{soil.note_tr} {soil.source_tr}. <a href={soil.source_url} target="_blank" rel="noreferrer">SoilGrids</a> · <a href={SOIL_TEXTURE_URL} target="_blank" rel="noreferrer">USDA doku üçgeni</a> · <a href={SOIL_PH_URL} target="_blank" rel="noreferrer">pH sınıfları</a></small>
      </> : <p className="note">{soil.note_tr}</p>}
    </div>}
  </div>;
}
