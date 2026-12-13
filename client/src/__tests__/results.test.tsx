import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import streetFixture from '../../../shared/fixtures/street.analysis.json' with { type: 'json' };
import lotFixture from '../../../shared/fixtures/lot.analysis.json' with { type: 'json' };
import plantsCatalog from '../../../server/data/catalog/plants.json' with { type: 'json' };
import { AnalysisSchema, type Analysis, type PlantRecord } from '@urban2053/shared';
import { ResultsStep } from '../ResultsStep';
import { displayValue, interventionLabel } from '../results/format';

const street = () => AnalysisSchema.parse(structuredClone(streetFixture)) as Analysis;
const lot = () => AnalysisSchema.parse(structuredClone(lotFixture)) as Analysis;
const render = (analysis: Analysis) => renderToString(<ResultsStep analysis={analysis} />).replaceAll("<!-- -->", "");
const records = (Array.isArray(plantsCatalog) ? plantsCatalog : (plantsCatalog as { plants: PlantRecord[] }).plants) as PlantRecord[];

describe('C9 sonuç ekranı', () => {
  it('never claims the user chose an alternative', () => {
    expect(render(street())).not.toContain('Seçtiğiniz seçenek');
  });

  it('renders the corridor fixture with measurements, climate and cross-section', () => {
    const html = render(street());
    expect(html).toContain('Ölçümler');
    expect(html).toContain('Kaldırım kesiti: önce ve sonra');
    expect(html).toContain('Open-Meteo / ERA5');
  });

  it('renders the lot fixture with a side-by-side table and before/after allocation bars', () => {
    const html = render(lot());
    expect(html).toContain('Seçeneklerin karşılaştırması');
    expect(html).toContain('Seçeneklerin yan yana alan karşılaştırması');
    expect(html).toContain('Alan dağılımı');
    expect(html).toContain('Dağılım şemasıdır, yerleşim değildir');
    expect(html).toContain('Önce');
    expect(html).toContain('Sonra · Dengeli');
    expect(html).toContain('Sonra · Ekolojik');
    expect(html).toContain('Uygulanabilir');
  });

  it('shows Turkish labels, never raw method, unit or intervention ids', () => {
    const html = render(lot());
    expect(html).toContain('harita çizimi');
    expect(html).toContain('600 m²');
    expect(html).toContain('Bitkilendirme');
    expect(html).toContain('Geçirgen zemin kaplaması');
    expect(html).not.toMatch(/>map</);
    expect(html).not.toMatch(/\d m2\b/);
    expect(html).not.toContain('planting:');
  });

  it('shows scenario metrics in plain words, including the walking share, with no score or engine checks', () => {
    const html = render(lot());
    expect(html).toContain('Yürüme yoluna eklenen alan');
    expect(html).toContain('Düzenlenen toplam alan');
    expect(html).toContain('ölçülerinize sığıyor');
    expect(html).not.toContain('Skor');
    expect(html).not.toContain('Geçti');
    expect(html).not.toContain('Formül');
    expect(html).not.toContain('counts_as');
  });

  it('draws the corridor strip inside the sidewalk, not next to it', () => {
    const html = render(street());
    // 2.6 m sidewalk = 1.8 m pedestrian + 0.2 m buffer + 0.6 m strip
    expect(html).toContain('Önce: kaldırım 2,6 m. Sonra: bina önü payı 0,2 m, yürüme alanı 1,8 m, yeşil şerit 0,6 m.');
  });

  it('writes "bilinmiyor" instead of drawing a 0 m sidewalk, and says what the sidewalk should be', () => {
    const analysis = street();
    analysis.measurements = analysis.measurements.map((item) => (item.key === 'sidewalk_width_min' ? { ...item, value: null } : item));
    const html = render(analysis);
    expect(html).toContain('<dd>Bilinmiyor</dd>');
    expect(html).toContain('Bu sokakta kaldırım en az 2,25 m olmalı');
    expect(html).not.toContain('Kaldırım kesiti');
    expect(html).not.toContain('0 m.');
  });

  it('says there is no strip when the candidate strip is 0', () => {
    const analysis = street();
    analysis.measurements = analysis.measurements.map((item) => (item.key === 'candidate_strip_width' ? { ...item, value: 0 } : item));
    expect(render(analysis)).toContain('Yeşil şerit yok');
  });

  it('lists plant groups and keeps excluded ones apart, with unknown counts as text', () => {
    const analysis = lot();
    analysis.plant_candidates = [
      { ...records[0]!, fit: 'excluded', reasons: ['Şerit dar.'], count: null },
      { ...records[1]!, fit: 'conditional', reasons: ['İklim verisi yok.'], count: null },
    ];
    const html = render(analysis);
    expect(html).toContain('Önerilen bitkiler');
    expect(html).toContain(records[1]!.name_tr);
    expect(html).toContain('Bu yere uymayan bitkiler (1)');
    expect(html).toContain('Şerit dar.');
    expect(html).not.toContain('Kontrol edin');
    expect(html).not.toContain('Adet: bilinmiyor');
    expect(html).not.toContain('Örnek türler');
  });

  it('does not cite Open-Meteo when climate is missing', () => {
    const analysis = lot();
    analysis.climate = null;
    const html = render(analysis);
    expect(html).toContain('İklim verisi alınamadı; iklim kaynağı kullanılmadı.');
    expect(html).not.toContain('Open-Meteo');
  });

  it('shows invalid scenarios with their reason as text, not only colour', () => {
    const analysis = lot();
    analysis.scenarios[1] = { ...analysis.scenarios[1]!, valid: false, invalid_reasons: ['Aday alan yok.', 'Yaya geçişi ve tampon korunur: 1,2 ≥ 1,8 değil.'] };
    const html = render(analysis);
    expect(html).toContain('Uygulanamıyor');
    expect(html).toContain('Kullanılabilir alan yok.');
    expect(html).toContain('Yayaların rahat yürüyeceği genişlik kalmıyor.');
    expect(html).not.toContain('≥');
    expect(html).toContain('Sonra · Ekolojik (geçersiz)');
  });
});

