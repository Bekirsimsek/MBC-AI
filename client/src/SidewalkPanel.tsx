import { SIDEWALK_REGULATION_SOURCE, STREET_USE_TR, VERIFIED_STREET_USES, type SidewalkAssessment } from '@urban2053/shared';

const fmt = (v: number): string => String(Math.round(v * 100) / 100).replace('.', ',');
const MARK = { yes: '✓', no: '✗', unknown: '?' } as const;

/** Regulation check of the sidewalk in plain words: minimum width, wheelchair access, room for planting. */
export function SidewalkPanel({ assessment, compact = false }: { assessment: SidewalkAssessment; compact?: boolean }) {
  const r = assessment.required;
  const plantingState = assessment.planting === null ? 'unknown' : assessment.planting === 'none' ? 'no' : 'yes';
  const rows: { state: 'yes' | 'no' | 'unknown'; title: string; text: string }[] = [
    { state: assessment.meets_minimum, title: 'Kaldırım genişliği', text: assessment.notes[0] ?? '' },
    ...(assessment.sidewalk_min_m === null ? [] : [
      { state: assessment.accessible, title: 'Engelli erişimi', text: assessment.notes[1] ?? '' },
      { state: plantingState as 'yes' | 'no', title: 'Bitkilendirme', text: assessment.notes[2] ?? '' },
    ]),
  ];
  return <section className="result-card sidewalk-panel" aria-labelledby="sidewalk-heading">
    <h3 id="sidewalk-heading">Kaldırım yönetmeliğe uygun mu?</h3>
    <dl className="band-row">
      <div><dt>Bina önü payı</dt><dd>{fmt(r.property_m)} m</dd></div>
      <div><dt>Engelsiz yürüme alanı</dt><dd>{fmt(r.net_walk_m)} m</dd></div>
      <div><dt>Yol tarafı (ağaç, bitki, donatı)</dt><dd>{fmt(r.safety_m)} m</dd></div>
      <div className="band-total"><dt>Olması gereken en az</dt><dd>{fmt(r.total_m)} m</dd></div>
      <div className="band-total"><dt>Ağaçlı kaldırım için en az</dt><dd>{fmt(assessment.with_trees_m)} m</dd></div>
    </dl>
    <ul className="check-rows">{rows.map((row) => <li key={row.title} className={`check-${row.state}`}><span aria-hidden="true">{MARK[row.state]}</span><div><strong>{row.title}</strong><p>{row.text}</p></div></li>)}</ul>
    {assessment.road_notes.length > 0 && <div className="road-notes"><strong>Yol genişliğine göre</strong>{assessment.road_notes.map((line) => <p key={line}>{line}</p>)}</div>}
    {!compact && <p className="source-attribution">Bölge: {STREET_USE_TR[assessment.use]}. Yönetmelikte üst sınır yoktur; daha geniş kaldırım serbesttir. Kaynak: {SIDEWALK_REGULATION_SOURCE}, md. 5, 8 ve 10; bölgeye göre genişlikler TS 12576'ya göre düzenlenmiş tablodan. {VERIFIED_STREET_USES.includes(assessment.use) ? 'Konut bölgesi değerleri yönetmeliğin yayımlanan en az değerleriyle aynıdır.' : 'Bu bölgenin değerleri yönetmeliğin resmî ekiyle henüz karşılaştırılmadı.'} Yönetmelik imar planı olan yerlerde yeni yapılan veya yenilenen kaldırımlar için geçerlidir.</p>}
  </section>;
}

/** Sourced design and accessibility rules for the street, shown with the result. */
export function StreetDesignGuide({ assessment }: { assessment: SidewalkAssessment }) {
  const planting = assessment.planting;
  const design: string[] = planting === 'trees' || planting === null
    ? [
      'Ağaçları yol tarafındaki şeride, her biri en az 100 × 100 cm toprak yüzeyli çukurlara dikin; dipleri ızgara veya renkli çakılla örtülebilir.',
      'Ağaç dalları yürüme alanının üstünde en az 220 cm yükseklikten başlamalı.',
      'Ağaçlar arasında kalan şeride yağmur bahçesi (yağmur suyunu toplayan bitkili çukur) yapılabilir.',
      'Bank, çöp kutusu, aydınlatma gibi donatıları da bu şeride koyun; banklar tekerlekli sandalyeye 90 cm yer bırakmalı.',
    ]
    : planting === 'low_planting'
      ? [
        'Yol tarafındaki şeridin en az yarısını çalı, çim veya yer örtücüyle bitkilendirin; ağaç için şerit dar.',
        'Saksı veya yükseltilmiş bitki kutuları yürüme alanına taşmamalı.',
        'Donatıları (bank, aydınlatma, çöp kutusu) da bu şeride koyun.',
      ]
      : [
        'Bu kaldırımda bitkilendirme yerine önce yürüme alanını açmak gerekir: direk, tabela ve park etmiş araçları yürüme alanından kaldırın.',
        'Kaldırım genişletilemiyorsa cephe yeşillendirmesi (duvar bitkileri) yürüme alanını daraltmadan yeşil katabilir.',
        'Yol çok darsa yaya öncelikli (paylaşımlı) sokak düzenlemesi belediyeyle değerlendirilebilir.',
      ];
  const access = [
    'Kaldırımın yola indiği her yerde en az 90 cm genişliğinde, eğimi en fazla %8 olan rampa olmalı.',
    'Rampa ve geçiş önlerinde görme engelliler için 60 cm derinliğinde hissedilebilir yüzey olmalı.',
    'Kaldırım yüksekliği 3–15 cm arasında, boyuna eğim en fazla %5, enine eğim %1–2 olmalı.',
    'Yürüme alanının üstünde 220 cm yüksekliğe kadar dal, tabela gibi engel bulunmamalı.',
  ];
  return <section className="result-card" aria-labelledby="design-heading">
    <h3 id="design-heading">{planting === 'none' ? 'Bu kaldırım için öneriler' : 'Peyzaj tasarım önerisi'}</h3>
    {planting === null && <p>Kaldırım yönetmeliğe göre ağaçlı olarak ({String(assessment.with_trees_m).replace('.', ',')} m) yenilenirse:</p>}
    <ul className="advice-list">{design.map((line) => <li key={line}>{line}</li>)}</ul>
    <h4>Engelli erişimi için yapılması gerekenler</h4>
    <ul className="advice-list">{access.map((line) => <li key={line}>{line}</li>)}</ul>
    <p className="source-attribution">Kaynak: {SIDEWALK_REGULATION_SOURCE}, md. 4, 5, 8, 9, 10 ve 12.</p>
  </section>;
}
