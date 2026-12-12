import { useState } from 'react';
import type { Analysis } from '@urban2053/shared';
import { getDemo } from './api';
import { DEMOS, DEMO_BADGE_TR, type DemoEntry } from './demos';

/** Lists the saved demos; opening one reads a file from the local server only, no map or outside service. */
export function DemoPicker({ onOpen, load = getDemo }: { onOpen: (analysis: Analysis, entry: DemoEntry) => void; load?: (name: string) => Promise<Analysis> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      {DEMOS.map((entry) => <li key={entry.name} className="demo-item">
        <div className="demo-item-text">
          <span className="choice-title">{entry.title}</span>
          <span className="demo-tags"><span className="badge">{DEMO_BADGE_TR}</span>{entry.fixture && <span className="badge fixture">Örnek veri · gerçek saha analizi değil</span>}</span>
          <span className="choice-text">{entry.text}</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => void open(entry)} disabled={busy !== null} aria-busy={busy === entry.name}>{busy === entry.name ? 'Açılıyor…' : 'Sonucu aç'}</button>
      </li>)}
    </ul>
    {error && <p role="alert" className="error-banner">{error}</p>}
  </section>;
}
