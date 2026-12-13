import { useEffect, useState } from 'react';
import type { Analysis, DemoSummary } from '@urban2053/shared';
import { getDemo, listDemos } from './api';
import { DEMOS, DEMO_BADGE_TR, type DemoEntry } from './demos';

/** A demo the server lists: the curated description when there is one, otherwise a plain one from the record. */
export function demoEntryFor(summary: DemoSummary): DemoEntry {
  const known = DEMOS.find((d) => d.name === summary.name);
  if (known) return { ...known, fixture: known.fixture || summary.fixture };
  const kind = summary.mode === 'corridor' ? 'Sokak' : 'Arazi';
  const date = summary.created_at.slice(0, 10).split('-').reverse().join('.');
  return { name: summary.name, title: summary.label ?? `${kind} analizi (${summary.name})`, text: `${kind} analizi, ${date} tarihinde bu bilgisayarda kaydedildi.`, fixture: summary.fixture };
}

/** Lists the saved demos; opening one reads a file from the local server only, no map or outside service. */
export function DemoPicker({ onOpen, load = getDemo, list = listDemos }: { onOpen: (analysis: Analysis, entry: DemoEntry) => void; load?: (name: string) => Promise<Analysis>; list?: () => Promise<DemoSummary[]> }) {
  const [entries, setEntries] = useState<DemoEntry[]>(DEMOS);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Demos recorded on this computer are listed by the local server; real recordings come before the sample.
  useEffect(() => {
    let live = true;
    list().then((found) => {
      if (!live || found.length === 0) return;
      const mapped = found.map(demoEntryFor);
      setEntries([...mapped.filter((e) => !e.fixture), ...mapped.filter((e) => e.fixture)]);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [list]);
  async function open(entry: DemoEntry) {
    setBusy(entry.name); setError(null);
    try { onOpen(await load(entry.name), entry); }
    catch (e) { setError(e instanceof Error ? e.message : 'Kayıtlı demo açılamadı.'); }
    finally { setBusy(null); }
  }
  return <section className="demo-picker" aria-labelledby="demo-picker-heading">
    <h3 id="demo-picker-heading">Kayıtlı demolar</h3>
    <p className="note">Önceden kaydedilmiş analizler doğrudan sonuç ekranında açılır. İnternet bağlantısı gerekmez; yalnız bu bilgisayardaki sunucu çalışıyor olmalı. Kayıtlı sonuçlar canlı analiz değildir ve öyle etiketlenir.</p>
    <ul className="demo-list">
      {entries.map((entry) => <li key={entry.name} className="demo-item">
        <div className="demo-item-text">
          <span className="choice-title">{entry.title}</span>
          <span className="demo-tags"><span className="badge">{DEMO_BADGE_TR}</span>{entry.fixture && <span className="badge fixture">Örnek veri · gerçek saha analizi değil</span>}</span>
          <span className="choice-text">{entry.text}</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => void open(entry)} disabled={busy !== null} aria-busy={busy === entry.name}>{busy === entry.name ? 'Açılıyor…' : 'Sonucu aç'}</button>
      </li>)}
    </ul>
    {!entries.some((e) => !e.fixture) && <p className="note">Gerçek bir sonucu demo olarak saklamak için canlı analizin sonuç sayfasının en altındaki "Demo olarak kaydet" bölümünü kullanın.</p>}
    {error && <p role="alert" className="error-banner">{error}</p>}
  </section>;
}
