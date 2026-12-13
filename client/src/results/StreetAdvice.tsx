import { useEffect, useState } from 'react';
import type { Advice, Analysis } from '@urban2053/shared';
import { ADVICE_BASIS_TR } from '@urban2053/shared';
import { getAdvice } from '../api';

/** Recommendations with what each rests on; an unbacked one is labelled as a guess. */
export function AdviceList({ advice }: { advice: Advice }) {
  return <ul className="advice-list">{advice.recommendations_tr.map((line, i) => {
    const basis = advice.recommendations_basis?.[i];
    return <li key={line}>{line}{basis && <> <span className={basis === 'general' ? 'badge badge-guess' : 'badge badge-basis'}>{basis === 'general' ? 'Tahmin' : 'Dayanak: ' + ADVICE_BASIS_TR[basis].toLocaleLowerCase('tr')}</span></>}</li>;
  })}</ul>;
}

type Props = { analysis: Analysis; placeLabel: string | null; streetUseEvidence: string | null };

/** Commentary that joins the photo findings, the place and the sidewalk regulation; numbers stay in the panels above. */
export function StreetAdvice({ analysis, placeLabel, streetUseEvidence }: Props) {
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [state, setState] = useState<'loading' | 'done' | 'failed'>('loading');
  useEffect(() => {
    let live = true;
    setState('loading');
    void getAdvice(analysis.id, { place_label: placeLabel, street_use_evidence: streetUseEvidence }).then((result) => {
      if (!live) return;
      setAdvice(result);
      setState(result ? 'done' : 'failed');
    });
    return () => { live = false; };
  }, [analysis.id, analysis.params.street_use, analysis.measurements, analysis.photo, placeLabel, streetUseEvidence]);

  return <section className="result-card street-advice" aria-labelledby="advice-heading" aria-busy={state === 'loading'}>
    <h3 id="advice-heading">{advice?.source === 'rules' ? 'Sokak için yorum ve öneriler' : 'Yapay zekânın yorumu ve önerileri'}</h3>
    {state === 'loading' && <p role="status">Yorum hazırlanıyor…</p>}
    {state === 'failed' && <p role="status">Yorum şu an alınamadı. Yukarıdaki ölçüler ve yönetmelik bilgisi geçerlidir.</p>}
    {advice && <>
      {advice.source === 'mock' && <p className="prototype-note"><span className="badge">Deneme metni</span> Sunucu deneme modunda; bu metni yapay zekâ yazmadı.</p>}
      {advice.source === 'rules' && <p className="prototype-note"><span className="badge">Kurallarla hazırlandı</span> {advice.fallback_reason_tr}</p>}
      <p>{advice.comment_tr}</p>
      <AdviceList advice={advice} />
      <p className="note">{advice.source === 'ai' ? 'Metni yapay zekâ yazdı; her önerinin yanında dayandığı veri yazar, veriye dayanmayanlar "Tahmin" olarak işaretlenir. Önerilen bitki dışında bitki adı geçen yanıtlar sunucuda reddedilir. Ölçüler ve yönetmelik genişlikleri yukarıdaki hesaplardan gelir, yapay zekâdan değil.' : 'Ölçüler ve yönetmelik genişlikleri yukarıdaki hesaplardan gelir.'}</p>
    </>}
  </section>;
}
