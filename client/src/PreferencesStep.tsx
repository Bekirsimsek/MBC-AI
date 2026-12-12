import { useState } from 'react';
import { assessSidewalk, regulationParams, STREET_USE_TR, type DesignParams, type Farming, type GeometryMode, type Goal, type LandOption, type LandUse, type Measurement, type StreetUse, type Suitability, type TreeKind } from '@urban2053/shared';
import { SidewalkPanel } from './SidewalkPanel';

type Props = {
  mode?: GeometryMode;
  goal: Goal;
  params: DesignParams;
  onGoalChange: (goal: Goal) => void;
  onParamsChange: (params: DesignParams) => void;
  onValidityChange?: (valid: boolean) => void;
  /** Lot flow only: whether the drawn site can be greened; options are asked only when it can. */
  suitability?: Suitability;
  /** Street flow only: saved measurements, for the regulation check of the sidewalk. */
  measurements?: Measurement[];
  /** Street flow: whether the zoning use was guessed from the map, chosen by the user, or is still unknown. */
  streetUseSource?: 'guess' | 'user' | null;
  streetUseEvidence?: string | null;
  onStreetUseChange?: (use: StreetUse) => void;
};
type WidthKey = 'pedestrian_clear_m' | 'buffer_m';

/** Turkish message for an invalid width, or null. Empty is never read as 0. */
export function widthError(key: WidthKey, raw: string): string | null {
  const value = raw.trim() === '' ? Number.NaN : Number(raw.replace(',', '.'));
  if (!Number.isFinite(value)) return 'Bir değer girin.';
  if (key === 'pedestrian_clear_m' && value <= 0) return 'Yaya geçiş genişliği 0\'dan büyük olmalı.';
  if (key === 'buffer_m' && value < 0) return 'Bina önü payı negatif olamaz.';
  return null;
}

const GOAL_OPTIONS: { value: Goal; title: string; text: string }[] = [
  { value: 'balanced', title: 'Dengeli', text: 'Yeşil alan ve yaya rahatlığı birlikte.' },
  { value: 'ecological', title: 'Daha çok yeşil', text: 'Olabildiğince ağaç ve bitki.' },
  { value: 'social', title: 'Daha çok yaya ve oturma', text: 'Geniş yürüme alanı, oturma yerleri.' },
];
const LAND_USE_OPTIONS: { value: LandUse; title: string; text: string }[] = [
  { value: 'trees', title: 'Ağaç', text: 'Alanı ağaçlandırarak gölge ve yeşil alan oluşturun.' },
  { value: 'agriculture', title: 'Tarım', text: 'Alanı bostan veya sebze bahçesi olarak kullanın (ör. domates, fasulye, marul).' },
];
const FARMING_OPTIONS: { value: Farming; title: string; text: string }[] = [
  { value: 'greenhouse', title: 'Sera', text: 'Örtülü alanda, mevsimden daha az etkilenen üretim (ör. domates, salatalık, biber, marul).' },
  { value: 'open_field', title: 'Açık tarım', text: 'Açık havada bostan; ekim zamanı mevsime göre seçilir (ör. domates, fasulye, marul).' },
];
const TREE_KIND_OPTIONS: { value: TreeKind; title: string; text: string }[] = [
  { value: 'fruit', title: 'Meyveli ağaç', text: 'Meyve veren ağaçlar (ör. ceviz, kiraz).' },
  { value: 'non_fruit', title: 'Meyvesiz ağaç', text: 'Gölge ve süs ağaçları (ör. ıhlamur, akçaağaç).' },
];

function ChoiceCards<T extends string>({ name, legend, options, value, onChange, blocked = {} }: { name: string; legend: string; options: { value: T; title: string; text: string }[]; value: T | null; onChange: (value: T) => void; blocked?: Partial<Record<T, string>> }) {
  return <fieldset className="choice-group"><legend>{legend}</legend><div className="choice-grid">{options.map((option) => {
    const reason = blocked[option.value];
    return <label key={option.value} className={`choice-card${value === option.value ? ' selected' : ''}${reason ? ' disabled' : ''}`}>
      <input type="radio" name={name} value={option.value} checked={value === option.value} disabled={Boolean(reason)} onChange={() => onChange(option.value)} />
      <span className="choice-title">{option.title}</span><span className="choice-text">{reason ? `Uygun değil: ${reason}` : option.text}</span>
    </label>;
  })}</div></fieldset>;
}

