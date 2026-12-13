# P1 · Arayüz — Yapılacaklar

Her görev tek bir branch ve tek bir PR'dır. Bitince kutuyu işaretle ve `REPORT.md`'ye kayıt ekle. Görev metninin tamamı ve teknik ayrıntılar `PROMPTS.md` ve `../docs/plan.md` içindedir.

## Ajan görevleri

### [x] C3 · Harita ve katmanlar

- **Faz / hedef:** F1 · 15:30–19:30 — kontrol: 17:30 ara kontrol
- **Bağımlılık:** C1
- **Ne / nasıl:** `PROMPTS.md` içindeki C3 promptu. Özet:

  > client/src/map/MapView.tsx: react-leaflet harita. Varsayılan katman https://tile.openstreetmap.org/{z}/{x}/{y}.png, görünür "© OpenStreetMap contributors" atfı. /api/health satellite_configured true ise uydu katmanını (URL sunucudan gelir) katman seçiciye ekle, kendi atfıyla. Harita köşesine "Sınır kadastro parseli değildir" notu. LocationStep: arama kutusu + Ara düğmesi (otomatik tamamlama YOK) /api/geocode çağırır; haritaya tıklayınca konum seçilir; seçilen enlem/boylam gösterilir.

- **Kabul ölçütü:** uydu yapılandırılmamışken düğme görünmez; konum seçimi state'e yazılır.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

### [x] C4 · Çizim aracı