describe('results format helpers', () => {
  it('formats null as Bilinmiyor and numbers in Turkish', () => {
    expect(displayValue(null, 'm')).toBe('Bilinmiyor');
    expect(displayValue(Number.NaN)).toBe('Bilinmiyor');
    expect(displayValue(5396.16, 'm²')).toBe('5.396,16 m²');
  });
  it('falls back to the id for unknown interventions', () => {
    expect(interventionLabel('seating')).toBe('Oturma alanı');
    expect(interventionLabel('new_thing')).toBe('new_thing');
  });
});

describe('sade alan sonucu (ağaç / tarım)', () => {
  const lotWith = (land_use: 'trees' | 'agriculture', tree_kind: 'fruit' | 'non_fruit' | null, conditions: string[] = []): Analysis => {
    const analysis = lot();
    analysis.params = { ...analysis.params, land_use, tree_kind };
    const intervention_id = land_use === 'trees' ? 'tree_planting' : 'urban_agriculture';
    analysis.scenarios = [{ ...analysis.scenarios[0]!, id: `polygon-${land_use}`, valid: true, invalid_reasons: [], allocations: [{ intervention_id, area_m2: 520, length_m: null, count: null }], conditions }];
    analysis.plant_candidates = [
      { ...records[0]!, fit: 'conditional', reasons: ['İklim verisi yok.'], count: null },
      { ...records.find((r) => r.type !== 'tree')!, fit: 'suitable', reasons: [], count: null },
    ];
    return analysis;
  };

  it('counts the trees that fit the drawn lot, draws the lot plan and lists the trees that do not fit', () => {
    const analysis = lotWith('trees', 'non_fruit');
    const big = records.find((r) => r.type === 'tree' && r.edible !== 'yes' && (r.spacing_m ?? 0) > 13)!;
    analysis.plant_candidates = [{ ...records[0]!, fit: 'suitable', reasons: [], count: null }, { ...big, fit: 'suitable', reasons: [], count: null }];
    const html = render(analysis);
    expect(html).toMatch(/Bu alana yaklaşık \d+ ağaç sığar/);
    expect(html).toContain('Kuş bakışı şematik alan planı');
    // No photo and no climate: nothing to put in the lot design table, so the empty card is not shown.
    expect(html).not.toContain('Bu alana özel tasarım');
    expect(html).not.toContain('Tasarım satırı üretmek için yeterli veri yok');
    expect(html).toContain('kare düzen prototip varsayımıdır');
  });

  it('explains a tree lot in plain words and lists only trees', () => {
    const html = render(lotWith('trees', 'non_fruit', ['Ağaçlandırma: belediye/mülk sahibi onayı doğrulanmalı.']));
    expect(html).toContain('Ağaçlandırma · Meyvesiz ağaç');
    expect(html).toContain('520 m² kadarı ağaçlandırmaya ayrılabilir');
    expect(html).toContain('Dikilebilecek ağaçlar');
    expect(html).toContain('Güneş veya yarı gölge');
    expect(html.split('<details')[0]).not.toContain('Kontrol edin');
    expect(html.split('<details')[0]).not.toContain('Turf');
    expect(html).toContain(records[0]!.name_tr);
    expect(html).toContain('Başlamadan önce');
    expect(html).toContain('Yer altı hatları');
    expect(html).not.toContain('Alan dağılımı');
    expect(html).not.toContain(records.find((r) => r.type !== 'tree')!.name_tr);
  });

  it('shows three trees in full and keeps the rest behind one button so a phone page stays short', () => {
    const analysis = lotWith('trees', 'non_fruit', []);
    const trees = records.filter((r) => r.type === 'tree' && r.edible !== 'yes').slice(0, 5);
    expect(trees).toHaveLength(5);
    analysis.plant_candidates = trees.map((r) => ({ ...r, fit: 'suitable' as const, reasons: [], count: null }));
    const html = render(analysis);
    const list = html.slice(html.indexOf('trees-heading'));
    const more = list.indexOf('class="more-plants"');
    expect(more).toBeGreaterThan(0);
    expect(list.slice(0, more).match(/class="tree-name"/g)).toHaveLength(3);
    expect(list).toMatch(/Diğer \d+ seçeneği göster/);
  });

  it('says when no fruit tree fits instead of listing other trees', () => {
    const html = render(lotWith('trees', 'fruit'));
    expect(html).toContain('meyveli ağaç dikimine ayrılabilir');
    expect(html).toContain('uygun meyve ağacı kaydı yok');
    expect(html).not.toContain('Dikilebilecek meyve ağaçları');
    expect(html).not.toContain(records[0]!.name_tr);
  });

  it('lists catalog fruit trees and vegetables with their health notes', () => {
    const fruit = records.find((r) => r.edible === 'yes' && r.type === 'tree')!;
    const veg = records.find((r) => r.type === 'vegetable')!;
    const trees = lotWith('trees', 'fruit');
    trees.plant_candidates.push({ ...fruit, fit: 'conditional', reasons: [], count: null });
    const html = render(trees);
    expect(html).toContain('Dikilebilecek meyve ağaçları');
    expect(html).toContain(fruit.name_tr);
    expect(html).toContain(fruit.allergen_note!);
    const agri = lotWith('agriculture', null);
    agri.plant_candidates.push({ ...veg, fit: 'conditional', reasons: [], count: null });
    const agriHtml = render(agri);
    expect(agriHtml).toContain('Ekilebilecek ürünler');
    expect(agriHtml).toContain('Toprak testi');
    expect(agriHtml).not.toContain('Koşullu');
    expect(agriHtml).toContain(veg.name_tr);
    expect(agriHtml).not.toContain(fruit.name_tr);
  });

  it('explains an agriculture lot and keeps the details collapsed', () => {
    const html = render(lotWith('agriculture', null));
    expect(html).toContain('açık tarıma');
    expect(html).toContain('Kent tarımı');
    expect(html).toContain('<details class="details-panel">');
    // A lot gets one plan, so the three-option comparison is not shown.
    expect(html).not.toContain('Seçeneklerin karşılaştırması');
    expect(html).toContain('uygun ürün kaydı yok');
  });

  it('lists only greenhouse crops for a greenhouse', () => {
    const glass = records.find((r) => r.type === 'vegetable' && r.greenhouse === 'yes')!;
    const field = records.find((r) => r.type === 'vegetable' && r.greenhouse !== 'yes')!;
    const analysis = lotWith('agriculture', null);
    analysis.params = { ...analysis.params, farming: 'greenhouse' };
    analysis.plant_candidates = [glass, field].map((r) => ({ ...r, fit: 'suitable' as const, reasons: [], count: null }));
    const html = render(analysis);
    expect(html).toContain('Kent tarımı · Sera');
    expect(html).toContain('sera kurulabilir');
    expect(html).toContain(glass.name_tr);
    expect(html).not.toContain(field.name_tr);
  });

  it('shows at most three headline numbers with their method', () => {
    const html = render(lotWith('trees', 'non_fruit'));
    expect(html).toContain('Kullanılabilir alan');
    expect(html.match(/<dt>/g)?.length ?? 0).toBeLessThanOrEqual(3 + 6); // fact row + climate card grid
  });
});

