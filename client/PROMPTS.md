# P1 · Arayüz — Ajan promptları

Bu promptlar araçtan bağımsızdır (Codex, Claude Code, Gemini CLI, Copilot Chat, Cursor). Kullanım sırası:

1. Ajanı `client/` içinde başlat.
2. [`../docs/agent-prompting.md`](../docs/agent-prompting.md) içindeki **başlangıç promptunu** doldurup ver.
3. Aşağıdaki **ortak bağlamı** ve ardından görevin promptunu ekle.
4. Ajan bitirince [`../docs/agent-prompting.md`](../docs/agent-prompting.md) kontrol listesini uygula.

## Ortak bağlam

```text
ORTAK BAĞLAM: URBAN2053, npm workspaces monoreposu (client: React+Vite+TS, server: Express+TS, shared: saf TS).
Kurallar: tüm sayısal alanlar SI biriminde ve adında birimiyle (length_m, area_m2); bilinmeyen değer null, asla 0.
shared içinde fetch/fs/Date.now/Math.random yok. LLM hiçbir metrik değer üretmez. Kullanıcıya giden metinler Türkçe.
API anahtarları yalnız server/.env içinde; .env asla commit edilmez. Yeni bağımlılık eklemeden önce gerekçe yaz.
Her görev Vitest testleriyle biter ve `npm test` yeşil olmalıdır.
Görev sonunda bu parçanın REPORT.md dosyasına şablona uygun kayıt ekle ve TASKS.md'de görevi işaretle.
GIT: main'de çalışma. Görev branch'i p1/<görev>-<kısa-ad> (güncel main'den). Yalnız bu branch'e commit et ve
yalnız bu branch'i pushla. Asla merge etme, force push yapma, main'e push etme.
```

## C3 · Harita ve katmanlar (F1, P1)

```text
client/src/map/MapView.tsx: react-leaflet harita. Varsayılan katman https://tile.openstreetmap.org/{z}/{x}/{y}.png,
görünür "© OpenStreetMap contributors" atfı. /api/health satellite_configured true ise uydu katmanını (URL
sunucudan gelir) katman seçiciye ekle, kendi atfıyla. Harita köşesine "Sınır kadastro parseli değildir" notu.
LocationStep: arama kutusu + Ara düğmesi (otomatik tamamlama YOK) /api/geocode çağırır; haritaya tıklayınca
konum seçilir; seçilen enlem/boylam gösterilir.
Kabul: uydu yapılandırılmamışken düğme görünmez; konum seçimi state'e yazılır.
```

## C4 · Çizim aracı (F1, P1)

```text
client/src/map/drawTools.ts + DrawStep.tsx: Leaflet-Geoman (ücretsiz sürüm; lisansı README'ye yaz) ile iki mod.
Koridor: merkez çizgisi (1 LineString), enkesit çizgileri (>=2 LineString), engel aralıkları için tablo
(start_m, end_m, neden) ve saha ölçüsü girişi. Çokgen: saha sınırı (1 Polygon) + korunan alanlar (n Polygon).
Çizerken shared/geometry ile anında metre/m2 göster. Kaydet -> PUT /api/analyses/:id/geometry, 422 mesajını göster.
Kabul: çizim düzenlenip silinebilir; geçersiz çokgende kaydet düğmesi Türkçe hata gösterir.
```

## C8 · Sihirbaz ve API bağlantısı (F2, P1)

```text
client/src/App.tsx: useReducer ile 5 adımlı sihirbaz (Konum, Çizim, Fotoğraf, Tercihler, Sonuç), ileri/geri,
her adımda yükleniyor/hata durumu. api.ts fetch sarmalayıcıları. PhotoStep: lib/imageResize.ts ile canvas
üzerinden en uzun kenar 1600 px JPEG (EXIF silinir), kişisel veri uyarısı, yükle. AI sonucu kartı: alan tipi
açılır menüyle düzeltilebilir, engeller onay kutusuyla çıkarılabilir (PATCH observations). PreferencesStep:
hedef, yaya genişliği, tampon, sulama, ışık, araç alanı izni; "prototip parametresi, mevzuat değil" etiketi.
Kabul: gerçek sunucuyla sokak akışı baştan sona tamamlanır (E2E-1); AI hatasında akış devam eder.
```

## C9 · Sonuç ekranı (F3, P1)

```text
client/src/results: MeasurementTable (değer, birim, yöntem, kaynak, belirsizlik, çelişki rozeti),
ClimateCard (göstergeler, dönem, "Open-Meteo / ERA5, CC BY 4.0" atfı, ~25 km notu), ScenarioCompare
(yan yana m2 tablosu, checks listesi, koşullar, skor + formül), CrossSection.tsx (koridor: bina | yaya | tampon |
aday şerit | yol, ölçekli SVG, önce/sonra), AllocationBar.tsx (çokgen: önce/sonra yığınlı çubuk, "dağılım
şeması, yerleşim değil" etiketi), SourcesPanel (kaynaklar, varsayımlar, bilinmeyenler, saha kontrolleri).
Durum renk dışında metinle de gösterilir; klavyeyle gezilebilir.
Kabul: iki demo JSON'u ile ekran doğru çizilir; null alanlar "bilinmiyor" yazar, 0 yazmaz.
```
