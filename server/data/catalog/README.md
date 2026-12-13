# Kaynaklı katalog (`plants.json`, `interventions.json`)

Sahibi P3. Sunucu bu iki dosyayı açılışta `validateCatalog` ile doğrular (`server/src/services/catalog.ts`).
Her sayısal değerin `sources[]` içinde aynı `field` adıyla bir kaynak URL'si vardır; kaynağı bulunamayan değer `null`'dır
(`TODO(kaynak)`). Değerler 12 Ara 2026'da aşağıdaki kaynaklardan okunmuş ve kurallarla dönüştürülmüştür; hiçbiri tahmin değildir.

## Kaynaklar
| Kısaltma | Kaynak | Kullanıldığı alanlar |
| --- | --- | --- |
| MBG | Missouri Botanical Garden Plant Finder (tür sayfası) | Zone, Spread, Sun, Water, Maintenance, Native Range |
| NCSU | NC State Extension Gardener Plant Toolbox | USDA zone, Width, Light, nem/kuraklık metni, Maintenance, Origin, zehirlilik |
| POWO | Kew, Plants of the World Online | Türkiye'de doğal yayılış ("Native to: Türkiye") |
| NCFS | NC Forest Service, *Street Tree Planting Site Standards* | Ağaç boy sınıfına göre şerit genişliği ve ağaç aralığı |
| Yönetmelik | Yaya Yolları ve Kaldırımların Tasarım Kuralları Hakkında Yönetmelik (RG 07.11.2023, 32362) | Ağaç için en az 100 cm toprak şerit (m.8/2), 100×100 cm ağaç çukuru (m.10/2), park yaya yolu ≥120 cm (m.6/6), bank yanında 90 cm boşluk (m.12/2) |
| USDA | USDA ARS, 2023 Plant Hardiness Zone Map duyurusu | Zon tanımı (yıllık ortalama en düşük sıcaklık, 10 °F zon, 5 °F yarım zon) |
| ADA | US Access Board, ADA Standards §903.3 | Bank oturak derinliği en çok 24 inç (0,61 m) |
| APBP | APBP Bicycle Parking Guidelines (2002) | Bisiklet boyu ~72 inç (1,83 m), raf aralığı 30 inç, koridor 48 inç |
| OSU | Oklahoma State Univ. Extension, rain garden fact sheet | Yağmur bahçesi binalardan ≥3 m |
| NMSU | New Mexico State Univ., *Greenhouse Vegetable Production* (CR-556) | Serada yetiştirilen sebzeler (`greenhouse: yes`): domates, salatalık, marul, biber |
| EPA | US EPA, *Brownfields and Urban Agriculture: Interim Guidelines for Safe Gardening Practices* | Kent tarımı gereksinimleri (toprak kirlilik testi, temiz su, yükseltilmiş yatak) |

## Dönüştürme kuralları (deterministik)
- **Bir kayıt = bir kategori + tek örnek tür.** Sayısal değerler `example_species[0]` türünün kaynak sayfasındandır.
- **Birim:** 1 ft = 0,3048 m, 1 inç = 0,0254 m; 2 ondalığa yuvarlanır.
- **`mature_width_m`:** kaynaktaki genişlik aralığının **üst** değeri (yer ayırmada temkinli taraf).
- **`min_temp_c`:** dayanıklı olduğu en soğuk USDA zonunun alt sınırı. Zon 1a = −60 °F, her zon +10 °F;
  zon N'in alt sınırı = (−70 + 10·N) °F → °C, 1 ondalık. Ör. zon 6 → −10 °F → −23,3 °C.