describe('sade açıklamalar', () => {
  it('turns climate numbers into sentences and leaves unknown ones out', async () => {
    const { climateSentences, climateAdvice } = await import('../results/plain');
    const analysis = lot();
    const climate = { ...street().climate!, annual_precip_mm: 400, summer_precip_mm: null, aridity_index: 0.3, abs_min_c: -6 };
    const lines = climateSentences(climate).join(' ');
    expect(lines).toContain('Yılda ortalama 400 mm yağış');
    expect(lines).not.toContain('yaz aylarında');
    expect(climateAdvice(climate, { mode: 'polygon', params: { ...analysis.params, land_use: 'agriculture', farming: 'open_field' } }).join(' ')).toMatch(/kurak sayılır.*don tehlikesi geçtikten sonra/);
    expect(climateSentences(null)[0]).toContain('alınamadı');
  });

  it('warns about water only when a thirsty plant has no irrigation', async () => {
    const { plantWarning, plantFacts } = await import('../results/plain');
    const analysis = lot();
    const thirsty = { ...records.find((r) => r.water_need === 'high')!, fit: 'conditional' as const, reasons: [], count: null };
    expect(plantWarning(thirsty, analysis)).toContain('sulama');
    expect(plantWarning(thirsty, { ...analysis, params: { ...analysis.params, irrigation: 'yes' } })).toBeNull();
    expect(plantFacts(thirsty)).toContain('Bol su ister');
  });

  it('explains the three street options with their own numbers', () => {
    const analysis = street();
    const base = lot().scenarios[0]!;
    analysis.scenarios = (['balanced', 'ecological', 'social'] as const).map((goal) => ({ ...base, id: `corridor-${goal}`, goal, valid: true, invalid_reasons: [],
      allocations: goal === 'social' ? [{ intervention_id: 'seating', area_m2: null, length_m: null, count: null }] : [{ intervention_id: 'tree_planting', area_m2: null, length_m: 20, count: 3 }] }));
    const html = render(analysis);
    expect(html).toContain('Yaklaşık 3 ağaç dikilebilir.');
    expect(html).toContain('Oturma yerleri eklenir');
    expect(html).toContain('Üç seçenek ne anlatıyor?');
    expect(html).toContain('Ekolojik (daha çok yeşil)');
    expect(html).toContain('Sosyal (daha çok insan)');
    expect(html).toContain('Yürüme alanı 30 cm genişler.');
  });
});

