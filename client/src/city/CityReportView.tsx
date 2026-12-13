import { CITY_CHALLENGE_TR, CITY_PHASE_TR, CITY_SOURCES, type CityIndicator, type CityIndicatorKey, type CityPlan, type CityProfile } from '@urban2053/shared';
import { useEffect, useState } from 'react';
import { getCities, getCityPlan, getCityProfile, type CityListItem } from '../api';
import './cityReport.css';

export const CITY_TITLE_TR = 'Şehir karnesi 2053';

const LEVEL_TR = { good: 'DSÖ kılavuzunun altında', fair: 'Kılavuzun üstünde, ara hedefin altında', poor: 'DSÖ ara hedefinin de üstünde' } as const;
const PLAN_SOURCE_TR: Record<CityPlan['source'], string> = {
  ai: 'Yapay zekâ yazdı; eylemler kapalı listeden seçildi ve kurallarla denetlendi.',
  mock: 'Deneme modu: bu metin yapay zekâ tarafından yazılmadı.',
  rules: 'Sabit kurallarla hazırlandı.',
};
const TOOL_TR = { street: 'Sokak tasarımı aracıyla planlanabilir', lot: 'Arsa ağaçlandırma aracıyla planlanabilir', scan: 'Arazi taraması aracıyla yer bulunabilir' } as const;

const GROUPS: { title: string; keys: CityIndicatorKey[] }[] = [
  { title: 'Hava kalitesi', keys: ['pm2_5', 'pm10', 'no2'] },
  { title: 'Gözlenen iklim', keys: ['temp_recent', 'warming', 'hot_days', 'precip_change'] },
  { title: 'Gelecek: 2050\'ler', keys: ['projected_warming'] },
];

function SourceLine({ indicator }: { indicator: CityIndicator }) {
  const s = CITY_SOURCES[indicator.source];
  return <p className="city-source">Kaynak: <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a> · {indicator.period}</p>;
}

export function IndicatorTile({ indicator }: { indicator: CityIndicator }) {
  return <li className={`city-tile${indicator.level ? ` city-${indicator.level}` : ''}${indicator.value === null ? ' city-unknown' : ''}`}>
    <h4>{indicator.label}</h4>
    <p className="city-value">{indicator.display}</p>
    {indicator.level && <p className="city-level">{LEVEL_TR[indicator.level]}</p>}
    <p className="city-note">{indicator.note}</p>
    <SourceLine indicator={indicator} />
  </li>;
}

