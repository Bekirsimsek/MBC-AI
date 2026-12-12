import { useState } from 'react';
import type { DesignParams, GeometryMode, Goal, LandUse, TreeKind } from '@urban2053/shared';

type Props = {
  mode?: GeometryMode;
  goal: Goal;
  params: DesignParams;
  onGoalChange: (goal: Goal) => void;
  onParamsChange: (params: DesignParams) => void;
  onValidityChange?: (valid: boolean) => void;
};
type WidthKey = 'pedestrian_clear_m' | 'buffer_m';

/** Turkish message for an invalid width, or null. Empty is never read as 0. */
export function widthError(key: WidthKey, raw: string): string | null {
  const value = raw.trim() === '' ? Number.NaN : Number(raw.replace(',', '.'));
  if (!Number.isFinite(value)) return 'Bir değer girin.';
  if (key === 'pedestrian_clear_m' && value <= 0) return 'Yaya geçiş genişliği 0\'dan büyük olmalı.';
  if (key === 'buffer_m' && value < 0) return 'Tampon negatif olamaz.';
  return null;
}

const LAND_USE_OPTIONS: { value: LandUse; title: string; text: string }[] = [
  { value: 'trees', title: 'Ağaç', text: 'Alanı ağaçlandırarak gölge ve yeşil alan oluşturun.' },
  { value: 'agriculture', title: 'Tarım', text: 'Alanı bostan veya sebze bahçesi olarak kullanın.' },
];
const TREE_KIND_OPTIONS: { value: TreeKind; title: string; text: string }[] = [
  { value: 'fruit', title: 'Meyveli ağaç', text: 'Meyve veren ağaçlar (ör. dut, elma, ceviz).' },
  { value: 'non_fruit', title: 'Meyvesiz ağaç', text: 'Gölge ve süs ağaçları (ör. ıhlamur, akçaağaç).' },
];

function ChoiceCards<T extends string>({ name, legend, options, value, onChange }: { name: string; legend: string; options: { value: T; title: string; text: string }[]; value: T | null; onChange: (value: T) => void }) {
  return <fieldset className="choice-group"><legend>{legend}</legend><div className="choice-grid">{options.map((option) => <label key={option.value} className={`choice-card${value === option.value ? ' selected' : ''}`}>
    <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
    <span className="choice-title">{option.title}</span><span className="choice-text">{option.text}</span>
  </label>)}</div></fieldset>;
}

/** Lot (polygon) preferences: only the land use, and for trees the tree kind. */
export function LandUseStep({ params, onParamsChange }: Pick<Props, 'params' | 'onParamsChange'>) {
  return <section aria-labelledby="preferences-heading" className="wizard-step">
    <h2 id="preferences-heading">Alanı nasıl kullanmak istersiniz?</h2>
    <ChoiceCards name="land-use" legend="Kullanım" options={LAND_USE_OPTIONS} value={params.land_use} onChange={(land_use) => onParamsChange({ ...params, land_use, tree_kind: land_use === 'trees' ? params.tree_kind : null })} />
    {params.land_use === 'trees' && <ChoiceCards name="tree-kind" legend="Ne tür ağaç?" options={TREE_KIND_OPTIONS} value={params.tree_kind} onChange={(tree_kind) => onParamsChange({ ...params, tree_kind })} />}
  </section>;
}

export function PreferencesStep(props: Props) {
  if (props.mode === 'polygon') return <LandUseStep params={props.params} onParamsChange={props.onParamsChange} />;
  return <CorridorPreferences {...props} />;
}

function CorridorPreferences({ goal, params, onGoalChange, onParamsChange, onValidityChange }: Props) {
  const [drafts, setDrafts] = useState<Record<WidthKey, string>>({
    pedestrian_clear_m: String(params.pedestrian_clear_m),
    buffer_m: String(params.buffer_m),
  });
  const errors = { pedestrian_clear_m: widthError('pedestrian_clear_m', drafts.pedestrian_clear_m), buffer_m: widthError('buffer_m', drafts.buffer_m) };
  const set = <K extends keyof DesignParams>(key: K, value: DesignParams[K]) => onParamsChange({ ...params, [key]: value });
  const setWidth = (key: WidthKey, raw: string) => {
    const next = { ...drafts, [key]: raw };
    setDrafts(next);
    const error = widthError(key, raw);
    if (!error) set(key, Number(raw.replace(',', '.')));
    onValidityChange?.(!widthError('pedestrian_clear_m', next.pedestrian_clear_m) && !widthError('buffer_m', next.buffer_m));
  };
  return <section aria-labelledby="preferences-heading" className="wizard-step">
    <h2 id="preferences-heading">Tercihler</h2>
    <p className="prototype-note">Bu değerler prototip parametresidir, mevzuat değildir.</p>
    <label htmlFor="goal">Tasarım hedefi</label>
    <select id="goal" value={goal} onChange={(event) => onGoalChange(event.target.value as Goal)}><option value="balanced">Dengeli</option><option value="ecological">Ekolojik</option><option value="social">Sosyal</option></select>
    <label>Yaya geçiş genişliği (m)<input type="number" min="0.1" step="0.1" value={drafts.pedestrian_clear_m} aria-invalid={Boolean(errors.pedestrian_clear_m)} onChange={(event) => setWidth('pedestrian_clear_m', event.target.value)} /></label>
    {errors.pedestrian_clear_m && <p role="alert">{errors.pedestrian_clear_m}</p>}
    <label>Tampon (m)<input type="number" min="0" step="0.1" value={drafts.buffer_m} aria-invalid={Boolean(errors.buffer_m)} onChange={(event) => setWidth('buffer_m', event.target.value)} /></label>
    {errors.buffer_m && <p role="alert">{errors.buffer_m}</p>}
    <label htmlFor="irrigation">Sulama</label><select id="irrigation" value={params.irrigation} onChange={(event) => set('irrigation', event.target.value as DesignParams['irrigation'])}><option value="unknown">Bilinmiyor</option><option value="yes">Var</option><option value="no">Yok</option></select>
    <label htmlFor="light">Işık</label><select id="light" value={params.light} onChange={(event) => set('light', event.target.value as DesignParams['light'])}><option value="unknown">Bilinmiyor</option><option value="sun">Güneş</option><option value="part">Yarı gölge</option><option value="shade">Gölge</option></select>
    <label><input type="checkbox" checked={params.allow_vehicle_conversion} disabled aria-describedby="vehicle-note" onChange={(event) => set('allow_vehicle_conversion', event.target.checked)} /> Araç alanının dönüşümüne izin ver</label>
    <p id="vehicle-note" className="prototype-note">Katalogda araç alanı dönüşümü gerektiren bir müdahale henüz yok; bu seçenek şu an sonucu değiştirmez.</p>
  </section>;
}