const PENDING_SUITABILITY: Suitability = { suitable: null, reasons: ['Alan bilgisi yükleniyor…'], blocked: {} };

/** Plain verdict on the drawn site, shown above (or instead of) the options. */
export function SuitabilityPanel({ suitability }: { suitability: Suitability }) {
  if (suitability.suitable === null) return <div className="suitability pending" role="status"><p>{suitability.reasons[0]}</p></div>;
  if (!suitability.suitable) return <div className="suitability bad" role="alert">
    <h3>Bu alan yeşillendirmeye uygun değil</h3>
    <ul>{suitability.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
    <p>Geri dönüp alanı daha geniş çizebilir, dokunulmayacak yerleri azaltabilir ya da başka bir yer seçebilirsiniz.</p>
  </div>;
  return <div className="suitability ok" role="status">
    <h3>Bu alan yeşillendirmeye uygun görünüyor</h3>
    <ul>{suitability.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
    <p className="note">Toprak, mülkiyet ve yer altı hatları yine de yerinde kontrol edilmeli.</p>
  </div>;
}

/** Lot (polygon) preferences: only the land use, and for trees the tree kind. */
export function LandUseStep({ params, onParamsChange, suitability = PENDING_SUITABILITY }: Pick<Props, 'params' | 'onParamsChange' | 'suitability'>) {
  const b = suitability.blocked;
  const treeBlocked: Partial<Record<TreeKind, string>> = { ...(b.trees_fruit ? { fruit: b.trees_fruit } : {}), ...(b.trees_non_fruit ? { non_fruit: b.trees_non_fruit } : {}) };
  const farmBlocked: Partial<Record<Farming, string>> = { ...(b.agriculture_greenhouse ? { greenhouse: b.agriculture_greenhouse } : {}), ...(b.agriculture_open_field ? { open_field: b.agriculture_open_field } : {}) };
  const all = (keys: LandOption[]) => keys.every((k) => b[k]);
  const landBlocked: Partial<Record<LandUse, string>> = {
    ...(all(['trees_fruit', 'trees_non_fruit']) ? { trees: 'Bu yerin iklimine katalogdaki ağaçların hiçbiri uymuyor.' } : {}),
    ...(all(['agriculture_greenhouse', 'agriculture_open_field']) ? { agriculture: 'Bu yerin iklimine katalogdaki ürünlerin hiçbiri uymuyor.' } : {}),
  };
  return <section aria-labelledby="preferences-heading" className="wizard-step">
    <h2 id="preferences-heading">{suitability.suitable === false ? 'Alanın durumu' : 'Alanı nasıl yeşillendirmek istersiniz?'}</h2>
    <SuitabilityPanel suitability={suitability} />
    {suitability.suitable === true && <>
      <ChoiceCards name="land-use" legend="Kullanım" options={LAND_USE_OPTIONS} value={params.land_use} blocked={landBlocked} onChange={(land_use) => onParamsChange({ ...params, land_use, tree_kind: land_use === 'trees' ? params.tree_kind : null, farming: land_use === 'agriculture' ? params.farming : null })} />
      {params.land_use === 'trees' && <ChoiceCards name="tree-kind" legend="Ne tür ağaç?" options={TREE_KIND_OPTIONS} value={params.tree_kind} blocked={treeBlocked} onChange={(tree_kind) => onParamsChange({ ...params, tree_kind })} />}
      {params.land_use === 'agriculture' && <ChoiceCards name="farming" legend="Nasıl bir tarım?" options={FARMING_OPTIONS} value={params.farming} blocked={farmBlocked} onChange={(farming) => onParamsChange({ ...params, farming })} />}
    </>}
  </section>;
}

export function PreferencesStep(props: Props) {
  if (props.mode === 'polygon') return <LandUseStep params={props.params} onParamsChange={props.onParamsChange} suitability={props.suitability} />;
  return <CorridorPreferences {...props} />;
}

const STREET_USE_OPTIONS: { value: StreetUse; title: string; text: string }[] = [
  { value: 'residential', title: STREET_USE_TR.residential, text: 'Evlerin olduğu sokak.' },
  { value: 'mixed_commercial', title: STREET_USE_TR.mixed_commercial, text: 'Dükkân, kafe, otel olan cadde.' },
  { value: 'central_business', title: STREET_USE_TR.central_business, text: 'Kalabalık çarşı ve iş merkezi.' },
  { value: 'public_services', title: STREET_USE_TR.public_services, text: 'Okul, hastane, belediye önü.' },
  { value: 'industrial', title: STREET_USE_TR.industrial, text: 'Sanayi sitesi, depo bölgesi.' },
];

function CorridorPreferences({ goal, params, onGoalChange, onParamsChange, onValidityChange, measurements = [], streetUseSource = 'user', streetUseEvidence = null, onStreetUseChange }: Props) {
  const road = measurements.find((m) => m.key === 'road_width')?.value ?? null;
  const assessment = assessSidewalk(measurements, params);
  const known = streetUseSource !== null;
  const chooseUse = (street_use: StreetUse) => {
    const regulation = regulationParams(street_use, road);
    setDrafts({ pedestrian_clear_m: String(regulation.pedestrian_clear_m), buffer_m: String(regulation.buffer_m) });
    onValidityChange?.(true);
    if (onStreetUseChange) onStreetUseChange(street_use);
    else onParamsChange({ ...params, street_use, ...regulation });
  };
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
    <h2 id="preferences-heading">Sokak için tercihleriniz</h2>
    {streetUseSource === 'guess' && <p className="guess-note" role="status"><span className="badge">Konumdan tahmin edildi</span> {streetUseEvidence} Bu yüzden "{STREET_USE_TR[params.street_use]}" seçildi; yanlışsa aşağıdan değiştirin.</p>}
    {streetUseSource === null && <p className="guess-note ask" role="status">Haritadaki konumdan sokağın türü anlaşılamadı. Kaldırımın olması gereken genişliği söyleyebilmemiz için lütfen seçin.</p>}
    <ChoiceCards name="street-use" legend="Sokak hangi bölgede?" options={STREET_USE_OPTIONS} value={known ? params.street_use : null} onChange={chooseUse} />
    {known && <SidewalkPanel assessment={assessment} compact />}
    {!known ? null : assessment.planting === 'none'
      ? <p className="prototype-note">Bu kaldırıma bitki önerilmeyecek; sonuçta yönetmeliğe göre neyin eksik olduğu ve kaldırım için yapılabilecekler gösterilecek.</p>
      : assessment.planting === null
        ? <p className="prototype-note">Bugünkü kaldırım ölçülmedi; sonuçta bu sokakta olması gereken kaldırım ve ona göre peyzaj önerisi gösterilecek.</p>
        : <ChoiceCards name="goal" legend="Önceliğiniz ne?" options={GOAL_OPTIONS} value={goal} onChange={onGoalChange} />}
    <details className="field-details"><summary>Yönetmelik genişliklerini değiştir (uzmanlar için)</summary>
    <p className="prototype-note">Değerler seçtiğiniz bölgeye göre yönetmelikten gelir. Değiştirirseniz sonuç yönetmeliğe göre değil sizin değerlerinize göre hesaplanır.</p>
    <label>Engelsiz yürüme alanı (m)<input type="number" min="0.1" step="0.1" value={drafts.pedestrian_clear_m} aria-invalid={Boolean(errors.pedestrian_clear_m)} onChange={(event) => setWidth('pedestrian_clear_m', event.target.value)} /></label>
    {errors.pedestrian_clear_m && <p role="alert">{errors.pedestrian_clear_m}</p>}
    <label>Bina önü payı (m)<input type="number" min="0" step="0.1" value={drafts.buffer_m} aria-invalid={Boolean(errors.buffer_m)} onChange={(event) => setWidth('buffer_m', event.target.value)} /></label>
    {errors.buffer_m && <p role="alert">{errors.buffer_m}</p>}
    </details>
    {known && assessment.planting !== 'none' && <>
    <label htmlFor="irrigation">Yakında su (sulama) imkânı var mı?</label><select id="irrigation" value={params.irrigation} onChange={(event) => set('irrigation', event.target.value as DesignParams['irrigation'])}><option value="unknown">Bilinmiyor</option><option value="yes">Var</option><option value="no">Yok</option></select>
    <label htmlFor="light">Sokak ne kadar güneş alıyor?</label><select id="light" value={params.light} onChange={(event) => set('light', event.target.value as DesignParams['light'])}><option value="unknown">Bilinmiyor</option><option value="sun">Gün boyu güneş</option><option value="part">Yarım gün güneş</option><option value="shade">Çoğunlukla gölge</option></select>
    </>}
  </section>;
}