describe('sokak sonucu: yönetmelik, erişim ve bitkilendirme', () => {
  const withSidewalk = (width: number) => {
    const analysis = street();
    analysis.measurements = analysis.measurements.map((item) => (item.key === 'sidewalk_width_min' ? { ...item, value: width } : item));
    return analysis;
  };
  it('shows the regulation check, the design guide and only low plants on a 2,6 m sidewalk', () => {
    const html = render(withSidewalk(2.6));
    expect(html).toContain('Kaldırım yönetmeliğe uygun mu?');
    expect(html).toContain('Engelli erişimi');
    expect(html).toContain('Peyzaj tasarım önerisi');
    expect(html).toContain('Bu kaldırıma uygun alçak bitkiler');
    expect(html).toContain('Resmî Gazete 7.11.2023');
  });
  it('gives no plant suggestions and says why on a 1,2 m sidewalk', () => {
    const html = render(withSidewalk(1.2));
    expect(html).toContain('Bu kaldırım bitkilendirmeye uygun değil.');
    expect(html).toContain('bitki önerilmez');
    expect(html).not.toContain('plants-heading');
    expect(html).not.toContain('Seçeneklerin karşılaştırması');
    expect(html).toContain('Bu kaldırım için öneriler');
  });
  it('suggests a tree corridor on a 3,5 m sidewalk', () => {
    const html = render(withSidewalk(3.5));
    expect(html).toContain('Bu sokağa uygun ağaç ve bitkiler');
    expect(html).toContain('100 × 100 cm');
  });
});

