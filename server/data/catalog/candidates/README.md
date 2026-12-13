# Aday Türkiye türleri (`plants-tr.json`)

Sahibi P3. **Bu dosya sunucu tarafından yüklenmez**; canlı katalog yalnız `../plants.json` ve `../interventions.json`
dosyalarıdır. Adaylar, `shared/src/__tests__/catalogCandidates.test.ts` testinde canlı katalogla birlikte aynı
`validateCatalog` doğrulamasından geçer (şema, tekil `id`, her sayısal değer için kaynak). Böylece bir aday canlıya
alınırken şema değişikliği gerekmez; yalnız kaydı `plants.json` dosyasına taşımak yeter.

## Neden ayrı dosya?
- `docs/plan.md` canlı katalog için 12–20 kayıt sınırı koyar ve `catalog.test.ts` bunu denetler; `plants.json` şu an 20 kayıttır.
- Yeni kayıtlar senaryo motorunun seçimlerini ve kayıtlı demo sonuçlarını değiştirebilir; 13 Ara 10:00 kod dondurmasından önce
  canlı akışa dokunulmadı.
- Kök `AGENTS.md`/`shared/AGENTS.md`: "Ajan katalog değeri uydurmaz; değerleri insan girer." Değerler aşağıdaki kaynak
  sayfalarından okunup `../README.md` dönüştürme kurallarıyla çevrildi; **insan incelemesinden geçmeden canlıya alınmamalı.**

## Kaynaklar (13 Ara 2026'da okundu)
| Kısaltma | Kaynak | Alanlar |
| --- | --- | --- |
| NCSU | NC State Extension Gardener Plant Toolbox (tür sayfası) | USDA zon, genişlik, boy, ışık, nem/kuraklık metni, bakım, köken, zehirlilik, yenilebilirlik |
| POWO | Kew, Plants of the World Online | "Native to: Türkiye" |
| EUFORGEN | European Forest Genetic Resources Programme, *Corylus colurna* | Türk fındığının doğal yayılışı ("northern Türkiye") |
| USU | Utah State Univ. Extension Tree Browser | Ağaç büyüme hızı (`growth_rate`, m/yıl tanımı `TREE_GROWTH_PER_YEAR_M`) |
| NCFS | NC Forest Service, *Street Tree Planting Site Standards* | Ağaç boy sınıfına göre şerit genişliği ve aralık |
| Oakland | Oakland, *Standard Specifications and Plan for Street Trees* | Sokak fidanı dikim boyu (yalnız meyvesiz yaprak döken sokak ağaçları) |
| USDA | USDA ARS 2023 zon haritası | Zon → en düşük sıcaklık |

## Kayıtlar
| id | Tür | Tip | Genişlik (m) | Şerit / aralık (m) | En düşük (°C) | Su | Türkiye'de doğal |
| --- | --- | --- | --- | --- | --- | --- | --- |
| tr_tree_large_oak | *Quercus cerris* (saçlı meşe) | ağaç | 18,29 | 3,05 / 13,72 | −23,3 | low | yes (POWO) |
| tr_tree_large_hornbeam | *Carpinus betulus* (adi gürgen) | ağaç | 12,19 | 3,05 / 13,72 | −34,4 | medium | yes (NCSU yerli listesi) |
| tr_tree_large_cedar | *Cedrus libani* (Lübnan/Toros sediri) | ağaç | 15,24 | 3,05 / 13,72 | −28,9 | low | yes (POWO) |
| tr_tree_wet_alder | *Alnus glutinosa* (kızılağaç) | ağaç | 12,19 | 3,05 / 13,72 | −34,4 | high | yes (POWO) |
| tr_tree_nut_hazel | *Corylus colurna* (Türk fındığı) | ağaç | 15,24 | 3,05 / 13,72 | −34,4 | low | yes (EUFORGEN) |
| tr_tree_fruit_olive | *Olea europaea* (zeytin) | ağaç | 7,62 | 1,55 / 10,67 | −12,2 | low | yes (POWO) |
| tr_tree_fruit_fig | *Ficus carica* (incir) | ağaç | 9,14 | 1,55 / 10,67 | −17,8 | null | yes (POWO) |
| tr_shrub_fruit_pomegranate | *Punica granatum* (nar) | çalı | 3,05 | — | −12,2 | low | yes (POWO) |
| tr_shrub_evergreen_laurel | *Laurus nobilis* (defne) | çalı | 9,14 | — | −9,4 | null | unknown |
| tr_perennial_rosemary | *Salvia rosmarinus* (biberiye) | yarı çalı | 1,22 | — | −12,2 | low | yes (POWO) |
| tr_perennial_oregano | *Origanum vulgare* (yabani mercanköşk) | çok yıllık | 0,61 | — | −34,4 | low | yes (POWO) |

Bölgesel okuma (yalnız yukarıdaki değerlerden): en düşük sıcaklığı −12 °C ve üstü olan zeytin, nar, defne, biberiye
kıyı/Akdeniz–Ege iklimine; −28 °C ve altına dayanan gürgen, kızılağaç, Türk fındığı, sedir, mercanköşk İç ve Doğu Anadolu
kışlarına uygun adaylardır. Motor bu ayrımı zaten `min_temp_c` ile iklim verisinden yapar.

## Bilinçli `null` / `unknown` değerler — TODO(kaynak)
- **İncir ve defne `water_need`:** NCSU'da kuraklık metni yok, kural eşlemesi yapılamadı.
- **Nar ve mercanköşk `maintenance`:** NCSU sayfasında bakım alanı yok.
- **Defne `native_tr`:** POWO tür sayfası yalnız "Medit" diyor, Türkiye'yi adıyla saymıyor; kural gereği `unknown`.
- **Sedir, zeytin, incir, Türk fındığı `planting_height_m`:** Oakland fidan standardı iğne yapraklı ve meyve ağaçları için kullanılmadı.
- **Zeytin, incir, kızılağaç `growth_rate`:** USU Tree Browser'da sayfa okunmadı.
- **Türk fındığı `edible: yes`:** NCSU "Although edible" diyor; kural gereği `yes`. Bu nedenle motor onu sokak (koridor)
  hesabında kullanmaz, yalnız arazide "Meyveli ağaç/Tarım" seçilince önerir. Sokak ağacı olarak da önerilmesi isteniyorsa
  `edible` kuralının gözden geçirilmesi gerekir (öneri, değişiklik yapılmadı).
- **Kızılağaç:** NCSU, ABD'nin bazı eyaletlerinde istilacı olduğunu yazar; Türkiye'de doğal olduğu için kural gereği `invasive_risk: no`.

## Canlıya almak için (öneri, ekip onayı gerekir)
1. `docs/plan.md` içindeki 12–20 kayıt sınırını ve `catalog.test.ts` üst sınırını artırmak (P3, `[contract]` gerekmez; şema aynı).
2. Seçilen kayıtları `plants.json` dosyasına taşımak, kayıtlı demo ve senaryo testlerinin çıktısını gözden geçirmek.
3. Yapay zekâ yanıt şeması katalog kimliklerini kullanıyorsa sunucunun (P2) bilgilendirilmesi.
