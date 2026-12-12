import type { DesignParams, Goal } from '@urban2053/shared';
type Props = { goal: Goal; params: DesignParams; onGoalChange: (goal: Goal) => void; onParamsChange: (params: DesignParams) => void };

export function PreferencesStep({ goal, params, onGoalChange, onParamsChange }: Props) {
  const set = <K extends keyof DesignParams>(key: K, value: DesignParams[K]) => onParamsChange({ ...params, [key]: value });
  return <section aria-labelledby="preferences-heading" className="wizard-step">
    <h2 id="preferences-heading">Tercihler</h2>
    <p className="prototype-note">Bu değerler prototip parametresidir, mevzuat değildir.</p>
    <label htmlFor="goal">Tasarım hedefi</label>
    <select id="goal" value={goal} onChange={(event) => onGoalChange(event.target.value as Goal)}><option value="balanced">Dengeli</option><option value="ecological">Ekolojik</option><option value="social">Sosyal</option></select>
    <label>Yaya geçiş genişliği (m)<input type="number" min="0.1" step="0.1" value={params.pedestrian_clear_m} onChange={(event) => set('pedestrian_clear_m', Number(event.target.value))} /></label>
    <label>Tampon (m)<input type="number" min="0" step="0.1" value={params.buffer_m} onChange={(event) => set('buffer_m', Number(event.target.value))} /></label>
    <label htmlFor="irrigation">Sulama</label><select id="irrigation" value={params.irrigation} onChange={(event) => set('irrigation', event.target.value as DesignParams['irrigation'])}><option value="unknown">Bilinmiyor</option><option value="yes">Var</option><option value="no">Yok</option></select>
    <label htmlFor="light">Işık</label><select id="light" value={params.light} onChange={(event) => set('light', event.target.value as DesignParams['light'])}><option value="unknown">Bilinmiyor</option><option value="sun">Güneş</option><option value="part">Yarı gölge</option><option value="shade">Gölge</option></select>
    <label><input type="checkbox" checked={params.allow_vehicle_conversion} onChange={(event) => set('allow_vehicle_conversion', event.target.checked)} /> Araç alanının dönüşümüne izin ver</label>
  </section>;
}