describe('sokak sonucu: kaldırım ölçülmediyse olması gerekeni söyler', () => {
  it('states the required sidewalk for the street use and proposes a tree design', () => {
    const analysis = street();
    analysis.params = { ...analysis.params, street_use: 'mixed_commercial' };
    analysis.measurements = analysis.measurements.map((item) => (item.key === 'sidewalk_width_min' || item.key === 'sidewalk_width_max' || item.key === 'candidate_strip_width' || item.key === 'candidate_area' ? { ...item, value: null } : item));
    const html = render(analysis);
    expect(html).toContain('Bu sokakta kaldırım en az 3 m olmalı; ağaçlı bir kaldırım için en az 3,5 m.');
    expect(html).toContain('Yenilenen kaldırım için önerilen ağaç ve bitkiler');
    expect(html).toContain('henüz karşılaştırılmadı');
    expect(html).not.toContain('Seçeneklerin karşılaştırması');
  });
});

describe('tasarım kararları bölümü', () => {
  it('shows the six questions with sources and what to enter when data is missing', () => {
    const html = render(street());
    expect(html).toContain('Tasarım kararları');
    for (const q of ['Sokağın hangi tarafı yeşillendirilmeli?', 'Kaç metrekare yeşil alan oluşturulabilir?', 'Kaç ağaç dikilebilir?', 'Mevcut ağaçlar nasıl korunacak?', 'Hangi müdahale neden öncelikli?', 'Yapay zekâ gözlemleri tasarımı nasıl değiştirdi?']) expect(html).toContain(q);
    expect(html).toContain('Tamamlamak için:');
    expect(html).toContain('Kaynak:');
  });

  it('is not shown for a vacant lot', () => {
    expect(render(lot())).not.toContain('Tasarım kararları');
  });
});

describe('ağaç dikim bilgileri', () => {
  const linden = () => ({ ...(records.find((p) => p.id === 'tree_large_linden')!), fit: 'suitable' as const, reasons: [], count: null });
  const plane = () => ({ ...(records.find((p) => p.id === 'tree_monumental_plane')!), fit: 'suitable' as const, reasons: [], count: null });

  it('shows spacing, sapling height and growth with source links on the street', () => {
    const a = street();
    a.measurements = a.measurements.map((m) => (m.key === 'sidewalk_width_min' || m.key === 'sidewalk_width_max' ? { ...m, value: 5 } : m));
    a.plant_candidates = [AnalysisSchema.shape.plant_candidates.element.parse(linden()), AnalysisSchema.shape.plant_candidates.element.parse(plane())];
    const html = render(a);
    expect(html).toContain('Dikim aralığı');
    expect(html).toContain('2,44–3,05 m');
    expect(html).toContain('yılda 0,3–0,61 m');
    expect(html).toContain('href="https://extension.usu.edu/treebrowser/catalog/linden-silver"');
    expect(html).toContain('Kaynak bulunamadı');
  });

  it('shows the same facts in the vacant lot tree plan', () => {
    const a = lot();
    a.params = { ...a.params, land_use: 'trees', tree_kind: 'non_fruit' };
    a.plant_candidates = [AnalysisSchema.shape.plant_candidates.element.parse(linden())];
    const html = render(a);
    expect(html).toContain('Fidan boyu (dikimde)');
    expect(html).toContain('13,72 m arayla');
  });
});