/** Emissions by group as one stacked bar with a legend; shares come from the profile. */
export function EmissionsBlock({ profile }: { profile: CityProfile }) {
  const total = profile.indicators.find((i) => i.key === 'emissions_total')!;
  return <section className="city-block" aria-labelledby="city-emissions">
    <h3 id="city-emissions">Karbon emisyonu</h3>
    <div className="city-total"><span className="city-value">{total.display}</span><span className="city-note">{total.note}</span></div>
    {profile.emission_groups.length > 0 && <>
      <div className="city-bar" role="img" aria-label={profile.emission_groups.map((g) => `${g.label} yüzde ${Math.round(g.share * 100)}`).join(', ')}>
        {profile.emission_groups.map((g) => <span key={g.group} className={`city-seg seg-${g.group}`} style={{ width: `${g.share * 100}%` }} />)}
      </div>
      <ul className="city-legend">
        {profile.emission_groups.map((g) => <li key={g.group}><span className={`city-dot seg-${g.group}`} aria-hidden="true" />{g.label}: <strong>%{Math.round(g.share * 100)}</strong> ({(g.t / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} milyon t)</li>)}
      </ul>
    </>}
    <SourceLine indicator={total} />
  </section>;
}

export function PlanBlock({ plan, profile }: { plan: CityPlan; profile: CityProfile }) {
  const label = (k: CityIndicatorKey) => profile.indicators.find((i) => i.key === k);
  const phases = (['short', 'medium', 'long'] as const).filter((p) => plan.actions.some((a) => a.phase === p));
  return <section className="city-block city-plan" aria-labelledby="city-plan">
    <div className="city-plan-head"><h3 id="city-plan">2053 yol haritası</h3><span className={`city-badge src-${plan.source}`}>{plan.source === 'ai' ? 'Yapay zekâ' : plan.source === 'mock' ? 'Deneme' : 'Kurallar'}</span></div>
    <p className="note">{plan.fallback_reason_tr ?? PLAN_SOURCE_TR[plan.source]}</p>
    <p className="city-situation">{plan.situation_tr}</p>
    <ol className="city-phases">
      {phases.map((p) => <li key={p}>
        <h4>{CITY_PHASE_TR[p]}</h4>
        <ul>
          {plan.actions.filter((a) => a.phase === p).map((a) => <li key={a.action_id} className="city-action">
            <strong>{a.title_tr}</strong>
            <p>{a.rationale_tr}</p>
            <p className="city-basis">Dayandığı veri: {a.basis.map((k) => { const i = label(k); return i ? `${i.label} (${i.display}, ${i.period})` : k; }).join('; ')}</p>
            {a.app_tool && <p className="city-tool">{TOOL_TR[a.app_tool]}</p>}
            <p className="city-source">Dayanak: {a.sources.map((s, n) => <span key={s.url}>{n > 0 && ' · '}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}</p>
          </li>)}
        </ul>
      </li>)}
    </ol>
    <p className="note">Plan, Türkiye'nin 2053 net sıfır emisyon hedefine yönelik bir tartışma taslağıdır; maliyet ve etki tahmini içermez.</p>
  </section>;
}

/** Fifth section: pick a city, see its state from open data, then ask for a 2053 plan. Separate from the wizard. */
export function CityReportView() {
  const [cities, setCities] = useState<CityListItem[] | null>(null);
  const [cityId, setCityId] = useState('');
  const [profile, setProfile] = useState<CityProfile | null>(null);
  const [plan, setPlan] = useState<CityPlan | null>(null);
  const [busy, setBusy] = useState<'profile' | 'plan' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { getCities().then(setCities).catch((e: Error) => { setCities([]); setError(e.message); }); }, []);

  async function pick(id: string) {
    setCityId(id); setProfile(null); setPlan(null); setError(null);
    if (!id) return;
    setBusy('profile');
    try { setProfile(await getCityProfile(id)); } catch (e) { setError(e instanceof Error ? e.message : 'Şehir verisi alınamadı.'); }
    setBusy(null);
  }
  async function makePlan() {
    if (!profile) return;
    setBusy('plan'); setError(null);
    try { setPlan(await getCityPlan(profile.id)); } catch (e) { setError(e instanceof Error ? e.message : 'Plan hazırlanamadı.'); }
    setBusy(null);
  }

  return <section className="city-report" aria-labelledby="city-title">
    <h2 id="city-title">{CITY_TITLE_TR}</h2>
    <p className="note">Bir şehir seçin: karbon emisyonu, hava kirliliği ve iklim açık verilerle yorumlanır, ardından 2053'e kadar sürdürülebilir kente dönüşüm için öneriler hazırlanır. Her sayının kaynağı ve yılı yanında yazar. Veriler önbellekten gelir, internet gerekmez.</p>
    <label className="city-pick">Şehir
      <select value={cityId} onChange={(e) => void pick(e.target.value)} disabled={cities === null}>
        <option value="">{cities === null ? 'Yükleniyor…' : 'Şehir seçin'}</option>
        {cities?.map((c) => <option key={c.id} value={c.id}>{c.name_tr}</option>)}
      </select>
    </label>
    {busy === 'profile' && <p role="status" className="loading-note">Şehir verisi okunuyor…</p>}
    {error && <p role="alert" className="error-banner">{error}</p>}
    {profile && <>
      <h3 className="city-name">{profile.name_tr}: bugünkü durum</h3>
      {profile.challenges.length > 0 && <div className="city-challenges"><h4>Verinin gösterdiği başlıca sorunlar</h4><ul>{profile.challenges.map((c) => <li key={c}>{CITY_CHALLENGE_TR[c]}</li>)}</ul></div>}
      <EmissionsBlock profile={profile} />
      {GROUPS.map((g) => {
        const items = g.keys.map((k) => profile.indicators.find((i) => i.key === k)).filter((i): i is CityIndicator => Boolean(i));
        return <section key={g.title} className="city-block"><h3>{g.title}</h3>
          {items.length ? <ul className="city-grid">{items.map((i) => <IndicatorTile key={i.key} indicator={i} />)}</ul> : <p className="note">Bu şehir için {g.title.toLocaleLowerCase('tr')} verisi henüz önbellekte yok (bilinmiyor).</p>}
        </section>;
      })}
      {profile.notes.map((n) => <p key={n} className="note">{n}</p>)}
      {!plan && <button type="button" className="btn btn-primary" onClick={() => void makePlan()} disabled={busy !== null}>{busy === 'plan' ? 'Hazırlanıyor…' : '2053 önerilerini hazırla'}</button>}
      {plan && <PlanBlock plan={plan} profile={profile} />}
      <details className="city-sources"><summary>Kaynaklar ve lisanslar</summary>
        <ul>{profile.sources.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a>: {s.license}</li>)}</ul>
        <p className="note">Veriler {profile.fetched_at} tarihinde indirildi.</p>
      </details>
    </>}
  </section>;
}