- **Ağaç `min_strip_width_m` ve `spacing_m`:** boy sınıfı kaynaktaki boy aralığının üst değerine göre (NCFS):
  küçük < 30 ft → şerit 1,00 m (Yönetmelik m.8/2 ve m.10/2; NCFS'nin 3 ft = 0,91 m değerinden sıkı), aralık 25 ft = 7,62 m;
  orta 30–50 ft → şerit 5,1 ft = 1,55 m, aralık 35 ft = 10,67 m (konut sokağı); büyük > 50 ft → şerit 10 ft = 3,05 m, aralık 45 ft = 13,72 m.
- **`water_need`:** MBG "Dry to medium" → low, "Medium" → medium, "Medium to wet"/"Wet" → high. NCSU'da su alanı yoktur;
  metinden eşlenir: "drought tolerant"/"dry side" → low, "moist" + "moderately drought tolerant" → medium, "moisture loving / evenly moist" → high.
- **`light`:** "Full sun" → sun, "Part shade/Partial shade" → part.
- **`maintenance`:** kaynaktaki değer; iki değer verilmişse yüksek olanı.
- **`native_tr`:** POWO "Native to" listesinde Türkiye varsa veya MBG/NCSU doğal yayılışında Türkiye/Asia Minor geçiyorsa `yes`;
  doğal yayılışı yalnız Batı Avrupa ise `no`.
- **`invasive_risk`:** Türkiye'de doğal olan tür için `no` (yerli tür istilacı yabancı tür sayılmaz); doğal olmayan ve
  Türkiye için istilacılık kaynağı bulunamayan tür `unknown`.
- **Müdahale minimumları prototip parametresidir, mevzuat iddiası değildir.** `needs_permission` yalnız araç alanı dönüşümü
  içindir (senaryo motoru `allow_vehicle_conversion` ile bağlar); bu sekiz müdahalenin hiçbiri tek başına araç alanı dönüşümü
  olmadığı için `false`, belediye/mülk sahibi onayı `requires[]` içinde koşul olarak yazılıdır.

## Meyve ağaçları ve sebzeler (12 Ara 2026)
- **`edible`:** kaynak sayfası yenilebilir meyve/kabuklu yemiş/sebze diyorsa `yes`; diğer kayıtlarda `unknown`. `yes` olan ağaçlar
  ve `vegetable` türü yalnız kullanıcı arazide "Meyveli ağaç" veya "Tarım" seçtiğinde önerilir; sokak (koridor) ve süs bitkisi
  hesaplarında kullanılmaz.
- **`greenhouse`:** NMSU CR-556 serada yetiştirilen sebze olarak adlandırıyorsa `yes`; fasulye kaynakta geçmediği için `unknown`.
- **Sebzeler (`vegetable`):** tek yıllıktır; `min_temp_c` `null` bırakılır (kış dayanımı anlamsız, ekim zamanı don tarihine göre).
  `mature_width_m` NCSU genişlik aralığının üst değeri; `spacing_m` NCSU dikim aralığının üst değeri (domates 24 inç, baş marul 10 inç),
  aralık verilmeyen veya çok geniş verilen türde `null`.
- **`allergen_note`:** NCSU zehirlilik notu veya kaynaktaki sağlık/yetiştirme uyarısı (ör. cevizin juglon salgısı), Türkçe özet.

## Tozlayıcı (13 Ara 2026)
- **`pollinator`:** bitkinin kaynak sayfasındaki (MBG veya NCSU) "Attracts" satırı arı (Bees), kelebek (Butterflies) veya tozlayıcı
  (Pollinators) sayıyorsa `yes`, kaynak `sources[]` içinde `field: "pollinator"` ile; satır yoksa veya bunları saymıyorsa `unknown`
  ("çekmez" anlamına gelmez). Sebzelerin sayfaları okunmadı, `unknown`. TODO(kaynak). Ekolojik karne bu alanı kullanır.

## Bilinmeyenler (null)
- Ağaç dışı bitkilerin `min_strip_width_m` değeri: kaynak bulunamadı. Koridor modunda kaynaklı genişlikle sığan bitki
  yoksa motor bu bitkilerden birini (önce yer örtücü) "genişliği doğrulanmamış koşullu aday" olarak seçer; ağaç asla zorlanmaz. TODO(kaynak)
- Ağaç dışı bitkilerin `spacing_m` değeri (damkoruğu hariç, 30 cm): kaynak bulunamadı; adet hesaplanmaz. TODO(kaynak)
- `planting`, `permeable_paving`, `rain_garden`, `shade_structure` için en az alan/genişlik: kaynak bulunamadı. TODO(kaynak)
- Yönetmelik Ek-2 Tablo-1 (yol tipine göre kaldırım genişlikleri) metin olarak okunamadı; kullanılmadı. TODO(kaynak)
- Kaynaklar ABD ve uluslararası referanslardır; Türkiye kentsel mikroklimasına özgü değerler (ör. İBB peyzaj şartnamesi) eklenmeli.
