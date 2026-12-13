import { useState } from 'react';
import type { Analysis } from '@urban2053/shared';
import { saveAsDemo } from '../api';

/** File name for the downloaded result: the analysis id and its date, ASCII only. */
export function exportFileName(analysis: Analysis): string {
  const date = analysis.created_at.slice(0, 10);
  const id = analysis.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'analiz';
  return `urban2053-${date}-${id}.json`;
}

/** The whole analysis as pretty JSON; demo and sample records keep their is_demo flag and warnings. */
export function exportJson(analysis: Analysis): string {
  return JSON.stringify(analysis, null, 2) + '\n';
}

function download(analysis: Analysis) {
  const url = URL.createObjectURL(new Blob([exportJson(analysis)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = exportFileName(analysis);
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const NAME_RE = /^[a-zA-Z0-9_-]{1,80}$/;

/** Download the result as a file and, on a live result, save it as a demo on this computer's server. */
export function ResultExport({ analysis, save = saveAsDemo }: { analysis: Analysis; save?: (id: string, name: string) => Promise<Analysis> }) {
  const [name, setName] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const canSave = !analysis.is_demo && analysis.scenarios.some((s) => s.valid) && analysis.measurements.length > 0;
  const submit = () => {
    if (!NAME_RE.test(name)) { setStatus({ ok: false, text: 'Ad yalnız İngilizce harf, rakam, tire veya alt çizgi içerebilir (ör. kadikoy-sokak).' }); return; }
    setBusy(true); setStatus(null);
    save(analysis.id, name)
      .then(() => setStatus({ ok: true, text: `"${name}" adıyla kaydedildi. Başlangıç ekranındaki "Kayıtlı demolar" listesinde görünür.` }))
      .catch((e: Error) => setStatus({ ok: false, text: e.message }))
      .finally(() => setBusy(false));
  };
  return <section className="result-card result-export no-print" aria-labelledby="export-heading">
    <h3 id="export-heading">Sonucu sakla</h3>
    <p className="note">Sonucun tüm verisi (ölçüler, seçenekler, iklim özeti, kaynaklar) tek bir dosya olarak indirilir. Fotoğrafın kendisi dosyaya girmez.</p>
    <button type="button" className="secondary" onClick={() => download(analysis)}>Sonucu dosya olarak indir (JSON)</button>
    <div className="demo-save">
      <h4>Demo olarak kaydet (sunum için)</h4>
      {analysis.is_demo ? <p className="note">Bu zaten kayıtlı bir demo; yeniden kaydedilmez.</p>
        : !canSave ? <p className="note">Demo olarak kaydetmek için en az bir uygulanabilir seçenek gerekir. Bu sonuçta uygulanabilir seçenek çıkmadı.</p>
        : <>
          <p className="note">Bu sonuç yalnız bu bilgisayardaki sunucuya kaydedilir ve ağ olmadan açılabilir. Açıldığında "Kayıtlı demo" diye etiketlenir. Kişisel bilgi veya izinsiz konum içeren sonuçları kaydetmeyin.</p>
          <div className="demo-save-row">
            <label>Demo adı <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ornek-sokak" maxLength={80} /></label>
            <button type="button" className="secondary" onClick={submit} disabled={busy || name.length === 0}>{busy ? 'Kaydediliyor…' : 'Demo olarak kaydet'}</button>
          </div>
          {status && <p className="note" role={status.ok ? 'status' : 'alert'}>{status.text}</p>}
        </>}
    </div>
  </section>;
}