- **Faz / hedef:** F1 · 15:30–19:30 — kontrol: G1
- **Bağımlılık:** C1, C3; C2 (anlık önizleme için, yoksa stub)
- **Ne / nasıl:** `PROMPTS.md` içindeki C4 promptu. Özet:

  > client/src/map/drawTools.ts + DrawStep.tsx: Leaflet-Geoman (ücretsiz sürüm; lisansı README'ye yaz) ile iki mod. Koridor: merkez çizgisi (1 LineString), enkesit çizgileri (>=2 LineString), engel aralıkları için tablo (start_m, end_m, neden) ve saha ölçüsü girişi. Çokgen: saha sınırı (1 Polygon) + korunan alanlar (n Polygon). Çizerken shared/geometry ile anında metre/m2 göster. Kaydet -> PUT /api/analyses/:id/geometry, 422 mesajını göster.

- **Kabul ölçütü:** çizim düzenlenip silinebilir; geçersiz çokgende kaydet düğmesi Türkçe hata gösterir.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

### [x] C8 · Sihirbaz ve API bağlantısı

- **Faz / hedef:** F2 · 19:30–23:30 — kontrol: G1
- **Bağımlılık:** C3, C4, C5 (yoksa fixture)
- **Ne / nasıl:** `PROMPTS.md` içindeki C8 promptu. Özet:

  > client/src/App.tsx: useReducer ile 5 adımlı sihirbaz (Konum, Çizim, Fotoğraf, Tercihler, Sonuç), ileri/geri, her adımda yükleniyor/hata durumu. api.ts fetch sarmalayıcıları. PhotoStep: lib/imageResize.ts ile canvas üzerinden en uzun kenar 1600 px JPEG (EXIF silinir), kişisel veri uyarısı, yükle. AI sonucu kartı: alan tipi açılır menüyle düzeltilebilir, engeller onay kutusuyla çıkarılabilir (PATCH observations). PreferencesStep: hedef, yaya genişliği, tampon, sulama, ışık, araç alanı izni; "prototip parametresi, mevzuat değil" etiketi.

- **Kabul ölçütü:** gerçek sunucuyla sokak akışı baştan sona tamamlanır (E2E-1); AI hatasında akış devam eder.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

### [x] C9 · Sonuç ekranı

- **Faz / hedef:** F3 · 23:30–02:30 — kontrol: G2
- **Bağımlılık:** C7 çıktı yapısı, C8
- **Ne / nasıl:** `PROMPTS.md` içindeki C9 promptu. Özet:

  > client/src/results: MeasurementTable (değer, birim, yöntem, kaynak, belirsizlik, çelişki rozeti), ClimateCard (göstergeler, dönem, "Open-Meteo / ERA5, CC BY 4.0" atfı, ~25 km notu), ScenarioCompare (yan yana m2 tablosu, checks listesi, koşullar, skor + formül), CrossSection.tsx (koridor: bina | yaya | tampon | aday şerit | yol, ölçekli SVG, önce/sonra), AllocationBar.tsx (çokgen: önce/sonra yığınlı çubuk, "dağılım şeması, yerleşim değil" etiketi), SourcesPanel (kaynaklar, varsayımlar, bilinmeyenler, saha kontrolleri). Durum renk dışında metinle de gösterilir; klavyeyle gezilebilir.

- **Kabul ölçütü:** iki demo JSON'u ile ekran doğru çizilir; null alanlar "bilinmiyor" yazar, 0 yazmaz.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

## Elle yapılacak işler

- [ ] Demo senaryosunun ekran akışını sunumla birlikte prova et (F5).

## Ek işler

Geliştirme sırasında ortaya çıkan işler buraya eklenir (`- [ ] açıklama — neden`).

- [x] MapTiler yüksek ayrıntılı uydu — P1 hazırlığı: ortak konum/çizim/tarama katmanları, isteğe bağlı Satellite/Hybrid TileJSON desteği, logo/atıf, oturumluk hata yedeği, dijital yakınlaştırma uyarısı; 42 yeni test. Branch: `p1/high-resolution-satellite`. İlk teslimde commit/push yapılmadı; sonraki kullanıcı talebi commit/push ve PR açılmasını yetkilendirdi. Merge yapılmaz.
- [ ] MapTiler canlı arayüz kabulü — Geçerli anahtarla Hybrid → Satellite geçişini, görünür atıfları ve hata durumundaki yedek katmanı doğrula. [Deneme adımları](MAPTILER.md).
- [x] PR #32 düzeltmesi — güncel main görev branch'ine alındı; dört P1 çakışması çözüldü; anahtarsız Sentinel-2 + OSM hibriti, %45 opaklık, 10 m bulanıklık notu ve OSM zoom 19 sınırı korundu. Tek karo hatası/oturumluk kapatma kaldırıldı; tamamlanan görünüm bazında yedek geçişi ve kullanıcı kontrollü yeniden deneme eklendi. P2 sunucu görevi ayrı tutuldu.
- [x] PR #32 geri bildirim düzeltmesi — 10 m Sentinel-2 bulanıklık notu/kısıtı MapTiler Satellite ve Hybrid katmanlarına uygulanmıyor; MapTiler yalnız TileJSON `maxzoom` ve 512 px/`zoomOffset: -1` metadata'sını kullanıyor. Dijital yakınlaştırma ek ayrıntı gibi sunulmuyor; Sentinel-2 hibrit davranışı korunuyor.
- [x] Hybrid varsayılanı, yüksek yoğunluklu ekranlarda çift piksel yoğunluğu ve standart Hybrid → Satellite yedeği. P2 ile benzetilmiş karo denemesi geçti.
- [x] MapTiler Satellite uzantısız XYZ adresi ve atıftaki `&copy;` düzeltildi. Güvenli adres ve görünür metin regresyon testleri eklendi.
- [x] Konum, çizim ve arazi taramada iki 10 m Sentinel-2 altlığını kaldır. Hybrid → Satellite → OpenStreetMap yedeğini ve bağımsız uydu analizini koru.
- [x] C9 · Kuş bakışı sokak planında hesaplanan ölçü ve merkezleri koruyarak peyzaj sembolleri, engel taraması, senaryo özeti, lejant ve A4 baskı düzeni ekle.
- [x] Ortak harita menüsünü “Varsayılan”, “Uydu - Varsayılan”, “Uydu” sırasına getir ve ilk açılışta OpenStreetMap göster.
- [x] Tek terminalden `npm start -w client` ile Express ve Vite başlatma, API hazırlık kontrolü ve birlikte kapanış.
- [x] C9 · Arazi sonucunun ana görselini “Uydu” katmanından oluştur, Sentinel-2 analiz kaynağını ayrı göster ve kesintide yedek görseli koru.
