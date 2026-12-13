# P3 · Hesap çekirdeği ve veri — Geliştirme raporu

Bu dosya, bu parçada **yapılmış** geliştirmelerin kalıcı kaydıdır. Her tamamlanan görev veya birleşen PR için en üste
(Kayıtlar başlığının hemen altına) yeni bir kayıt eklenir. AI ajanı kullanıldıysa kaydı ajan yazar, insan kontrol eder.
Planlanan işler burada değil `TASKS.md` içindedir.

## Kayıt şablonu

```markdown
### GG Ara SS:DD · C? · kısa başlık
- **Yapan:** kişi adı (+ kullanılan ajan/araç)
- **PR / branch:** #.. / p3/c?-...
- **Ne yapıldı:** 1–3 cümle
- **Değişen dosyalar:** ...
- **Testler:** eklenen testler ve sonuç (ör. 12/12 geçti)
- **Elle doğrulama:** denenen adımlar
- **Sözleşme etkisi:** yok | S? değişti (CONTRACT_VERSION ..)
- **Varsayımlar / bilinmeyenler:** ...
- **Açık işler / riskler:** ...
```

## Kayıtlar

### 13 Ara 11:00 · Şehir karnesi 2053 (şehir durumu + 2053 önerileri)
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-rp6dxb`.
- **Ne yapıldı:** Seçilen il için açık verilerle (Climate TRACE emisyon, CAMS hava kalitesi, ERA5 iklim, CMIP6 projeksiyon) gösterge kartı ve kapalı eylem listesinden seçilen, kurallarla denetlenen 2053 yol haritası. Sayılar `shared/src/cityReport.ts` içinde hesaplanır; AI yalnız metin yazar ve listeden eylem seçer.
- **Değişen dosyalar:** `shared/src/cityReport.ts`, `server/src/{routes/cities.ts,services/cityData.ts,services/ai/cityPlan.ts,services/warmCities*.ts,app.ts}`, `server/data/cities/*.json`, `client/src/city/*`, `client/src/App.tsx`, `client/src/api.ts`, `docs/api.md`, `docs/veri-kaynaklari-turkiye.md`.
- **Testler:** `shared` cityReport (14), `server` cities (7), `client` cityReport (6); tüm `npm test` ve `npm run build` yeşil.
- **Elle doğrulama:** İlk ekranda "Şehir karnesi 2053" → İstanbul → "2053 önerilerini hazırla" (anahtarsız: etiketli kural planı).
- **Sözleşme etkisi:** S3'e üç yeni uç nokta eklendi (geriye uyumlu); S1/S2 değişmedi.
- **Varsayımlar / bilinmeyenler:** Climate TRACE varlık toplamı resmî il envanteri değildir. İl sınırı GADM (ticari olmayan kullanım).
- **Açık işler / riskler:** Open-Meteo verisi önbellekte eksikse ilgili kartlar "bilinmiyor" görünür; `npm run warm:cities -w server -- all` ile doldurulur.

### 13 Ara 11:15 · Ek · Maliyet isteğe bağlı, "tahmini doldur" düğmesi
- **Yapan:** Bekir (+ Claude Code), `claude/maliyet-tahmin-*`.
- **Ne yapıldı:** Maliyet hesabı kapalı gelir, "Maliyet hesabını göster" ile açılır. "Boş fiyatları genel verilerle tahmini doldur" düğmesi fiyatı olmayan kalemleri `ESTIMATE_PRICES` ile doldurur; her satır "Tahmin" etiketli, kaynak linkli ve uyarılı. Kaynaklar: İller Bankası 43.695.1011 (fidan dikimi, 2024) ve 43.695.1001 (çim ve çiçek ekimi, 2024), ÇŞB 15.435.1004 (beton parke, Aralık 2025), İSKİ konut su bedeli (Kasım 2026). Yağmur bahçesi ve kent tarımı için genel veri yok, boş kalır.
- **Testler:** shared +2, client +2; `npm test` ve `npm run build` yeşil.
- **Açık işler / riskler:** tahminler en yakın resmi iş kalemi; parke ve çim ekimi alt sınırdır, 2024 fiyatları güncel değildir (ekranda yazılı).

### 13 Ara 10:55 · Ek · Geniş sokaklara bisiklet yolu önerisi
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-zgj9at`.
- **Ne yapıldı:** `shared/src/bikeLane.ts` eklendi. Bisiklet Yolları Yönetmeliği'ne (RG 12.12.2019, sayı 30976) göre
  sokak yeterince genişse iki yana 1,3 m tek yönlü ayrılmış bisiklet yolu ve taşıt yolundan 60 cm (yol boyu parkta
  100 cm) emniyet şeridi önerilir; dar sokakta neden önerilmediği yazılır. Sonuç şematik plana, kesite, "Bu sokağa özel
  tasarım" tablosuna, alternatif karşılaştırmasına (seçenekten bağımsız satır) ve tasarım kararlarına (yeni 7. soru) yansır.
- **Değişen dosyalar:** shared `bikeLane.ts`, `streetPlan.ts`, `streetDesign.ts`, `alternatives.ts`, `designDecisions.ts`,
  `index.ts`; client `StreetPlanSvg.tsx`, `StreetPlanSymbols.tsx`, `CrossSection.tsx`, `AlternativeCompare.tsx`, `styles.css`.
- **Testler:** `bikeLane.test.ts` (10 test), `streetPlanConsistency.test.tsx` (+2). shared 286, server 254, client 222 geçti; build yeşil.
- **Elle doğrulama:** 20 m ve 12 m yol genişlikli sokak için plan, kesit ve tasarım tablosu render edilip görüldü.
- **Sözleşme etkisi:** yok (yalnız yeni dışa aktarımlar; `StreetPlan.bike_note`, `AlternativeComparison.bike` ek alan).
- **Varsayımlar / bilinmeyenler:** Yönetmelik yol genişliği eşiği vermiyor; eşik geometriktir: iki kaldırım (ağaç
  şeritli yönetmelik kaldırımı) + iki bisiklet yolu + emniyet + en az 6 m taşıt yolu. 6 m prototip parametresidir,
  mevzuat değildir (TODO(kaynak)). Hız sınırı 50 km/sa varsayıldı. Çift yönlü ayrılmış yol genişliği çıkarılmadı.
- **Açık işler / riskler:** Hız ve park bilgisi kullanıcıdan alınmıyor; paylaşımlı yol / bisiklet şeridi seçenekleri yok.

### 13 Ara 10:45 · Ek · Maliyet ve ilk 3 yıl bakım takvimi
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-l1ybqx`.
- **Ne yapıldı:** `costPlan.ts`: sokak/arsa tasarımının adetlerinden (streetPlan, defaultLotTree, önerilen seçenek) yaklaşık maliyet satırları ve ilk 3 yılın sulama/budama takvimi. Fidan birim fiyatı OGM Elazığ OBM 2026 fidan satış kataloğu No:43 (686 ₺ + KDV); diğer birim fiyatlar `null` + `TODO(kaynak)`, kullanıcı ekranda girer. Takvim Fremont belediyesi, UMN, CSU ve Illinois rehberlerinden.
- **Değişen dosyalar:** `shared/src/costPlan.ts`, `shared/src/index.ts`, `shared/src/__tests__/costPlan.test.ts`; arayüz: `client/src/results/CostCarePlan.tsx`, `client/src/ResultsStep.tsx`, `client/src/styles.css`, `client/src/__tests__/costCare.test.tsx`.
- **Testler:** shared 8, client 3 yeni test; `npm test` ve `npm run build` yeşil.
- **Elle doğrulama:** sokak ve arsa (ağaçlandırma) sonucunda masaüstü, mobil ve yazdırma görünümü.
- **Sözleşme etkisi:** yok (S2'ye yeni dışa aktarım eklendi, imza değişmedi).
- **Varsayımlar / bilinmeyenler:** OGM kataloğunda tür adları görsel; No:43 tür adıyla değil özellikleriyle (saksılı, 2,00–2,50 m, yol ağacı) tanımlandı ve tüm süs ağaçları için temsilî fiyat olarak kullanıldı. Meyve ağacına uygulanmaz.
- **Açık işler / riskler:** dikim işçiliği, m² bitkilendirme, yağmur bahçesi, geçirgen kaplama ve su tarifesi için kaynaklı fiyat yok (ÇŞB/OGM 2026 birim fiyat PDF'i okunamadı).

### 13 Ara 10:35 · Özellik · Ekolojik karne (gölge, karbon, yağmur suyu, tozlaşma)
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-am9l35`.
- **Ne yapıldı:** `ecoCard(analysis)` sokak ve arsa tasarımı için dört satırlık karne üretir: olgun taç gölgesi (katalog taç genişliği + plan/ızgara ağaç yerleri, 3-30-300 %30 hedefiyle kıyas), karbon (taç alanı × Nowak vd. 2013 ABD kent katsayıları, "tahmin"), yağmur suyu (ERA5 yıllık yağış × yeşil/geçirgen alan, üst sınır) ve tozlaşma (katalogdaki yeni kaynaklı `pollinator` alanı). Sonuç ekranına `EcoCard` kartı eklendi.
- **Değişen dosyalar:** `shared/src/ecoCard.ts`, `shared/src/schemas.ts` (ek alan `pollinator`, varsayılan `unknown`), `shared/src/index.ts`, `server/data/catalog/plants.json` + `README.md`, `client/src/results/EcoCard.tsx` + `ecoCard.css`, `client/src/ResultsStep.tsx` (tek satır), testler.
- **Testler:** shared `ecoCard.test.ts` (9), client `ecoCard.test.tsx` (2); tüm testler ve build yeşil.
- **Sözleşme etkisi:** S1'e geriye uyumlu ek alan (`pollinator`, varsayılanlı); CONTRACT_VERSION değişmedi.
- **Varsayımlar / bilinmeyenler:** karbon katsayıları ABD kent ortalaması, Türkiye için doğrulanmadı; yağmur değeri buharlaşma/akış düşülmemiş üst sınır; kaynak sayfasında "Attracts" bilgisi olmayan bitki `unknown` (çekmez demek değil). Sebzeler için tozlayıcı kaynağı okunmadı, TODO(kaynak).

### 13 Ara 04:50 · Katalog · Türkiye aday türleri ve açık coğrafi veri kaynakları
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-j3rm0i`.
- **Ne yapıldı:** Türkiye'ye uygun 11 aday tür (saçlı meşe, gürgen, sedir, kızılağaç, Türk fındığı, zeytin, incir, nar, defne, biberiye, mercanköşk) NCSU/POWO/EUFORGEN/USU kaynaklarından okunup mevcut dönüştürme kurallarıyla `server/data/catalog/candidates/plants-tr.json` dosyasına yazıldı. Dosya sunucu tarafından **yüklenmez**; canlı katalogla birlikte aynı `validateCatalog` testinden geçer. Türkiye geneli açık coğrafi veri kaynak kataloğu `docs/veri-kaynaklari-turkiye.md` olarak eklendi (ham veri yok).
- **Değişen dosyalar:** `server/data/catalog/candidates/plants-tr.json`, `server/data/catalog/candidates/README.md`, `shared/src/__tests__/catalogCandidates.test.ts`, `docs/veri-kaynaklari-turkiye.md`.
- **Testler:** yeni 4 test; tüm repo shared 259, server 168, client 128 geçti; build yeşil.
- **Sözleşme etkisi:** yok (şema aynı, canlı katalog değişmedi).
- **Varsayımlar / bilinmeyenler:** değerler insan incelemesi bekliyor; bilinmeyenler `null`/`unknown` ve `TODO(kaynak)` (candidates/README.md).
- **Açık işler / riskler:** canlıya almak için `docs/plan.md` 12–20 kayıt sınırının artırılması gerekir; CORINE 2018 ve GLO-30 için Türkiye kapsamı doğrulanmalı; EOX 2018+ mozaiği CC BY-NC-SA.

### 13 Ara 05:00 · Denetim 3 düzeltmeleri (P3 tarafı)
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-80djbf`.
- **Ne yapıldı:** Arazi taraması notundaki "Toprak verisi yok" cümlesi, gösterilen toprak kartıyla çelişiyordu; not artık parça sınıfının topraksız belirlendiğini ve toprak bilgisinin bölge geneli model tahmini olduğunu söylüyor. `EarthFactsRequestSchema` / `EarthFactsResultSchema` (yalnız NDVI ve toprak) ve `DemoSummarySchema` (demo listesi) eklendi.
- **Değişen dosyalar:** `shared/src/landScan.ts`, `shared/src/satellite.ts`, `shared/src/schemas.ts`.
- **Testler:** shared 255/255 (şemalar sunucu ve arayüz testlerinde kullanılıyor).
- **Sözleşme etkisi:** S3'e iki yeni uç için şema eklendi (`POST /api/satellite/earth`, `GET /api/demo`); mevcut şemalar değişmedi.
- **Varsayımlar:** yok. **Açık işler:** yok.

### 13 Ara 03:40 · Ek iş · Sokak planı denetim bulguları (P3)
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-6t0hka`.
- **Ne yapıldı:** (1) `streetPlan` yol bandı artık binadan binaya genişliği taşıt yolu diye göstermiyor; taşıt yolu yalnız iki kaldırım çıkarılabiliyorsa "yaklaşık" yazılıyor, sığmıyorsa söyleniyor. (2) `treeClearanceM`: ağaç merkezi engelden ve sokak ucundan en az yarım çukur (0,5 m) uzakta; plan, senaryo motoru, tasarım tablosu ve kararlar aynı payı kullanıyor. (3) `streetFactsFromMap` tek orta noktaya en yakın yolu değil, çizgi boyunca 3 noktada ortalama en yakın ve yönü ≤35° uyan yolu seçiyor; uyan yol yoksa "bilinmiyor".
- **Testler:** `streetDesign.test.ts` (+5), `roadWidth.test.ts` (+2); shared 253/253.
- **Sözleşme etkisi:** yok (imza değişmedi; `treeClearanceM` ve `STREET_MATCH_*` sabitleri eklendi).
- **Açık işler / riskler:** `end_clearance_m` 0,5'ten küçük verilirse ağaç sayısı azalabilir (arayüz bu değeri değiştirmiyor, varsayılan 1 m).

### 13 Ara 01:30 · Ek iş · Kanıt denetimi, NDVI ve toprak çekirdeği
- **Yapan:** Bekir (+ Claude Code), `claude/project-thread-sq91j7`.
- **Ne yapıldı:** `grounding.ts` (fotoğraf/öneri kanıt denetimi, bitki adı denetimi), `ndvi.ts` (USGS sınıf sınırları, NDVI–yorum çelişki denetimi), `soil.ts` (SoilGrids özeti, USDA doku üçgeni, USDA pH sınıfları). `AiAdviceSchema` önerileri artık `{ text, basis }`; `AdviceSchema.recommendations_basis` ve `SatelliteResultSchema.ndvi/soil/checks_tr` isteğe bağlı eklendi.
- **Testler:** `earthData.test.ts`, `grounding.test.ts` (14 yeni); shared 246/246.
- **Sözleşme etkisi:** S1 ekleme (isteğe bağlı alanlar), `CONTRACT_VERSION` değişmedi. AI öneri yanıt şeması (S4 içi) değişti.
- **Varsayımlar:** NDVI eşikleri USGS'den; doku ve pH sınıfları USDA NRCS'ten. Bitki adı listesi kataloğun dışında sık önerilen türleri kapsar, tam değildir.

### 12 Ara 00:09 · Arazi taraması: yapılaşmış parça eşiği
- **Yapan:** Bekir (+ Claude Code)
- **PR/branch:** claude/project-thread-80djbf
- **Ne yapıldı:** `BUILT_LIMIT_SHARE = 0.3` (prototip parametresi): bir hücrenin en az yüzde 30'u yapılaşmışsa tarım veya ağaçlandırmaya uygun sayılmaz; gerekçe ve "Boş arazi yeşillendirme" yönlendirmesi yazılır. Eşik "Veri kaynakları ve eşikler" tablosunda.
- **Değişen dosyalar:** shared/src/landScan.ts, shared/src/__tests__/landScan.test.ts
- **Testler:** landScan.test.ts (+2 beklenti); shared 232/232
- **Elle doğrulama:** Tarama akışı, taklit OSM ve yükseklik verisiyle
- **Sözleşme etkisi:** yok
- **Varsayımlar:** Eşik prototip parametresidir, mevzuat değildir.
- **Açık işler:** —

### 12 Ara 23:40 · Ek iş · Uygun arazi taraması çekirdeği
- **Yapan:** Bekir (+ Claude Code)
- **PR/branch:** claude/project-thread-gd4qkj
- **Ne yapıldı:** `shared/src/landScan.ts`: ızgara, OSM etiket sınıflaması, suya uzaklık, hücre eğimi, örnek noktalarla arazi örtüsü payı, sınıflama ve Türkçe gerekçeler. Eşikler kaynaklı (KTÜ arazi kabiliyeti %12, UNEP-WCMC kuraklık indisi 0,65 / 0,20, FAO HWSD eğim sınıfı %45) ya da "prototip parametresi" etiketli (su 500 m, arama 1,5 km, çoğunluk payı 0,5).
- **Değişen dosyalar:** shared/src/landScan.ts (yeni), index.ts (export), __tests__/landScan.test.ts
- **Testler:** landScan.test.ts (+20); shared 225/225
- **Sözleşme etkisi:** S1/S2 geriye uyumlu ekleme (yeni şemalar ve `scanLand`); CONTRACT_VERSION değişmedi
- **Varsayımlar / bilinmeyenler:** Toprak verisi yok; eğim hücre merkezleri arasından (hücre boyu 50–200 m) hesaplanır. Geometri hız için yerel düzlem yaklaşımıyla (Turf yerine) yapıldı; 2 km ölçeğinde hata ihmal edilebilir.
### 12 Ara 23:14 · Uydu görüntüsüyle arazi kontrolü (şema ve çerçeve)
- **Yapan:** Bekir (+ Claude Code)
- **PR/branch:** claude/project-thread-80djbf
- **Ne yapıldı:** Yeni `satellite.ts`: çizilen alanın Web Mercator görüntü penceresi (en az 300 m, kare, ortalı), tek WMS GetMap adresi (EOX Sentinel-2 cloudless 2024), 10 m çözünürlüğe göre görüntü ayrıntısı (düşük/orta), yapay zekâ okuma şeması (arazi örtüsü, kullanıcı bilgileriyle uyum, güven low/medium/high; sayısal alan yok, rakam içeren yanıt reddedilir) ve istek/yanıt şemaları.
- **Değişen dosyalar:** shared/src/satellite.ts (yeni), shared/src/index.ts, shared/src/__tests__/satellite.test.ts
- **Testler:** satellite.test.ts (6); shared 211/211
- **Elle doğrulama:** Arazi akışında uydu kontrolü (EOX test ortamında taklit edildi)
- **Sözleşme etkisi:** Analysis şeması değişmedi; yeni bağımsız şemalar ve yeni uç nokta (`POST /api/satellite`) eklendi.
- **Varsayımlar:** Lisans CC BY-NC-SA 4.0 (ticari olmayan kullanım), atıf her görüntünün altında.
- **Açık işler:** Ticari kullanımda EOX lisansı gerekir.

### 12 Ara 22:39 · Son kullanıcı testi düzeltmeleri (hesap çekirdeği)
- **Yapan:** Bekir (+ Claude Code)
- **PR/branch:** claude/project-thread-80djbf
- **Ne yapıldı:** Yeni `lotPlan.ts`: çizilen alana kare düzende kaç ağacın sığdığı (katalog dikim aralığı, kenardan ve dokunulmayacak yerlerden yarım aralık) ve şematik yerleşim. `lotDesign` ile boş araziye özel tasarım satırları (fotoğraf gözlemleri dahil). `recommendedScenario`: kararlar, tablo, karşılaştırma ve plan aynı önerilen seçeneği kullanır. `wideningOption`: dar kaldırım için genişletme önerisi (hedef genişlik, sığan ağaç, taşıt yolunda kalan genişlik); adaylar 1 m şerit için yeniden değerlendirilir. Tekrarlanan karar ayrıntıları azaltıldı.
- **Değişen dosyalar:** shared/src/lotPlan.ts (yeni), streetDesign.ts, streetPlan.ts, designDecisions.ts, alternatives.ts, scenarios.ts, index.ts, testler
- **Testler:** lotPlan.test.ts (4), streetDesign.test.ts (genişletme, tek sayı seti, dar şeritte elenmiş aday); shared 205/205
- **Elle doğrulama:** 175 m² ve 7.781 m² arazi, dar kaldırımlı sokak; masaüstü ve iPhone 13 ekran görüntüleri
- **Sözleşme etkisi:** yok (şema değişmedi)
- **Varsayımlar:** Kare dikim düzeni prototip varsayımıdır; dikim aralığı katalog kaynağındandır.
- **Açık işler:** Tarla ekimi için aralık kaynağı yok (TODO(kaynak)).

### 12 Ara 22:05 · Sonuç · Sokağa özel tasarım, alternatif karşılaştırması, şematik plan
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** #12 / claude/project-thread-80djbf
- **Ne yapıldı:** Fotoğraf gözlemleri (`photoFacts`, yalnız canlı analiz) senaryo motoruna bağlandı: geçirimsiz zemin dengeli seçenekte şeridi ağaç çukurları (yönetmelik md. 10, en az 1 m) ve aralarında su geçiren kaplamaya böler; yaya engelleri ve işaretlenmemiş mevcut ağaçlar koşul olur; kurak iklimde (kuraklık indeksi < 0,5) şeride sığanlardan su ihtiyacı düşük bitki seçilir. Her etki senaryoda `evidence_links` olarak kayıtlı. `streetDesign` "Mevcut durum → Önerilen dönüşüm → Amaç" tablosunu, `compareAlternatives` altı ölçütlü karşılaştırmayı (en az ölçütte sonda kalan = en dengeli, optimum iddiası yok), `streetPlan` kuş bakışı plan yerleşimini (`plantingPositions`) üretir.
- **Değişen dosyalar:** shared/src/photoFacts.ts, streetDesign.ts, alternatives.ts, streetPlan.ts, scenarios.ts, geometry.ts, schemas.ts, sidewalkStandard.ts, designDecisions.ts, index.ts, testler
- **Testler:** streetDesign.test.ts (12), scenarios.test.ts (+5); iki eski beklentiye yeni `plant_id` alanı eklendi; shared 199/199
- **Elle doğrulama:** Playwright: haritadan genişlik, yazılan 4,5 m kaldırım, ölçüsüz sokak
- **Sözleşme etkisi:** S2'ye geriye uyumlu, isteğe bağlı alanlar: `ScenarioInput.photo_facts`, `Scenario.evidence_links`, `Allocation.plant_id`
- **Varsayımlar / bilinmeyenler:** Su tüketimi ölçütü katalog su ihtiyacı (düşük/orta/yüksek) × bitkili alan göreli endeksidir, litre değildir. Bakım ihtiyacı için kaynaklı veri yok (`TODO(kaynak)`); uygulanabilirlik yalnız saha koşulu sayısıyla karşılaştırılır. Deneme (mock) fotoğrafı hesaba katılmaz.
- **Açık işler / riskler:** Gerçek Gemini yanıtıyla uçtan uca deneme bu ortamda yapılamadı (dış servis kapalı); yol birim testleriyle doğrulandı.

### 12 Ara 21:44 · Katalog · Ağaç dikim bilgileri
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** #11 / claude/project-thread-80djbf
- **Ne yapıldı:** Ağaç kayıtlarına kaynaklı `planting_height_m` (standart sokak fidanı boyu, Oakland sokak ağacı şartnamesi: 15 galon, 8–10 ft) ve `growth_rate` (USU TreeBrowser) eklendi. `treeFacts` dikim aralığı, fidan boyu ve yıllık boy uzamasını (USU tanımı: orta = yılda 12–24 inç, ilk 10 yıl ortalaması) kaynak bağlantısıyla verir; kaynağı olmayan değer boş kalır.
- **Değişen dosyalar:** shared/src/treeFacts.ts, schemas.ts, index.ts, server/data/catalog/plants.json, testler
- **Testler:** treeFacts.test.ts (2), catalog.test.ts kaynak kontrolü genişletildi; shared 184/184
- **Elle doğrulama:** Playwright sonuç ekranı
- **Sözleşme etkisi:** S1'e geriye uyumlu iki alan (varsayılan null)
- **Varsayımlar / bilinmeyenler:** Yıllık büyüme yalnız USU'da bulunan türler için (ova akçaağacı, gümüşi ıhlamur, kiraz). Erguvan, çitlembik, doğu çınarı, ceviz için kaynak bulunamadı: `TODO(kaynak)`. Meyve ağaçlarının fidan boyu için kaynak yok. Kaynaklar ABD standartları; Türkiye belediye şartnamesi bulunamadı. NC State bazı türlerde farklı büyüme sınıfı veriyor (ör. ova akçaağacı "yavaş").
- **Açık işler / riskler:** Türk fidan standardı (TS) bulunursa değerler onunla değiştirilmeli.

### 12 Ara 21:37 · Sonuç · Tasarım kararları
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** #10 / claude/project-thread-80djbf
- **Ne yapıldı:** `designDecisions` sokak analizi için altı soruyu (hangi taraf, kaç m² yeşil, kaç ağaç, mevcut ağaçların korunması, öncelik, fotoğrafın etkisi) ölçü, harita, fotoğraf, katalog ve yönetmelik verisinden cevaplar. Her cevap kaynağını ve durumunu (hesaplandı / kısmen / veri eksik) taşır; eksikte hangi girdinin cevabı tamamlayacağını söyler.
- **Değişen dosyalar:** shared/src/designDecisions.ts, shared/src/index.ts, testler
- **Testler:** designDecisions.test.ts (6); shared 182/182
- **Elle doğrulama:** Playwright: ölçüsüz, dar kaldırımlı ve fotoğraflı sokak
- **Sözleşme etkisi:** yok (yeni fonksiyon, şema değişmedi)
- **Varsayımlar / bilinmeyenler:** Taraf önerisi güneş yönü kuralıdır (sokak doğrultusundan), ölçü değildir; ekranda "Kısmen" ve kaynağıyla gösterilir. Ağaç sayısı katalogdaki kaynaklı dikim aralığından.
- **Açık işler / riskler:** İki kaldırım ayrı ölçülmediği için taraf seçimi genişliğe göre yapılamıyor.

### 12 Ara 21:12 · Kaldırım · Haritadan ve fotoğraftan genişlik
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** #9 / claude/project-thread-80djbf
- **Ne yapıldı:** `estimateRoadWidth` OSM bina izlerinden binadan binaya yol genişliğini, `streetFactsFromMap` sokağın etiketlerinden taşıt yolu ve kaldırım genişliğini bulur. Ölçü motoru haritadan tahmini (`map`) ve fotoğraf tahminini (`ai_observation`) etiketli aday olarak kullanır; elle girilen değer hep kazanır. AI şemasına isteğe bağlı `width_estimates` eklendi (Bekir'in kararı; AGENTS.md §5.3'e istisna yazıldı).
- **Değişen dosyalar:** shared/src/roadWidth.ts, aiSchema.ts, schemas.ts, measurements.ts, advice.ts, testler, AGENTS.md, docs/api.md
- **Testler:** roadWidth.test.ts (10), aiSchema ve advice testlerine ekler; shared 176/176
- **Elle doğrulama:** Playwright ile çizim adımı (harita yanıtı taklit edildi)
- **Sözleşme etkisi:** S1'e geriye uyumlu ekler (`width_estimates`, `estimated_road_section`, `map_sidewalk`, `photo_widths`); CONTRACT_VERSION değişmedi
- **Varsayımlar / bilinmeyenler:** Bina önündeki bahçeler yol genişliğine dahil olur; ekranda yazıyor.
- **Açık işler / riskler:** Gerçek Overpass yanıtıyla bu ortamda denenemedi (host engelli).

### 12 Ara 20:56 · Kaldırım · Sokak türü tahmini, tablo kaynağı ve sokak yorumu
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** #8 / claude/project-thread-80djbf
- **Ne yapıldı:** Bölge tablosunun kaynağı dürüstçe yazıldı (konut satırı yönetmeliğin yayımlanan en az değerleriyle aynı; diğer satırlar TS 12576'ya göre düzenlenmiş tablodan, `TODO(kaynak)`). `guessStreetUse` haritadaki OSM etiketinden sokak bölgesini tahmin eder, bulamazsa null döner. `advice.ts`: sokak yorumu için olgular, rakamsız AI şeması ve etiketli kural özeti.
- **Değişen dosyalar:** shared/src/sidewalkStandard.ts, shared/src/advice.ts, shared/src/index.ts, testler, docs/api.md
- **Testler:** advice.test.ts (5), sidewalkStandard.test.ts (+2); shared 164/164
- **Elle doğrulama:** Playwright ile tahminli ve tahminsiz sokak akışı
- **Sözleşme etkisi:** S1'e ek: yeni `AiAdviceSchema` (yalnız metin), mevcut şemalar değişmedi
- **Varsayımlar / bilinmeyenler:** Resmî Gazete eki bu ortamdan indirilemedi; konut dışı satırlar resmî ekle karşılaştırılmadı.
- **Açık işler / riskler:** Ek-2 tablosu elle kontrol edilip `VERIFIED_STREET_USES` genişletilmeli.


### 12 Ara · Ek · Kaldırım yönetmeliği kontrolü
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** #7 / claude/project-thread-80djbf
- **Ne yapıldı:** `sidewalkStandard.ts`: Yaya Yolları ve Kaldırımların Tasarım Kuralları Hakkında Yönetmelik (RG 7.11.2023, 32362) Ek-2 Tablo-1 asgari bant genişlikleri (bölge kullanımı × yol ≤30/>30 m), md. 5(4) dar yol istisnası, md. 8(2)/10(2) 1 m ağaç şeridi. `assessSidewalk` en az genişlik, tekerlekli sandalye (1,5 m) ve bitkilendirme (ağaç / alçak bitki / yok) kararını sade gerekçeyle verir; `regulationParams` motorun yürüme ve bina önü payını yönetmelikten alır. Şemaya geriye uyumlu eklemeler: `SiteGeometry.road_sections?`, `road_width` ölçümü (yalnız çizilince), `DesignParams.street_use` (varsayılan residential).
- **Testler:** sidewalkStandard.test.ts (9); shared 157/157
- **Sözleşme etkisi:** S1'e yalnız alan eklendi (geriye uyumlu, CONTRACT_VERSION aynı); docs/plan.md güncel.
- **Açık işler / riskler:** TODO(kaynak): Tablo-1 değerleri tabloyu aktaran ICCAUA makalesinden alındı; resmî ek PDF'iyle karşılaştırılmalı (bu ortamdan resmigazete.gov.tr erişilemedi).

### 12 Ara · Ek · siteSuitability
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** #5 / claude/project-thread-80djbf
- **Ne yapıldı:** `siteSuitability(measurements, climate, plants)` eklendi: çizim yoksa karar yok; kullanılabilir alan yoksa veya PROTOTYPE_MIN_AREA_M2 altındaysa uygun değil; iklim tüm bitkilerini dışlayan seçenek kapanır (sera iklimden etkilenmez); hiçbir seçenek kalmazsa uygun değil. Gerekçeler sade Türkçe.
- **Değişen dosyalar:** shared/src/suitability.ts (yeni), shared/src/index.ts
- **Testler:** suitability.test.ts (5); shared 148/148
- **Sözleşme etkisi:** yok (yalnız yeni dışa aktarım)
- **Açık işler / riskler:** En küçük alan bir prototip parametresidir, mevzuat değildir.

### 12 Ara 19:30 · Arazi için ağaç / tarım kullanım senaryosu
- **Yapan:** Claude Code (Bekir'in isteğiyle)
- **PR / branch:** claude/project-thread-80djbf
- **Ne yapıldı:** DesignParams'a `land_use` (trees | agriculture) ve `tree_kind` (fruit | non_fruit) eklendi (varsayılan null, geriye uyumlu). Çokgende land_use seçiliyse motor tek senaryo üretir: aday alanın tamamı `tree_planting` veya `urban_agriculture`'a ayrılır; adet, verim, karbon üretilmez. Meyveli ağaç ve tarım ürünü için katalogda kaynak olmadığı koşul olarak yazılır. Katalogda `urban_agriculture` müdahalesi eklendi (sayısal değer null; `requires` EPA Brownfields and Urban Agriculture rehberine dayanır).
- **Değişen dosyalar:** shared/src/schemas.ts, shared/src/scenarios.ts, server/data/catalog/interventions.json, testler
- **Testler:** 6 yeni senaryo testi + şema testi; shared 139/139
- **Sözleşme etkisi:** S1 geriye uyumlu genişleme (CONTRACT_VERSION değişmedi)
- **Varsayımlar / bilinmeyenler:** Alan içi ağaç aralığı kaynaksız olduğu için adet hesaplanmadı. TODO(kaynak)
- **Ek (aynı PR):** Kaynaklı meyve ağaçları (ceviz, kiraz) ve sebzeler (domates, fasulye, marul, salatalık, biber) eklendi; `edible`, `greenhouse` alanları ve `params.farming` (sera / açık tarım). Kaynaklar NCSU, POWO, NMSU. "Koşullu" ifadeleri sade Türkçeye çevrildi.
- **Açık işler / riskler:** Türkiye'ye özgü kaynaklar (ör. Tarım ve Orman Bakanlığı) ile güçlendirilmeli.

### 12 Ara 18:15 · C7 düzeltme · Senaryo simülasyonu bulguları
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** claude/project-thread-e4cd7j
- **Ne yapıldı:** Ölçüm çelişkisi artık senaryoyu geçersiz yapmıyor: ölçüm önceliğine göre saha ölçüsü kullanılır, her senaryoya Türkçe "Ölçüm çelişkisi" koşulu yazılır (16:55 kaydındaki (b) maddesinin yerine geçer). Saha **alanı** çizimin 2 katından fazla farklıysa ölçüm aşamasında giriş hatası olarak reddedilir (`GROSS_MISMATCH_RATIO`, prototip parametresi; genişlikler muaf). Çokgen yağmur bahçesi, elenmemiş ve ıslak zemine dayanıklı (su ihtiyacı yüksek) bitki yoksa 0'a çekilir. Katalogda `min_area_m2` null ise `PROTOTYPE_MIN_AREA_M2 = 5` m² kullanılır ve varsayımlarda "prototip parametresi" olarak yazılır (TODO(kaynak)). Kullanıcı metinleri ham kimlik yerine Türkçe ölçüm, yöntem ve müdahale adı kullanır. 20 m üstü kaldırım ve 2 km üstü koridor için uyarı (engellemez).
- **Değişen dosyalar:** `shared/src/scenarios.ts`, `shared/src/measurements.ts`, testler.
- **Testler:** 6 yeni test; shared 132/132.
- **Sözleşme etkisi:** yok (imza ve şema aynı; yalnız davranış ve metin).
- **Varsayımlar / bilinmeyenler:** 5 m², 2 kat, 20 m ve 2 km kaynaklı değil, prototip eşikleridir.
### 12 Ara 16:55 · C7 düzeltme · Uçtan uca incelemede bulunan senaryo hataları
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** PR açılmadı / p3/fix-senaryo
- **Ne yapıldı:** (a) Dar koridorda kaynaklı genişlikle sığan bitki yoksa, elenmemiş ve ağaç olmayan, genişliği kaynaksız bir bitki (önce yer örtücü, sonra çim, çok yıllık, çalı; bilinen olgun genişliği küçük olan önce) "genişlik gereksinimi kaynaklı değil; koşullu aday" etiketiyle seçilir; `conditions[]` içine saha kontrolü notu düşer. Kaynaklı genişliği olan bitki varsa hâlâ o tercih edilir; ağaç asla zorlanmaz. (b) Tüm senaryolara "Ölçüm kaynakları çelişmez" sert kısıtı eklendi: herhangi bir ölçümde `conflict_with` doluysa senaryo geçersizdir, hangi anahtarın hangi kaynaklarla çeliştiği yazılır, otomatik seçim yapılmaz (519 m² çizime 5000 m² saha ölçüsü artık geçerli senaryo üretmez). (c) Katalog verildiği hâlde tüm bitkiler elendiyse (ör. ışık = gölge) çokgen modunda bitkili alan 0'a çekilir, payı diğer müdahalelere oransal dağıtılır; koşul metni "katalog tamamlanınca" yerine "bu alanın koşullarında tüm bitkiler elendi" veya katalog hiç yoksa "katalog yüklenemedi" der.
- **Değişen dosyalar:** `shared/src/scenarios.ts`, `shared/src/__tests__/scenarios.test.ts`, `server/data/catalog/README.md` (bilinmeyenler notu), `shared/REPORT.md`.
- **Testler:** 6 yeni test (dar koridorda koşullu yer örtücü 12 m², kaynaklı bitkinin önceliği, 5000 m² saha ölçüsü çelişkisi → tüm senaryolar geçersiz, uyumlu kaynaklar geçer, gölgede bitkili alan 0 ve dengeli 0/217/173/130, katalog yok metni). Repo: shared 126/126, server 37/37, client 6/6; typecheck ve build yeşil.
- **Elle doğrulama:** yok (saf kütüphane).
- **Sözleşme etkisi:** S1/S2 imzaları değişmedi; senaryo `checks[]` listesine yeni bir kontrol adı eklendi (arayüz listeyi olduğu gibi gösteriyorsa etkisi yok). Fixture'lardaki örnek senaryolar eski kontrol listesini taşıyor; şemadan geçiyorlar.
- **Varsayımlar / bilinmeyenler:** Çelişki kontrolü tüm ölçümlere uygulanır (koridorda kaldırım genişliği çelişkisi de senaryoyu geçersiz yapar). Yağmur bahçesi payı tüm bitkiler elendiğinde korunur; bitki seçimi koşulu metinde kalır.
- **Açık işler / riskler:** P2'nin `server/routes/analyses.ts` iklim yarışı bu branch'te ele alınmadı (P2'nin dosyası). Arayüzün çelişki mesajını kullanıcıya gösterip ölçüyü düzelttirmesi P1 işidir.

### 12 Ara 16:20 · Katalog · Kaynaklı bitki ve müdahale kataloğu
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** PR açılmadı / p3/c-katalog (güncel `main` üzerinde, C7 dahil)
- **Ne yapıldı:** `server/data/catalog/plants.json` (13 kategori, her biri tek örnek türle) ve `interventions.json` (AI şemasındaki 8 müdahale) kaynaklarıyla dolduruldu. Kaynaklar ve dönüştürme kuralları `server/data/catalog/README.md` içinde. Kaynağı bulunamayan her değer `null`.
- **Değişen dosyalar:** `server/data/catalog/{plants.json,interventions.json,README.md}` (yeni), `shared/src/__tests__/catalog.test.ts` (yeni), `shared/TASKS.md`, `shared/REPORT.md`.
- **Testler:** `catalog.test.ts` 8 test: katalog `validateCatalog`'dan geçer, 12–20 kayıt, müdahale kimlikleri AI şemasıyla birebir, her sınıflandırmanın kaynağı var, her ağacın şerit genişliği var; iki fixture gerçek katalogla `filterPlants` + `buildScenarios`'tan geçer ve `valid` her zaman tüm `checks` geçtiğinde true; 0,6 m şeritte hiçbir ağaç önerilmez; −20 °C mutlak minimumda defne yapraklı kartopu (zon 8, −12,2 °C) "Soğuk" gerekçesiyle elenir. Tüm repo `npm test`: shared 120/120, server 25/25, client 6/6; shared `tsc` temiz.
- **Elle doğrulama:** Fixture'larla çıktı incelendi: sokak (0,6 m şerit) → ağaçlar elenir, senaryolar geçirgen zemin; arazi → dengeli 208/130/104/78 m².
- **Sözleşme etkisi:** yok (S1/S2 değişmedi).
- **Varsayımlar / bilinmeyenler:** Bkz. katalog README "Dönüştürme kuralları" ve "Bilinmeyenler". Önemlisi: ağaç dışı bitkilerin en az şerit genişliği kaynaksız (null) olduğu için koridor modunda dar şeritte çalı/yer örtücü önerilmez. NCSU kaynaklı kayıtlarda `water_need` metinden eşlendi.
- **Açık işler / riskler:** Kaynaklar çoğunlukla ABD referansları (MBG, NCSU, NCFS, ADA, APBP); bir peyzaj mimarı veya Türkiye kaynaklı şartname (ör. İBB) ile kontrol edilmeli. `shared/AGENTS.md` katalog değerlerini insanın girmesini istiyor; bu sefer kullanıcı açıkça istediği için ajan topladı, değerler insan incelemesi bekliyor.

### 12 Ara 16:20 · C7 · İnceleme düzeltmesi: sert kısıt kontrolleri gerçekten hesaplanıyor
- **Yapan:** Claude Code (entegrasyon incelemesi, Bekir'in isteğiyle)
- **PR / branch:** — / p3/c7-senaryo
- **Ne yapıldı:** Önceden her zaman `passed: true` dönen üç kontrol artık hesaplanıyor: "Alan iki kez sayılmaz" (aynı müdahaleye birden fazla alan ayrılırsa kalır), çokgende "Korunan alan … verilmez" (saha alanı biliniyorsa aday + korunan ≤ saha), koridorda "Yaya geçişi ve tampon korunur" (en dar kaldırım biliniyorsa yaya + tampon + aday şerit ≤ kaldırım; saha ölçüsüyle girilen fazla geniş şerit yakalanır). Bilinmeyen ölçüde kontrol geçer ve detayında "doğrulanamadı" yazar.
- **Değişen dosyalar:** `shared/src/scenarios.ts`, `shared/src/__tests__/scenarios.test.ts`, `shared/REPORT.md`
- **Testler:** 4 yeni test; shared 112/112.
- **Sözleşme etkisi:** yok.

### 12 Ara 16:15 · C7 · İklim özeti, bitki filtresi ve senaryo motoru
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** PR henüz açılmadı / p3/c7-senaryo
- **Ne yapıldı:** `climate.ts`: Open-Meteo günlük verisinden yıllık/yaz yağışı, en sıcak ay ort. max, en soğuk ay ort. min, mutlak min, 30 °C üstü gün/yıl, kuraklık indeksi; ilgili günlerin %10'undan fazlası eksikse gösterge null (≤ %10 eksikte boşluklar ortalamayla doldurulur, toplam aşağı çekilmez; `Date` kullanılmaz). `plants.ts`: plandaki filtre tablosu (soğuk +2 °C pay, su/kuraklık/sulama, koridor genişliği, ışık, istilacılık); bilinmeyen veri hiçbir zaman dışlamaz, en fazla `conditional`; her öneri "saha kontrolü gerekir" gerekçesi taşır. `scenarios.ts`: çokgen şablonları (40/25/20/15, 55/15/10/20, 25/35/35/5), min alan altını sıfırlayıp oransal yeniden dağıtma, tam m² yuvarlama (fark en büyük kaleme), koridor eşik mantığı (ağaç > çalı > yer örtücü > geçirgen zemin alternatifi, adet engelsiz aralıklardan), sert kısıt `checks[]`, şeffaf skor + formül. Üç S2 fonksiyonu (`summarizeClimate`, `filterPlants`, `buildScenarios`) artık gerçek.
- **Değişen dosyalar:** `shared/src/{climate,plants,scenarios}.ts` (yeni), `shared/src/index.ts` (stub'lar motor çağrısına döndü, yeni modüller dışa aktarılıyor), `shared/src/__tests__/{climate,plants,scenarios}.test.ts` + `catalogFactories.ts` (yeni), `shared/src/__tests__/stubs.test.ts`, `shared/fixtures/lot.analysis.json` (yalnız bir uyarı metni), `shared/TASKS.md`, `shared/REPORT.md`.
- **Testler:** shared 108/108 (33 yeni); tüm repo `npm test` (server 25/25, client 6/6), `typecheck`, `build` yeşil. Kabul: T11 (520 m² dengeli → 208/130/104/78), T12 (40 m², yağmur bahçesi min 10 m², %5 → 0, toplam 40 = 11/14/15/0), T13 (2 yıllık sentetik seri, bilinen ortalamalar; %11 eksikte null, %10 eksikte değer korunur), T14 (−8 °C alan, −5 °C bitki → `excluded` + gerekçe), T17 (iklim yok → bitkiler `conditional`, senaryolar yine üretilir, uyarı). Ayrıca: geçersiz senaryonun hiçbir zaman `valid: true` dönmediğini birçok girdide deneyen test, T8 senaryo tarafı (w 0 → geçerli senaryo yok), engelli koridorda ağaç adedi, geometri→ölçüm→bitki→senaryo uçtan uca testi, lot fixture'ının senaryolarının motorla birebir aynı olduğu testi.
- **Elle doğrulama:** yok (saf kütüphane).
- **Sözleşme etkisi:** S1 değişmedi (CONTRACT_VERSION 1). S2 imzaları değişmedi; `index.ts` yalnız ek dışa aktarım yapıyor.
- **Varsayımlar / bilinmeyenler:**
  - `buildScenarios` her hedef için bir senaryo döndürür (istenen hedef ilk sırada); geçersizler `valid: false` + `invalid_reasons` ile gelir. İkiden az geçerli senaryo varsa `warnings` bunu söyler, sahte senaryo üretilmez.
  - Çokgen şablon kalemleri müdahale kimliklerine eşlendi: yeşil → `planting`, geçirgen yürüyüş yolu → `permeable_paving`, sosyal → `seating`, yağmur bahçesi → `rain_garden`. Katalogda kayıt yoksa metrikler için varsayılan kategoriler kullanılır (yürüyüş yolu = geçirgen + yaya, yağmur bahçesi = su + geçirgen; lot fixture'ı ile aynı) ve "katalogda yok, doğrulanmadı" koşulu eklenir. Katalog kaydı varsa `category` + `counts_as` kullanılır.
  - `needs_permission` müdahaleler yalnız `allow_vehicle_conversion` true ise alan alır (tek izin bayrağı bu).
  - Koridor: ekolojik = tüm şerit bitkili; sosyal = yaya +0,3 m, kalan şerit geçirgen zemin (oturma yalnız katalogda min genişliği sığıyorsa, adetsiz); dengeli = yaya +0,15 m, kalan şerit bitkili (plan sayı vermiyor; `TASKS.md` Ek işler). Kaynaklı `min_strip_width_m` olmayan bitki eşik için kullanılmaz; sığan bitki yoksa koşullu geçirgen zemin alternatifi önerilir.
  - Bitki filtresinde `invasive_risk: unknown` da `conditional` yapar. Skor 4 ondalığa yuvarlanır.
  - İklim: yıl sayısı verideki farklı takvim yılı sayısıdır; en sıcak/soğuk ay tüm yılların aynı ayı birlikte alınarak hesaplanır.
- **Açık işler / riskler:**
  - Katalog (`server/data/catalog/*.json`) henüz yok; o girilmeden sunucu senaryo uç noktası çalışmaz ve koridorda bitki önerisi çıkmaz (insan işi).
  - Sunucu (P2) `PlantContext.light` ve `irrigation` değerlerini `params`'tan geçirmeli; adet hesabı senaryoda yapılır, `PlantCandidate.count` filtrede null kalır.

### 12 Ara 15:25 · C2 · Geometri motoru ve ölçüm birleştirme
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** PR henüz açılmadı / p3/c2-geometri
- **Ne yapıldı:** `shared/src/geometry.ts` (Turf.js): `validatePolygon` (kapalı halka, ≥3 farklı köşe, `kinks` yok, 1 < alan < 50.000 m²), `polygonAreaM2`, `lineLengthM`, `protectedAreaWithinSite` (union ile çakışma bir kez, intersect ile sahaya kırpma, taşmada uyarı), `candidateAreaPolygon`, `mergeIntervals`, `effectiveLength`, `freeSegments`, `corridorCandidate` (en dar genişlikle temkinli değer + en geniş ölçüyle üst sınır), `plantingCount` (aralık başına `floor((ℓ−2c)/s)+1`, `s` null ise null). `shared/src/measurements.ts`: öncelik field > map > photo_calibrated > ai_observation, %15 üzeri farkta `conflict_with`, ortalama yok; S2 `computeMeasurements` artık gerçek (çokgen: site/protected/candidate alanı; koridor: uzunluk, etkin uzunluk, kaldırım genişliği min/max, aday şerit, aday alan).
- **Değişen dosyalar:** `shared/src/{geometry,measurements,result}.ts` (yeni), `shared/src/index.ts` (stub yerine motor çağrısı, yeni modüllerin dışa aktarımı), `shared/src/__tests__/{geometry,measurements}.test.ts` + `helpers.ts` (yeni), `shared/src/__tests__/stubs.test.ts` (computeMeasurements artık stub değil), `shared/fixtures/street.analysis.json` (yalnız bir uyarı metni), `shared/package.json` + `package-lock.json` (`@turf/turf` ^7.5.1), `shared/TASKS.md`, `shared/REPORT.md`.
- **Testler:** shared 75/75 geçti (43 yeni); tüm repo `npm test`, `npm run typecheck`, `npm run build` yeşil. Kabul testleri: T1 (20×8 m, metre ofsetinden, 160 m² ±%0,5), T2 (100 m ±%0,5), T3 (papyon ve 2 köşeli çokgen → Türkçe hata), T4 (saha ölçüsü 0 / −0,5 reddedilir), T5 (taşan korunan alan kırpılır + uyarı), T6 (50+50 m², 10 m² ortak → 90 m²), T7 (L 20, w 2,6 → 0,6 m, 12 m²), T8 (w 1,9 → 0 ve "alan yok" uyarısı), T9 (L 30, [5–8] [7–10] → 25 m), T10 (ℓ 10, c 1, s 2 → 5; s null → null). Ayrıca iki fixture'ın ölçümlerinin motorla aynı çıktığı test edildi.
- **Elle doğrulama:** yok (saf kütüphane; arayüz/sunucu bağlantısı P1/P2'de).
- **Sözleşme etkisi:** S1 değişmedi (CONTRACT_VERSION 1). S2 imzaları değişmedi; `index.ts` yalnız ek dışa aktarım yapıyor (geriye uyumlu): geometri/ölçüm yardımcıları ve `Result` artık `result.ts`'den geliyor.
- **Varsayımlar / bilinmeyenler:**
  - Bağımlılık gerekçesi: `shared/AGENTS.md` geometri için Turf.js'yi zorunlu kılıyor; repoda başka geometri paketi yoktu. Tek paket `@turf/turf` (ESM, ağaç sallamalı) seçildi.
  - Türetilmiş değerin `method`'u girdilerinin en zayıfıdır (ör. uzunluk haritadan, genişlik sahadan → aday alan `map`). Fixture'da bu alanlar `field` yazıyor; değerler aynı, yalnız etiket farklı.
  - Koridor üst sınır genişliği için S1'de ayrı anahtar yok; `candidate_strip_width.uncertainty` metninde "Üst sınır … senaryoda kullanılmaz" olarak veriliyor.
  - Ölçüm değerleri 2 ondalığa yuvarlanıyor. Korunan alan taşması 0,01 m² altındaysa çizim gürültüsü sayılıp uyarı verilmiyor.
  - Çakışma eşiği seçilen (öncelikli) değere göre bağıl fark; tam %15 çakışma sayılmıyor.
- **Açık işler / riskler:**
  - Koridorda aday şeridin ayrı çokgen olarak çizilmesi (plan adım 5) yapılmadı; `TASKS.md` "Ek işler"e eklendi.
  - P2 `PUT /geometry` uç noktası `ok: false` sonucunu 422'ye çevirmeli (hata kodları: `POLYGON_*`, `LINE_TOO_SHORT`, `GEOMETRY_MODE_MISMATCH`, `FIELD_*`).

### 12 Ara 15:15 · C1 · Monorepo iskeleti, S1 şemaları ve S2 stub'ları
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** PR henüz açılmadı / p3/c1-iskelet
- **Ne yapıldı:** npm workspaces monoreposu (`shared`, `server`, `client`) kuruldu; kök `dev` (concurrently), `test`, `build`, `typecheck` scriptleri eklendi. `shared/src/schemas.ts` ve `aiSchema.ts` içinde plandaki tüm veri modeli Zod ile yazıldı (`CONTRACT_VERSION = 1`, tipler `z.infer`). `shared/src/index.ts` S2 imzalarını yayınlar: `validateCatalog` gerçek, diğerleri C2/C7'ye kadar stub. İki fixture (`street`, `lot`) eklendi.
- **Değişen dosyalar:** `package.json`, `package-lock.json`, `tsconfig.base.json`, `README.md` (yalnız "Kurulum ve komutlar" bölümü), `shared/{package.json,tsconfig.json}`, `shared/src/{schemas,aiSchema,index}.ts`, `shared/src/__tests__/*.test.ts`, `shared/fixtures/{street,lot}.analysis.json`, `server/{package.json,tsconfig.json}`, `server/src/{app,index}.ts`, `server/src/__tests__/health.test.ts`, `client/{package.json,tsconfig.json,vite.config.ts,index.html}`, `client/src/{main,App}.tsx`, `client/src/__tests__/App.test.tsx`
- **Testler:** 34/34 geçti (shared 32: fixture'lar şemadan geçer, geçerli/geçersiz Analysis, DesignParams varsayılanları, T4 sıfır/negatif saha ölçüsü, AI şemasında katalog dışı müdahale (T16) ve sayısal alan yokluğu, stub'lar fırlatmaz, katalog doğrulayıcı; server 1: `/api/health`; client 1: App render). `npm run typecheck` ve `npm run build` temiz.
- **Elle doğrulama:** temiz `node_modules` ile `npm install` (npm 10.9) → `npm test` → `npm run dev`; `curl localhost:3001/api/health` ve Vite proxy üzerinden `localhost:5173/api/health` `{"ok":true,"contract_version":1}` döndü, arayüz 5173'te açıldı.
- **Sözleşme etkisi:** S1 ilk kez yayınlandı (CONTRACT_VERSION 1); S2 imzaları stub olarak yayınlandı.
- **Varsayımlar / bilinmeyenler:**
  - Planda tanımı olmayan yardımcı şemalar eklendi: `FieldMeasurement`, `OpenMeteoDaily`, `PlantRecord`, `Intervention`, `PlantContext`, `ScenarioInput`, `UserCorrections`. `PhotoAnalysis`, `status` alanına göre ayrışan birleşimdir: `ok` ise AI alanları + `model` + `user_corrections`, `failed` ise `model` + `error { code, message_tr }`.
  - `DesignParams.irrigation` ve `light` için varsayılan `unknown` seçildi (planda varsayılan yok).
  - Fixture ölçüm/senaryo sayıları plan ve gereksinim §10 örneklerinden alındı (20 m × 2,6 m koridor; 520 m² arazi, 40/25/20/15 ve 55/15/10/20 şablonları); C2/C7 motorları gelince yeniden üretilmeli. İklim ve bitki değerleri uydurulmadı (null / boş).
  - Plan React 18 diyordu; React 19 kullanıldı (react-leaflet 5 bunu istiyor). Sürümler Node 20.19+ ile uyumlu seçildi (Vite 8, Vitest 4, concurrently 9, TypeScript 5.9).
  - `shared` derlenmeden TS kaynağı olarak tüketilir (`main: src/index.ts`); `server` `tsx` ile çalışır, `build` yalnız tip denetimidir.
- **Açık işler / riskler:**
  - Sunucu `server/.env` dosyasını henüz yüklemiyor (P2, C5).
  - npm 10 ile lockfile yokken `npm install` "edgesOut" hatası veriyordu; lockfile npm 11 ile üretildi, npm 10 bu lockfile ile sorunsuz kuruyor. `package-lock.json` silinmemeli.
  - PR'ı Bekir açacak; inceleme başka parçadan biri tarafından yapılmalı.

