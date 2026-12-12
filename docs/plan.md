# URBAN2053 Mimari ve MVP Planı

Sürüm: 12 Aralık 2026 · Ekip ve ajan kuralları için bkz. [contracts.md](contracts.md), [workflow.md](workflow.md), [../AGENTS.md](../AGENTS.md)

## Özet ve kapsam kararı

URBAN2053 P0'ı, tek bir TypeScript reposunda (React + Express + ortak hesap paketi) üç dış servisle kurulabilir: OpenStreetMap haritası, Open-Meteo tarihsel iklim verisi ve ücretsiz katmanlı Gemini görsel modeli (yedek: Groq). Veritabanı, kullanıcı hesabı, mikroservis ve model eğitimi yoktur. Tüm metrik hesaplar (uzunluk, m², kısıt, senaryo) deterministik kodda yapılır; yapay zekâ yalnızca fotoğraftaki gözlemleri ve müdahale adaylarını JSON olarak döndürür.

Teslime yaklaşık 23 saat var (12 Aralık 14:15 → 13 Aralık 13:00, İstanbul). Plan, 13 Aralık 10:00'da kod dondurmayı ve 12:30'da teslimi hedefler. İlk bir saatteki iki doğrulama (AI API anahtarı ve uydu katmanı anahtarı) tüm planı belirler.

| Öncelik | Kapsam | Karar |
| --- | --- | --- |
| P0 | Konum arama, OSM harita, çizgi/çokgen çizimi, gerçek m² ve metre hesabı | Zorunlu |
| P0 | Koridor (sokak/cadde) ve çokgen (boş arazi) geometri modları, korunacak alan, saha ölçüsü girişi | Zorunlu |
| P0 | Bir saha fotoğrafının gerçek AI API ile yapılandırılmış analizi, kullanıcı düzeltmesi | Zorunlu |
| P0 | Open-Meteo 10 yıllık iklim özeti, 12–20 kayıtlı kaynaklı bitki/çözüm kataloğu, filtre | Zorunlu |
| P0 | En az 2 kısıt kontrollü senaryo, m² karşılaştırması, 2B kesit veya dağılım şeması | Zorunlu |
| P0 | Hata/kısmi sonuç davranışı, kayıtlı demo yedeği, README, 5 dk sunum | Zorunlu |
| P0 (koşullu) | Uydu katmanı | Anahtar ilk saatte alınırsa; yoksa yalnız OSM |
| P1 | Fotoğraf üzerinde kutu işaretleme ve referans kalibrasyonu, 3. senaryo, ölçekli yerleşim, bütçe, PDF, fotogerçekçi görsel, çoklu fotoğraf, EXIF konum önerisi | Çekirdek bitince |
| P2 | Uydu segmentasyonu, foto-uydu eşleştirme, 3B, gölge/ısı/karbon/hidroloji modelleri, şehir ölçeği, hesaplar, kurum paneli | Hackathon sonrası |

Temel ilke kodda da korunur: önce alanı anla (fotoğraf), ölç (harita), kısıtları kontrol et (motor), en son tasarla (senaryo).

## GitHub repository durumu (planlama anı)

`Bekirsimsek/MBC-AI` 12 Aralık 06:33 UTC'de oluşturulmuş, herkese açık ve tamamen boştur: commit, branch, PR, issue, lisans ve README yok (GitHub API 12 Aralık 11:15 UTC kontrolü: "Git Repository is empty"). Devralınacak kod veya teknik borç olmadığı için mimari serbestçe seçilebilir.

- Repo **public** olduğu için `.env` ve API anahtarları ilk commit'ten itibaren `.gitignore` ile dışarıda tutulmalı; yalnız `.env.example` commit edilir.
- İlk commit tek kişi tarafından `main`'e atılır (iskelet), sonra herkes kısa ömürlü branch + PR ile çalışır. 23 saatlik sürede CI zorunlu değil; `npm test` yerelde çalıştırılır.
- Lisans olarak MIT önerilir; jüri ve sonraki geliştirme için açıklık sağlar (ekip kararı).

## Sistem mimarisi ve teknoloji yığını

Mimari üç parçadır: tarayıcıda React arayüzü, tek bir Express sunucusu ve ikisinin de kullandığı saf TypeScript hesap paketi (`shared`). Sunucu, API anahtarlarını saklar ve dış servislere (Gemini/Groq, Open-Meteo, Nominatim) vekillik eder. Geometri, iklim özeti, bitki filtresi ve senaryo motoru `shared` içinde yan etkisiz fonksiyonlardır; böylece hem birim testleri kolaylaşır hem de arayüz çizim sırasında aynı hesabı anında gösterebilir. Sunucu sonuçları her zaman yeniden hesaplar ve gerçek kaynak odur.

| Katman | Seçim | Gerekçe |
| --- | --- | --- |
| Dil | TypeScript (her yerde), Node.js 20+ | Tek dil, FE/BE ortak tipler ve şemalar |
| Monorepo | npm workspaces: `client`, `server`, `shared` | Ek araç (Turbo, Nx) gerekmez |
| Frontend | React 18 + Vite | Hızlı kurulum, Codex'in iyi bildiği yığın |
| Harita | Leaflet + react-leaflet | Raster karo katmanları ve çizim eklentileri için en sade seçenek |
| Çizim | Leaflet-Geoman (ücretsiz sürüm) | Çizgi + çokgen çizme/düzenleme/silme; lisansı Faz 0'da kontrol edilir, alternatif leaflet-draw |
| Geometri | Turf.js (`area`, `length`, `kinks`, `intersect`, `union`, `nearestPointOnLine`) | Koordinattan metre/m²; piksel veya LLM kullanılmaz |
| Backend | Express + multer (fotoğraf yükleme) | En az kavram, tek dosyada okunabilir |
| Şema | Zod (+ `zod-to-json-schema` ile AI sağlayıcısına JSON şeması) | Aynı şema: API doğrulama, AI Structured Outputs, FE tipleri |
| AI | `Gemini API ücretsiz katman (varsayılan gemini-2.5-flash, responseJsonSchema; bkz. contracts.md); yedek Groq qwen/qwen3.8-27b; geliştirmede mock` | `Ücretli anahtar gerekmez; sağlayıcı AI_PROVIDER ile seçilir (Ekip sekmesi)` |
| İklim | Open-Meteo Historical Weather API (ERA5) | Anahtarsız, ücretsiz ticari olmayan kullanım, CC BY 4.0 |
| Konum arama | Nominatim (sunucu üzerinden, önbellekli, sadece "Ara" tuşu) | Otomatik tamamlama politikada yasak |
| Depolama | Bellek + `server/data/analyses/*.json` | Veritabanı yok; demo kayıtları dosyada |
| Test | Vitest (`shared` + `server`), elle uçtan uca kontrol listesi | Hesap motorları %100 birim testli |
| Çalıştırma | Demo laptopta yerel `npm run dev`; isteğe bağlı Render/Railway | Deploy riski demo yolunda değil |

Bilinçli olarak **yapılmayanlar**: veritabanı, kimlik doğrulama, kuyruk, Docker, mikroservis, özel model, vektör harita (MapLibre), SSR/Next.js. Hiçbiri P0 kabul kriterine katkı sağlamaz.

## Frontend, backend ve klasör yapısı

Frontend tek sayfalık, adım adım bir sihirbazdır (Konum → Çizim → Fotoğraf → Tercihler → Sonuç); router kütüphanesi gerekmez, adım durumu tek bir `useReducer` içinde tutulur. Backend ince bir katmandır: istekleri Zod ile doğrular, `shared` fonksiyonlarını çağırır, dış servisleri sarmalar ve analizi bellekte saklar.

```
MBC-AI/
├─ package.json              # npm workspaces + ortak scriptler (dev, test, build)
├─ .env.example              # AI_PROVIDER, GEMINI_API_KEY, GROQ_API_KEY, SATELLITE_TILE_URL, SATELLITE_API_KEY, APP_CONTACT
├─ .gitignore                # .env, node_modules, server/data/cache
├─ README.md
├─ shared/                   # saf TS, I/O yok, %100 birim testli
│  └─ src/
│     ├─ schemas.ts           # Zod: Analysis, Measurement, Observation, ClimateSummary, Scenario...
│     ├─ aiSchema.ts          # Fotoğraf analizi JSON şeması (AI yanıtı)
│     ├─ geometry.ts          # alan, uzunluk, geçerlilik, korunan alan kesişimi, koridor hesabı
│     ├─ measurements.ts      # ölçüm önceliği ve çelişki tespiti
│     ├─ climate.ts           # günlük seriden iklim göstergeleri
│     ├─ plants.ts            # iklim + alan filtresi, dikim adedi
│     ├─ scenarios.ts         # senaryo üretimi, kısıt denetimi, skor
│     └─ __tests__/
├─ server/
│  ├─ src/
│  │  ├─ index.ts             # Express, CORS, statik client (prod)
│  │  ├─ routes/analyses.ts   # CRUD + geometry + photo + climate + scenarios + report
│  │  ├─ routes/catalog.ts
│  │  ├─ routes/geocode.ts
│  │  ├─ services/ai/         # PhotoAnalyzer: gemini, groq, mock; şema doğrulama, 1 yeniden deneme
│  │  ├─ services/openMeteo.ts# indirme + dosya önbelleği
│  │  ├─ services/nominatim.ts# 1 istek/sn sınırı + önbellek
│  │  └─ store.ts             # Map<id, Analysis> + JSON'a kaydet/yükle
│  └─ data/
│     ├─ catalog/plants.json, interventions.json   # kaynaklı katalog
│     ├─ demo/street-demo.json, lot-demo.json       # kayıtlı gerçek analizler (is_demo: true)
│     └─ cache/               # git dışı: iklim ve geocode önbelleği
└─ client/
   └─ src/
      ├─ App.tsx               # sihirbaz durumu (useReducer)
      ├─ api.ts                # fetch sarmalayıcıları
      ├─ steps/LocationStep.tsx, DrawStep.tsx, PhotoStep.tsx, PreferencesStep.tsx, ResultsStep.tsx
      ├─ map/MapView.tsx, layers.ts, drawTools.ts
      ├─ results/MeasurementTable.tsx, ClimateCard.tsx, ScenarioCompare.tsx,
      │         CrossSection.tsx (koridor SVG), AllocationBar.tsx (çokgen şema), SourcesPanel.tsx
      └─ lib/imageResize.ts    # canvas ile 1600 px JPEG, EXIF temizliği
```

Kurallar: `shared` hiçbir `fetch`, `fs` veya tarih/rastgele çağrısı içermez; tüm sayısal alanlar SI biriminde (m, m², °C, mm) ve adında birimiyle (`length_m`, `area_m2`) tutulur; bilinmeyen değer `null`'dır, asla `0` değildir.

## Veri modelleri ve API endpointleri

Tek bir `Analysis` kaydı tüm kaynakları aynı kimlik altında toplar; her alt kayıt kendi kaynağını ve yöntemini taşır. Şemalar `shared/src/schemas.ts` içinde Zod ile tanımlanır, tipler `z.infer` ile türetilir.

```ts
type GeometryMode = 'corridor' | 'polygon';
type AreaType = 'street' | 'avenue' | 'vacant_lot' | 'other' | 'unknown';
type Goal = 'balanced' | 'ecological' | 'social';
type MeasureMethod = 'field' | 'map' | 'photo_calibrated' | 'ai_observation';

interface Analysis {
  id: string; created_at: string; is_demo: boolean;
  location: { lat: number; lon: number; label: string | null };
  mode: GeometryMode;
  area_type: { value: AreaType; source: 'user' | 'ai'; confirmed: boolean };
  goal: Goal;
  geometry: SiteGeometry | null;
  params: DesignParams;                 // prototip tasarım parametreleri, mevzuat değil
  measurements: Measurement[];
  photo: PhotoAnalysis | null;          // fotoğrafın kendisi saklanmaz, yalnız AI çıktısı
  climate: ClimateSummary | null;
  plant_candidates: PlantCandidate[];
  scenarios: Scenario[];
  warnings: string[];
}

interface SiteGeometry {               // GeoJSON, WGS84 [lon, lat]
  site: GeoJSON.Polygon | GeoJSON.LineString;      // çokgen arazi veya koridor merkez çizgisi
  sections: GeoJSON.LineString[];       // koridor enkesit ölçüm çizgileri (kaldırım genişliği)
  protected: GeoJSON.Polygon[];         // korunacak bölgeler (çokgen modu)
  excluded_intervals: { start_m: number; end_m: number; reason: string }[]; // koridorda giriş, direk, durak
  road_sections?: GeoJSON.LineString[]; // koridor: yolun binadan binaya enkesiti (isteğe bağlı)
}

interface DesignParams {
  pedestrian_clear_m: number;   // varsayılan 1.8, kullanıcı değiştirebilir, "prototip parametresi" etiketli
  buffer_m: number;             // varsayılan 0.2
  end_clearance_m: number;      // dikim uç boşluğu, varsayılan 1.0
  allow_vehicle_conversion: boolean; // varsayılan false
  irrigation: 'yes' | 'no' | 'unknown';
  light: 'sun' | 'part' | 'shade' | 'unknown';
  street_use: 'residential' | 'mixed_commercial' | 'industrial' | 'central_business' | 'public_services'; // koridor, varsayılan residential
}
// Sokak akışında arayüz pedestrian_clear_m ve buffer_m değerlerini yönetmelikten alır (regulationParams):
// net yürüme alanı ve mülkiyet etki şeridi, "Yaya Yolları ve Kaldırımların Tasarım Kuralları Hakkında Yönetmelik"
// (RG 7.11.2023, 32362) Ek-2 Tablo-1. Kontrol: shared/src/sidewalkStandard.ts (assessSidewalk).

interface Measurement {
  key: 'site_area' | 'protected_area' | 'candidate_area' | 'corridor_length' | 'effective_length'
     | 'sidewalk_width_min' | 'sidewalk_width_max' | 'candidate_strip_width'
     | 'road_width';                              // koridor, yalnız yol enkesiti çizildi veya ölçüldüyse
  value: number | null; unit: 'm' | 'm2';
  method: MeasureMethod; source: string;      // ör. "Harita çizimi (Turf.js, WGS84)"
  uncertainty: string | null;                  // metin: "çizim hassasiyetine bağlı"
  conflict_with: MeasureMethod[];              // >%15 fark varsa doldurulur, ortalama alınmaz
}

interface ClimateSummary {
  source: 'Open-Meteo Historical Weather API (ERA5)'; period: { start: string; end: string };
  annual_precip_mm: number | null; summer_precip_mm: number | null;
  hottest_month_mean_max_c: number | null; coldest_month_mean_min_c: number | null;
  abs_min_c: number | null; hot_days_over_30_per_year: number | null;
  aridity_index: number | null;                // yıllık yağış / yıllık ET0
  grid_note: string;                           // "~25 km ızgara, kentsel mikroklima yansımaz"
}

interface Scenario {
  id: string; goal: Goal; valid: boolean; invalid_reasons: string[];
  allocations: { intervention_id: string; area_m2: number | null; length_m: number | null; count: number | null }[];
  metrics: { planted_m2: number; permeable_m2: number; pedestrian_m2: number; social_m2: number;
             protected_kept_m2: number; candidate_used_m2: number };
  checks: { name: string; passed: boolean; detail: string }[];
  score: { value: number; formula: string };
  conditions: string[]; assumptions: string[];
}
```

`PhotoAnalysis` = AI şeması (aşağıdaki bölüm) + `status: 'ok' | 'failed'`, `model`, `user_corrections`. `PlantCandidate` = katalog kaydı + `fit: 'suitable' | 'conditional' | 'excluded'`, `reasons[]`, `count | null`.

| Metot | Yol | Gövde / yanıt | Not |
| --- | --- | --- | --- |
| GET | `/api/health` | `{ ok, ai_configured, satellite_configured }` | Arayüz uydu düğmesini buna göre gösterir |
| GET | `/api/geocode?q=` | `[{ label, lat, lon }]` | Nominatim vekili, 1 istek/sn, önbellek |
| POST | `/api/analyses` | `{ location, mode, goal }` → `Analysis` | Kimlik üretir |
| GET | `/api/analyses/:id` | `Analysis` |  |
| PUT | `/api/analyses/:id/geometry` | `{ geometry, params, field_measurements[] }` → `{ measurements, warnings }` | Geçersiz geometri 422 + Türkçe mesaj |
| POST | `/api/analyses/:id/photo` | multipart `photo` (JPEG/PNG, ≤ 8 MB) → `PhotoAnalysis` | AI hatasında 200 + `status: failed` |
| PATCH | `/api/analyses/:id/observations` | `{ area_type?, obstacles_removed?, obstacles_added? }` | Kullanıcı düzeltmesi |
| POST | `/api/analyses/:id/climate` | → `ClimateSummary` veya `null` + uyarı | Önbellek: koordinat 0,01°'ye yuvarlanır |
| POST | `/api/analyses/:id/scenarios` | `{ goal, params }` → `{ plant_candidates, scenarios }` | Geometri yoksa 409 |
| GET | `/api/catalog/plants`, `/api/catalog/interventions` | katalog JSON |  |
| GET | `/api/demo/:name` | `Analysis` (`is_demo: true`) | Arayüzde "Kayıtlı demo" rozeti |

Hata biçimi her yerde aynıdır: `{ error: { code, message_tr, details? } }`. Bir alt servis başarısız olursa analiz kaydı bozulmaz; ilgili alan `null` kalır ve `warnings` dizisine kullanıcıya gösterilecek metin eklenir.

## Yapay zekâ entegrasyonu ve fotoğraf analiz motoru

AI, fotoğrafı anlamak için kullanılır; hiçbir metrik değer üretmez. Şemada sayısal alan yoktur, bu yüzden model metre veya m² uyduramaz. Güven, yüzde yerine `low | medium | high` niteliğiyle ifade edilir (gereksinim §13: uydurma güven yüzdesi yok).

**Akış (sunucu, `services/ai.ts`):**

1. İstemci fotoğrafı canvas ile en uzun kenar 1600 px JPEG'e küçültür; yeniden kodlama EXIF'i (GPS dahil) siler. Kullanıcıya "yüz/plaka içerebilir" uyarısı gösterilir.
2. Sunucu MIME türünü ve boyutu (≤ 8 MB) doğrular, dosyayı belleğe alır, diske yazmaz.
3. Seçili sağlayıcıya (`AI_PROVIDER`) görsel + sistem talimatı + AI şeması gönderilir. Gemini: `@google/genai`, görsel `inlineData` (base64), `responseMimeType: "application/json"` + `responseJsonSchema`. Groq: `qwen/qwen3.8-27b`, `response_format` `json_schema` strict. Mock: sabit örnek yanıt.
4. Yanıt Zod ile ikinci kez doğrulanır. İş kuralı ihlali (ör. katalogda olmayan müdahale) veya geçersiz JSON varsa bir kez yeniden denenir; yine başarısızsa `status: 'failed'` döner ve arayüz "Görsel analiz yapılamadı" der, akış harita ve iklimle devam eder.
5. Fotoğraf belleği yanıt dönünce bırakılır; kayıtta yalnız AI çıktısı kalır.

**Yanıt şeması** (`shared/src/aiSchema.ts`, tüm alanlar `required`, `additionalProperties: false`):

```json
{
  "area_type": { "value": "street|avenue|vacant_lot|other|unknown", "certainty": "low|medium|high", "evidence": "string" },
  "observations": [ { "class": "road|sidewalk|building_wall|vehicle|tree|vegetation|bare_ground|asphalt_concrete|bench|pole|stairs|ramp|crosswalk|other",
                      "description": "string", "certainty": "low|medium|high" } ],
  "obstacles": [ { "type": "string", "description": "string", "blocks_pedestrians": "yes|no|unknown" } ],
  "candidate_zones": [ { "description": "string", "location_hint": "string", "suggested_uses": ["intervention_id"] } ],
  "reference_candidates": [ { "object": "string", "why_useful": "string", "size_reliability": "low|medium" } ],
  "recommended_interventions": [ { "intervention_id": "planting|tree_planting|permeable_paving|rain_garden|shade_structure|accessible_walkway|seating|bike_parking",
                                   "rationale": "string", "conditions": ["string"] } ],
  "sustainability_issues": [ { "issue": "string", "evidence": "string" } ],
  "unknowns": [ "string" ]
}
```

**Sistem talimatının çekirdeği:** "Yalnızca fotoğrafta açıkça görünenleri bildir. Görünmeyen veya emin olmadığın her şeyi `unknowns` içine yaz. Hiçbir uzunluk, alan, adet veya yüzde tahmini yapma. Müdahaleleri yalnız verilen listeden seç. Türkçe yaz."

**Kullanıcı düzeltmesi:** Sonuç kartında alan tipi açılır menüyle değiştirilebilir, engeller onay kutularıyla çıkarılıp eklenebilir. Senaryo motoru düzeltilmiş halini kullanır; `source: 'user'` olarak işaretlenir.

**Ölçüm önceliği** (`shared/src/measurements.ts`): saha ölçüsü > harita çizimi > kalibre fotoğraf (P1) > AI gözlemi. İki kaynak %15'ten fazla ayrışırsa `conflict_with` doldurulur, yüksek öncelikli değer kullanılır, kullanıcıya çelişki gösterilir; ortalama alınmaz.

**P1'e kalanlar:** fotoğraf üzerinde kutu işaretleme (modelin koordinat döndürmesi güvenilir değilse gösterilmez), aynı düzlemde bilinen uzunlukla kalibrasyon, EXIF konum önerisi, çoklu fotoğraf. P0'da fotoğraf kesinlikle metre üretmez.

## Harita, uydu ve geometrik ölçüm

Normal harita OpenStreetMap standart karolarıyla ilk dakikadan çalışır; uydu katmanı bir anahtar gerektirir ve koşullu P0'dır. Uydu yoksa ürün eksiksiz çalışır, çünkü tüm ölçümler çizilen koordinatlardan hesaplanır, görüntüden değil.

| Katman | Sağlayıcı | Koşul (doğrulandı) | Karar |
| --- | --- | --- | --- |
| Normal harita | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | Ücretsiz, anahtarsız; görünür "© OpenStreetMap contributors" atfı, Referer korunur, toplu indirme/önceden yükleme yasak; SLA yok ([politika](https://operations.osmfoundation.org/policies/tiles/)) | P0 varsayılan |
| Uydu, 1. tercih | Esri World Imagery (ArcGIS Location Platform) | API anahtarı ve hesap gerekir ([SSS](https://developers.arcgis.com/esri-leaflet/faq/)); fiyat sayfası 2M ücretsiz karo listeler ([fiyat](https://location.arcgis.com/pricing/)); Esri atfı | Faz 0'da hesap açılır |
| Uydu, 2. tercih | MapTiler Cloud Satellite | Ücretsiz plan ticari olmayan/prototip için, 5.000 harita oturumu/ay, logo zorunlu; uydu katmanının ücretsiz planda olup olmadığı sayfada yazılmıyor ([fiyat](https://www.maptiler.com/cloud/pricing/)) | Esri olmazsa denenir |
| Konum arama | Nominatim | En fazla 1 istek/sn, otomatik tamamlama yasak, uygulamayı tanıtan User-Agent, önbellek önerilir ([politika](https://operations.osmfoundation.org/policies/nominatim/)) | Sunucudan, "Ara" tuşuyla |

Uydu karo URL'si ve anahtar `.env` içinde tutulur (`SATELLITE_TILE_URL`, `SATELLITE_API_KEY`); `/api/health` yanıtı uydu yapılandırılmamışsa arayüz katman düğmesini gizler. Anahtar tarayıcıya giden karo URL'sinde görüneceğinden, sağlayıcı panelinde alan adı (referrer) kısıtlaması açılır. Harita köşesinde "Uydu görüntüsü tarihi bilinmiyor; sınır kadastro parseli değildir" notu sabit durur.

### Geometri algoritmaları (`shared/src/geometry.ts`)

Tüm koordinatlar WGS84 GeoJSON'dur. Turf.js alanı küresel yaklaşımla, uzunluğu büyük daire mesafesiyle hesaplar; pilot ölçeğindeki (< 5 ha) hatası çizim hatasının yanında ihmal edilebilir. Kabul testi bunu sayıyla doğrular.

**Çokgen modu (boş arazi)**

1. Doğrulama: en az 3 farklı köşe, `turf.kinks` ile kendini kesmeme, alan > 1 m² ve < 50.000 m² (pilot sınırı). Hata → 422 ve Türkçe düzeltme mesajı.
2. Korunan alanlar: her korunan çokgen doğrulanır, `turf.union` ile birleştirilir (çakışma iki kez düşülmez), `turf.intersect` ile sahaya kırpılır. Saha dışında kalan kısım uyarı üretir.
3. Aday alan:

```latex
A_{aday} = A(S) - A\big(S \cap \textstyle\bigcup_i K_i\big)
```

Korunan alan sahanın tamamını kaplarsa aday alan 0'dır ve senaryo motoru "geçerli çözüm yok" der.

**Koridor modu (sokak/cadde)**

1. Kullanıcı kesitin merkez çizgisini (LineString) çizer: uzunluk L = `turf.length`.
2. Kaldırım genişliğini en az 2 noktada enkesit çizgisiyle ölçer (çizgiye dik çizilmesi istenir) veya sahada ölçtüğü değeri girer. Saha ölçüsü varsa önceliklidir.
3. Engeller (bina girişi, direk, durak, otopark girişi) merkez çizgi üzerinde metre aralığı olarak işaretlenir; aralıklar birleştirilir, etkin uzunluk L\_e = L − birleşik engel uzunluğu.
4. Genişlik değişkense tek sabit değer varsayılmaz. P0 temkinli yöntemi kullanır ve aralığı gösterir:

```latex
w_{aday} = \max\big(0,\; \min_j w_j - w_{yaya} - w_{tampon}\big), \qquad A_{aday} = L_e \cdot w_{aday}
```

Örnek (gereksinim §10): L = 20 m, w = 2,6 m, w\_yaya = 1,8 m, w\_tampon = 0,2 m → w\_aday = 0,6 m, A\_aday = 12 m². Ayrıca en geniş ölçüyle iyimser değer "üst sınır" olarak tabloda gösterilir, senaryoda kullanılmaz.

5. Kullanıcı aday şeridi ayrıca çokgen olarak çizerse, çokgen alanı da hesaplanır ve ölçüm çelişkisi kuralı uygulanır.

**Taşma kontrolü:** senaryo müdahaleleri alan bütçesi olarak üretildiğinden P0'da çizim dışına yerleşim olmaz; toplamın aday alanı aşmaması deterministik olarak denetlenir. Gerçek şekle sığma (yerleşim) P1'dir ve sonuç ekranı bunu "dağılım şeması, yerleşim değil" diye etiketler.

## İklim ve bitki uygunluğu motoru

İklim özeti, Open-Meteo'nun ERA5 tabanlı tarihsel verisinden son 10 tam yılın günlük değerleriyle hesaplanır; bitki önerisi LLM'den değil, kaynaklı küçük bir katalogdan deterministik filtreyle gelir.

**Veri çekme (`server/src/services/openMeteo.ts`)** — [Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api):

```
GET https://archive-api.open-meteo.com/v1/archive
  ?latitude=41.01&longitude=28.98
  &start_date=2016-01-01&end_date=2025-12-31
  &daily=temperature_2m_max,temperature_2m_min,precipitation_sum,et0_fao_evapotranspiration
  &models=era5&timezone=auto
```

- ERA5 \~25 km ızgaralıdır ve 1940'tan beri vardır; doküman çok yıllık analiz için tutarlılık açısından yalnız ERA5/ERA5-Land kullanılmasını önerir. Kentsel ısı adası ve mikroklima yansımaz; sonuç ekranında bu not görünür.
- Koşullar ([terms](https://open-meteo.com/en/terms)): ücretsiz API yalnız ticari olmayan kullanım içindir (hackathon prototipi uygun, ticari ürün ücretli plan ister), anahtarsız, 600 çağrı/dk ve 10.000 çağrı/gün, CC BY 4.0 atfı zorunlu.
- Yanıt `server/data/cache/climate-<lat2>-<lon2>.json` olarak önbelleğe yazılır (0,01° yuvarlama). Demo konumları önceden önbelleğe alınır, böylece sahnede ağ gerekmez.
- Hata veya eksik veri: `climate = null`, uyarı gösterilir, bitki filtresi iklim koşulunu "doğrulanamadı" sayar ve tüm adaylar en fazla `conditional` olur. Hayali değer üretilmez.

**Göstergeler (`shared/src/climate.ts`, saf fonksiyon):** yıllık ortalama yağış (mm), Haziran–Ağustos yağışı, en sıcak ayın ortalama maksimumu, en soğuk ayın ortalama minimumu, 10 yıllık mutlak minimum (soğuk dayanımı için), yılda ortalama 30 °C üstü gün sayısı, kuraklık indeksi = yıllık yağış / yıllık ET0. Eksik günler %10'u aşarsa ilgili gösterge `null` olur.

**Katalog (`server/data/catalog/plants.json`)**: 12–20 kayıt, tercihen tek tür yerine kategori + 1–2 örnek tür. Her sayısal alan bir kaynak URL'si taşır; kaynaksız değer `null` kalır ve o kayıt adet hesabına girmez. Bu katalog bir insanın işidir; AI ajanı yalnız şemayı ve doğrulayıcıyı yazar, değerleri uydurmaz.

```json
{ "id": "groundcover_drought", "name_tr": "Kuraklığa dayanıklı yer örtücü", "example_species": ["..."],
  "type": "tree|shrub|groundcover|grass|perennial",
  "mature_width_m": null, "min_strip_width_m": null, "spacing_m": null,
  "min_temp_c": null, "water_need": "low|medium|high|null", "light": ["sun","part"],
  "maintenance": "low|medium|high|null", "native_tr": "yes|no|unknown",
  "invasive_risk": "yes|no|unknown", "allergen_note": null,
  "sources": [{ "field": "min_temp_c", "url": "..." }] }
```

**Filtre kuralları (`shared/src/plants.ts`)** — her kural bir `reasons[]` satırı üretir:

| Kural | Koşul | Sonuç |
| --- | --- | --- |
| Soğuk | `min_temp_c` > `abs_min_c` + 2 °C pay | `excluded` |
| Su | `water_need = high` ve kuraklık indeksi < 0,5 ve sulama ≠ evet | `excluded` |
| Genişlik | `min_strip_width_m` > aday şerit genişliği (koridor) | `excluded`; dar koridorda ağaç zorlanmaz |
| Işık | Kullanıcı ışığı biliniyor ve kayıtta yoksa | `excluded` |
| İstilacı | `invasive_risk = yes` | `excluded` |
| Bilinmeyen | İlgili alan `null` veya iklim yok | `conditional` + "doğrulanmadı" |
| Altyapı | Toprak, kök alanı, yer altı hatları bilinmiyor (P0'da hep) | Tüm öneriler "saha kontrolü gerekir" koşulu taşır |

**Dikim adedi:** her engelsiz aralık için ayrı hesaplanıp toplanır; `spacing_m` `null` ise adet `null`'dır.

```latex
n_k = \begin{cases} \left\lfloor \dfrac{\ell_k - 2c}{s} \right\rfloor + 1 & \ell_k \ge 2c \\ 0 & \text{aksi halde} \end{cases} \qquad n = \sum_k n_k
```

(ℓ\_k: k. engelsiz aralığın uzunluğu, c: uç boşluğu, s: dikim aralığı.) Çokgen modunda adet yerine m² verilir; ağaç adedi P1'deki yerleşim adımına kalır.

## Fiziksel kısıt ve senaryo optimizasyon motoru

Senaryo motoru, ölçülmüş aday alanı hedefe göre sabit şablonlarla müdahalelere dağıtır, sert kısıtları denetler ve geçersiz senaryoyu asla göstermez. "Optimizasyon" burada şeffaf kural + aday kombinasyon denetimidir; küresel optimum iddiası yoktur (gereksinim §9). LLM bu adımda çağrılmaz.

**Müdahale kataloğu (`interventions.json`)** — her kayıt: `id`, `name_tr`, `category` (planted | permeable | pedestrian | social | water), `min_area_m2`, `min_width_m`, `counts_as` (ör. bitkili yer örtücü hem planted hem permeable sayılır), `requires` (ör. `rain_garden` için yağış verisi ve drenaj bilinmiyorsa koşullu), `needs_permission` (ör. araç alanı dönüşümü). Minimum değerler "prototip parametresi" olarak etiketlenir, mevzuat iddiası taşımaz.

**Sert kısıtlar** (her biri `checks[]` içinde geçti/kaldı olarak görünür):

1. Σ ayrılan alan ≤ aday alan (1 m² yuvarlama toleranslı).
2. Korunan alan ve yaya geçiş genişliği (`pedestrian_clear_m`) hiçbir müdahaleye verilmez.
3. Her müdahale ya 0 ya da `min_area_m2` / `min_width_m` üzerindedir.
4. Müdahaleler birbirini dışlar; ortak kullanım (yer örtücü = bitkili + geçirgen) metriklerde `counts_as` ile modellenir, alan iki kez toplanmaz.
5. `needs_permission` müdahaleler yalnız kullanıcı izin verdiyse aday olur.
6. Altyapı/mülkiyet bilinmediğinden hiçbir senaryo "uygulamaya hazır" etiketi almaz; `conditions[]` her zaman saha kontrolünü içerir.

**Çokgen modu algoritması**

1. Hedef şablonundan pay vektörü alınır (tablo).
2. Pay × aday alan → ham dağılım. `min_area_m2` altında kalan müdahale 0'a çekilir, payı diğerlerine oransal dağıtılır; tekrar edilir (en fazla müdahale sayısı kadar tur).
3. Tam sayı m²'ye yuvarlanır, yuvarlama farkı en büyük kaleme eklenir; toplam aday alana eşittir.
4. Koşullu müdahale (ör. drenaj bilinmeyen yağmur bahçesi) senaryoda kalır ama `conditions[]`'a eklenir.
5. Kısıtlar denetlenir; geçersizse `valid: false` ve senaryo karşılaştırmada gösterilmez, nedeni açıklanır.

| Şablon (pay, %) | Yeşil/bitkili | Geçirgen yürüyüş yolu | Sosyal/oturma | Yağmur bahçesi |
| --- | --- | --- | --- | --- |
| Dengeli | 40 | 25 | 20 | 15 |
| Ekolojik | 55 | 15 | 10 | 20 |
| Sosyal/erişilebilirlik | 25 | 35 | 35 | 5 |

Bu paylar başlangıç tasarım parametresidir; sonuç ekranında ayarlanabilir kaydırıcı P1'dir. Gereksinim §10 örneği (520 m²) dengeli şablonda 208 / 130 / 104 / 78 m² verir ve testte kullanılır.

**Koridor modu algoritması** — aday şerit genişliği w\_aday'a göre katalogdan uyan müdahaleler sıralanır:

- w\_aday ≥ ağaç kategorisinin `min_strip_width_m` değeri (katalogdan, kaynaklı) → ağaç çukuru + yer örtücü, adet formülle.
- w\_aday ≥ çalı min. genişliği → çalı şeridi.
- w\_aday ≥ yer örtücü / geçirgen şerit min. genişliği → yer örtücü veya geçirgen zemin.
- Aksi halde: "Bu kesitte yaya geçişini koruyarak bitkilendirme alanı yok" + düşük alanlı alternatif (ör. mevcut zeminin geçirgen kaplamayla değişimi, koşullu). Araç şeridi dönüşümü yalnız izinle.

Senaryolar: **Ekolojik** = etkin uzunluğun tamamına en geniş uygun bitkili çözüm. **Sosyal** = yaya genişliği +0,3 m artırılır (kullanıcı ayarlar), kalan şeritte geçirgen zemin + uygunsa belirli aralıklarla oturma. **Dengeli** = ikisinin ortası. En az iki geçerli senaryo yoksa motor bunu açıkça söyler; sahte ikinci senaryo üretilmez.

**Skor** (isteğe bağlı gösterim, formül ekranda yazılı):

```latex
S = \frac{w_1 \cdot A_{bitkili} + w_2 \cdot A_{ge\c{c}irgen} + w_3 \cdot A_{yaya} + w_4 \cdot A_{sosyal}}{A_{aday}}
```

Ağırlıklar hedefe göre sabittir (dengeli 0,25'er; ekolojik 0,4/0,3/0,15/0,15; sosyal 0,15/0,15/0,35/0,35). Skor yalnız aynı alandaki senaryoları sıralamak içindir, sürdürülebilirlik sertifikası değildir. Karbon, sıcaklık düşüşü ve su tutma rakamları verilmez.

## Modüller arası veri akışı

Üç girdi birbirinden bağımsız işlenir, tek analiz kaydında birleşir ve ancak kullanıcı ölçüleri ve AI sınıflandırmasını onayladıktan sonra senaryo motoruna gider.

```mermaid
flowchart TD
  D[Harita çizimi<br/>çizgi, çokgen, korunan alan] --> G[Geometri motoru<br/>shared/geometry.ts]
  F[Saha fotoğrafı<br/>JPEG 1600 px, EXIF silinir] --> A[Görsel AI servisi<br/>Gemini / Groq, JSON şema]
  L[Konum] --> C[İklim servisi<br/>Open-Meteo ERA5, 10 yıl]
  G --> M[Doğrulama ve birleştirme<br/>tek Analysis kaydı]
  A --> M
  C --> M
  M --> P[Bitki/müdahale filtresi<br/>shared/plants.ts]
  K[Kaynaklı katalog] --> P
  P --> S[Senaryo motoru<br/>şablon + sert kısıtlar]
  T[Kullanıcı tercihleri] --> S
  S --> R[Sonuç ekranı]
```

AI sahayı anlar; ölçüm, kısıt ve senaryo deterministik koddan gelir. Bir servis düşerse ilgili alan `null` kalır, geometri ve senaryo yine çalışır.

Sıra: (1) konum seçilir ve analiz oluşturulur; iklim isteği hemen arka planda başlar. (2) Çizim kaydedilince geometri ölçümleri döner. (3) Fotoğraf yüklenince AI çıktısı döner. (4) Kullanıcı ölçüm tablosunu ve AI sınıflandırmasını onaylar veya düzeltir. (5) Senaryo isteği filtre ve motoru çalıştırır; sonuç ekranı tek `Analysis` kaydından çizilir. 2, 3 ve iklim adımları paralel yürür; biri başarısızsa ilgili alan `null` kalır ve uyarı gösterilir.

## Test senaryoları

Hesap motorları Vitest birim testleriyle, servisler sahte (mock) yanıtlarla, uçtan uca akış ise iki gerçek alanla elle test edilir. Her satır gereksinim §15'teki bir kabul kriterine bağlanır.

| # | Test | Girdi | Beklenen | Kabul kriteri |
| --- | --- | --- | --- | --- |
| T1 | Dikdörtgen alan | İstanbul yakınında 20 × 8 m yerel dikdörtgen (köşeler metre ofsetinden üretilir) | 160 m² ± %0,5 | 1 |
| T2 | Çizgi uzunluğu | 100 m'lik doğu-batı çizgisi | 100 m ± %0,5 | 1 |
| T3 | Geçersiz çokgen | Kendini kesen "papyon" çokgen; 2 köşeli çokgen | 422 + Türkçe mesaj | 2 |
| T4 | Negatif / sıfır ölçü | Kaldırım genişliği −0,5 m veya 0 | Reddedilir | 2 |
| T5 | Korunan alan taşması | Sahanın dışına taşan korunan çokgen | Kırpılır + uyarı | 2 |
| T6 | Çakışan korunan alanlar | Kesişen iki 50 m² kare (10 m² ortak) | Korunan = 90 m² | 6 |
| T7 | Koridor örneği | L 20, w 2,6, yaya 1,8, tampon 0,2 | w\_aday 0,6 m, 12 m² | 1, 6 |
| T8 | Dar koridor | w 1,9, yaya 1,8, tampon 0,2 | w\_aday 0, "alan yok" mesajı, geçerli senaryo yok | 6 |
| T9 | Engel aralıkları | L 30; engeller \[5–8\], \[7–10\] | L\_e = 25 m (birleştirilmiş) | 6 |
| T10 | Dikim adedi | ℓ 10 m, c 1, s 2 | n = 5; `spacing_m` null → null | 5 |
| T11 | Çokgen senaryo | Aday 520 m², dengeli | 208/130/104/78, toplam 520 | 6, 7 |
| T12 | Min. alan altı | Aday 40 m², yağmur bahçesi min 10 m², pay %5 | Yağmur bahçesi 0, payı dağıtılır, toplam 40 | 6 |
| T13 | İklim göstergeleri | Sabit 2 yıllık sentetik günlük seri | Bilinen ortalamalar; %10 eksik günde gösterge null | 5 |
| T14 | Bitki filtresi | abs\_min −8 °C, bitki min\_temp −5 °C | `excluded`, gerekçe metni | 5 |
| T15 | AI geçersiz JSON | Mock: bozuk yanıt iki kez | `status: failed`, sunucu çökmez | 3, 8 |
| T16 | AI dış katalog | Mock: `intervention_id: "fountain"` | Zod reddeder, 1 yeniden deneme | 3 |
| T17 | Open-Meteo hatası | Mock: 500 / zaman aşımı | `climate: null`, bitkiler `conditional`, senaryo yine üretilir | 5, 8 |
| T18 | Gerçek AI duman testi | Ekibin kendi çektiği 1 sokak fotoğrafı | Şemaya uygun JSON, `unknowns` dolu | 3 |
| E2E-1 | Sokak akışı | Gerçek sokak: çizim + fotoğraf + iklim | 2+ geçerli senaryo, kesit SVG | 1, 3, 4, 5, 6, 7 |
| E2E-2 | Boş arazi akışı | Gerçek arazi: çokgen + korunan alan + fotoğraf | 2+ geçerli senaryo, dağılım şeması | 1, 4, 6, 7 |
| E2E-3 | Ağ kesintisi | Wi-Fi kapalıyken demo | Önbellekten iklim, AI "yapılamadı", uygulama çökmez; demo yedeği "Kayıtlı demo" rozetli | 8 |

T1 için toleransın gerekçesi: Turf küresel alan formülü kullanır; 20 × 8 m ölçeğinde fark binde birin altındadır, %0,5 güvenli üst sınırdır ve test raporunda yazılır.

## Geliştirme sırası, görev dağılımı ve MVP yol haritası

Sıra gereksinim §16 ile aynıdır: önce tek bir uçtan uca akış (sokak), sonra ikinci geometri modu (arazi), en son görsellik. Her faz bir kapıyla biter; kapı geçilmezse sonraki faza kapsam daraltılarak geçilir.

| Saat (İstanbul) | Faz | İçerik | Bitişteki kapı |
| --- | --- | --- | --- |
| 12 Ara 14:30–15:30 | F0 Doğrulama ve iskelet | anahtarlar, uydu hesabı, repo iskeleti, AI duman testi | G0: AI JSON çalışıyor |
| 15:30–19:30 | F1 Motorlar, harita, servisler (paralel) | shared motorlar + testler, harita/çizim, AI ve iklim servisleri | (17:30 ara kontrol) |
| 19:30–23:30 | F2 Uçtan uca sokak akışı | sihirbaz bağlanır, gerçek sokakla ilk tam analiz | **G1: sokak uçtan uca (kritik)** |
| 23:30–02:30 | F3 Arazi akışı ve dayanıklılık | çokgen + korunan alan, hata durumları, sonuç ekranı | G2: iki alan tipi çalışıyor |
| 02:30–07:00 | Dinlenme (vardiyalı) | herkes en az 3–4 saat uyur; yeni kod yazılmaz | — |
| 13 Ara 07:00–10:00 | F4 Cila ve demo kayıtları | kesit/dağılım şeması, README, kayıtlı demo JSON'ları | G3: 10:00 kod dondurma |
| 10:00–12:30 | F5 Sunum ve teslim | slaytlar, 12:00 prova, 12:30 teslim (resmi son 13:00) | — |

**Bugün mutlaka:** iki gerçek demo alanının (bir sokak kesiti, bir boş arazi) saha fotoğrafları İstanbul'da gün batmadan (yaklaşık 16:40) çekilmeli ve kaldırım genişliği şerit metreyle ölçülmeli. Saha ölçüsü, ölçüm önceliğinde 1. sıradadır ve demoda harita ölçümünü doğrular. Fotoğraflarda yüz ve plaka olmamasına dikkat edilir.

**Kapsam daraltma kuralları:** G0 geçilmezse (AI API erişimi yok) başka bir sağlayıcı denenir; o da yoksa fotoğraf adımı "AI yapılandırılmadı" uyarısıyla atlanır ve bu jüriye açıkça söylenir. G1 geçilmezse arazi modu yalnız çokgen alan + tek senaryoya iner. G2 geçilmezse arazi demosu kayıtlı örnekle gösterilir. G3 sonrası yalnız hata düzeltmesi yapılır.

**Görev dağılımı** (3 kişi; P1 = arayüz, P2 = sunucu, P3 = çekirdek; her kişi kendi ajan görevlerini yürütür):

| Rol | F0 | F1 | F2 | F3 | F4–F5 |
| --- | --- | --- | --- | --- | --- |
| P1 · Arayüz (client/) | Vite iskeleti | Harita, katmanlar, çizim, konum adımı (C3, C4) | Sihirbaz ve API bağlantısı (C8) | Sonuç ekranı, kesit SVG, dağılım çubuğu (C9) | Arayüz cilası, demo modu |
| P2 · Sunucu + AI + iklim (server/) | Anahtarlar, AI duman testi | Express, store, AI servisi, Open-Meteo, Nominatim (C5, C6) | Endpoint entegrasyonu, hata biçimi | Hata/kısmi sonuç, demo JSON kaydı (C10) | README, kurulum |
| P3 · Çekirdek + veri + sunum (shared/) | Monorepo + şemalar (C1) | Geometri, iklim, bitki, senaryo motorları + testler (C2, C7) | Katalog değerleri ve kaynakları (elle) | E2E testler, gerçek alan analizleri | Sunum, prova |

Bağımlılıklar: C1 (şemalar) her şeyden önce biter, çünkü tüm görevler o tiplere dayanır. C2 ve C7 sunucudan bağımsızdır; C8 için C5 ve C3 gerekir; C9 için C7 gerekir.

## Ajan görev promptları (C1–C10)

On görev, bağımlılık sırasına göre numaralandırılmıştır; her biri tek bir PR'dır ve kendi kabul testini içerir. Her promptun başına aşağıdaki ortak bağlam eklenir; repoya `docs/URBAN2053_Urun_Gereksinimleri.md` ve bu planın Markdown hali konduğu için her AI ajanı ikisini de okuyabilir.

```text
ORTAK BAĞLAM: URBAN2053, npm workspaces monoreposu (client: React+Vite+TS, server: Express+TS, shared: saf TS).
Kurallar: tüm sayısal alanlar SI biriminde ve adında birimiyle (length_m, area_m2); bilinmeyen değer null, asla 0.
shared içinde fetch/fs/Date.now/Math.random yok. LLM hiçbir metrik değer üretmez. Kullanıcıya giden metinler Türkçe.
API anahtarları yalnız server/.env içinde; .env asla commit edilmez. Yeni bağımlılık eklemeden önce gerekçe yaz.
Her görev Vitest testleriyle biter ve `npm test` yeşil olmalıdır.
```

**C1 · Monorepo iskeleti ve şemalar** (F0, P3)

```text
Boş repoda npm workspaces monoreposu kur: client (Vite React TS), server (Express TS, tsx ile dev), shared (TS kütüphane).
Kök scriptler: dev (server+client birlikte, concurrently), test (vitest tüm workspaceler), build.
Mevcut .gitignore, .env.example, AGENTS.md ve docs/ dosyalarını koru (silme, üzerine yazma);
kök README.md'ye yalnız kurulum ve komutlar bölümünü ekle. Lisans ekip kararıdır, sorulmadan ekleme.
shared/src/schemas.ts: plandaki Analysis, SiteGeometry, DesignParams, Measurement, ClimateSummary, PlantCandidate,
Scenario ve hata biçimi için Zod şemaları + z.infer tipleri. DesignParams varsayılanları: pedestrian_clear_m 1.8,
buffer_m 0.2, end_clearance_m 1.0, allow_vehicle_conversion false.
Kabul: npm install && npm test && npm run dev çalışır; örnek geçerli/geçersiz Analysis için şema testleri.
```

**C2 · Geometri motoru** (F1, P3)

```text
shared/src/geometry.ts yaz (Turf.js): validatePolygon (>=3 köşe, turf.kinks yok, 1 < alan < 50000 m2),
polygonAreaM2, lineLengthM, protectedAreaWithinSite (union ile çakışmaları bir kez say, intersect ile sahaya kırp,
taşma varsa uyarı döndür), candidateAreaPolygon, mergeIntervals, effectiveLength, corridorCandidate
(min genişlik - yaya - tampon, max(0, ...); ayrıca max genişlikle üst sınır), plantingCount (aralık başına
floor((l-2c)/s)+1, s null ise null). shared/src/measurements.ts: ölçüm önceliği field>map>photo_calibrated>
ai_observation ve %15 üzeri farkta conflict_with doldurma (ortalama alma).
Kabul: plandaki T1–T10 testleri (20x8 m dikdörtgen 160 m2 ±%0,5, köşeleri metre ofsetinden üret).
```

**C3 · Harita ve katmanlar** (F1, P1)

```text
client/src/map/MapView.tsx: react-leaflet harita. Varsayılan katman https://tile.openstreetmap.org/{z}/{x}/{y}.png,
görünür "© OpenStreetMap contributors" atfı. /api/health satellite_configured true ise uydu katmanını (URL
sunucudan gelir) katman seçiciye ekle, kendi atfıyla. Harita köşesine "Sınır kadastro parseli değildir" notu.
LocationStep: arama kutusu + Ara düğmesi (otomatik tamamlama YOK) /api/geocode çağırır; haritaya tıklayınca
konum seçilir; seçilen enlem/boylam gösterilir.
Kabul: uydu yapılandırılmamışken düğme görünmez; konum seçimi state'e yazılır.
```

**C4 · Çizim aracı** (F1, P1)

```text
client/src/map/drawTools.ts + DrawStep.tsx: Leaflet-Geoman (ücretsiz sürüm; lisansı README'ye yaz) ile iki mod.
Koridor: merkez çizgisi (1 LineString), enkesit çizgileri (>=2 LineString), engel aralıkları için tablo
(start_m, end_m, neden) ve saha ölçüsü girişi. Çokgen: saha sınırı (1 Polygon) + korunan alanlar (n Polygon).
Çizerken shared/geometry ile anında metre/m2 göster. Kaydet -> PUT /api/analyses/:id/geometry, 422 mesajını göster.
Kabul: çizim düzenlenip silinebilir; geçersiz çokgende kaydet düğmesi Türkçe hata gösterir.
```

**C5 · Sunucu çekirdeği ve endpointler** (F1, P2)

```text
server/src: Express uygulaması, store.ts (Map<id, Analysis>, saveDemo/loadDemo JSON), routes/analyses.ts,
routes/catalog.ts, routes/geocode.ts. Plandaki endpoint tablosunun tamamını uygula; gövdeleri shared Zod
şemalarıyla doğrula; hata biçimi { error: { code, message_tr, details } }. Geometri endpointi ölçümleri
shared/geometry ile SUNUCUDA yeniden hesaplar. Nominatim servisi: 1 istek/sn kuyruğu, APP_CONTACT içeren
User-Agent, dosya önbelleği. Open-Meteo servisi (server/src/services/openMeteo.ts): archive-api.open-meteo.com/v1/archive,
son 10 tam yıl, models=era5, timezone=auto, dosya önbelleği (0.01 derece), özet için shared summarizeClimate. /api/health { ok, ai_configured, satellite_configured }.
Kabul: supertest ile her endpoint için mutlu yol + 1 hata testi; geometri olmadan senaryo isteği 409.
```

**C6 · AI fotoğraf servisi** (F1, P2)

```text
shared/src/aiSchema.ts: plandaki fotoğraf analizi şeması (Zod; tüm alanlar required, additionalProperties false,
sayısal alan yok, intervention_id katalog enum'u). server/src/services/ai/: PhotoAnalyzer arayüzü + gemini (@google/genai, inlineData görsel
responseMimeType application/json + responseJsonSchema), groq (qwen/qwen3.8-27b, json_schema strict) ve mock
sağlayıcıları; seçim process.env.AI_PROVIDER, model GEMINI_MODEL / GROQ_MODEL. Planda verilen sistem talimatını
kullan. Yanıtı Zod ile yeniden doğrula; başarısızsa 1 kez tekrar dene, sonra { status: 'failed' } döndür.
multer memoryStorage, yalnız image/jpeg ve image/png, en fazla 8 MB, fotoğraf diske yazılmaz.
Kabul: mock ile T15, T16; GEMINI_API_KEY varsa gerçek tek fotoğrafla duman testi (T18) ayrı script olarak.
```

**C7 · İklim, bitki filtresi ve senaryo motoru** (F1, P3)

```text
shared/src/climate.ts: Open-Meteo daily JSON'dan ClimateSummary (yıllık yağış, yaz yağışı, en sıcak ay ort. max,
en soğuk ay ort. min, mutlak min, 30C üstü gün/yıl, yağış/ET0); eksik gün >%10 ise gösterge null.
(Open-Meteo'dan veri çeken servis P2'nindir, C5'te yazılır; burada yalnız yanıt tipini ve özetleme fonksiyonunu yaz.) shared/src/plants.ts: plandaki filtre tablosu, reasons[] metinleri.
shared/src/scenarios.ts: çokgen şablonları (dengeli 40/25/20/15, ekolojik 55/15/10/20, sosyal 25/35/35/5), min alan
altını sıfırlayıp yeniden dağıtma, yuvarlama, sert kısıt checks[], koridor eşik mantığı, şeffaf skor + formula.
Kabul: T11–T14 ve T17; geçersiz senaryo hiçbir zaman valid true dönmez.
```

**C8 · Sihirbaz ve API bağlantısı** (F2, P1)

```text
client/src/App.tsx: useReducer ile 5 adımlı sihirbaz (Konum, Çizim, Fotoğraf, Tercihler, Sonuç), ileri/geri,
her adımda yükleniyor/hata durumu. api.ts fetch sarmalayıcıları. PhotoStep: lib/imageResize.ts ile canvas
üzerinden en uzun kenar 1600 px JPEG (EXIF silinir), kişisel veri uyarısı, yükle. AI sonucu kartı: alan tipi
açılır menüyle düzeltilebilir, engeller onay kutusuyla çıkarılabilir (PATCH observations). PreferencesStep:
hedef, yaya genişliği, tampon, sulama, ışık, araç alanı izni; "prototip parametresi, mevzuat değil" etiketi.
Kabul: gerçek sunucuyla sokak akışı baştan sona tamamlanır (E2E-1); AI hatasında akış devam eder.
```

**C9 · Sonuç ekranı** (F3, P1)

```text
client/src/results: MeasurementTable (değer, birim, yöntem, kaynak, belirsizlik, çelişki rozeti),
ClimateCard (göstergeler, dönem, "Open-Meteo / ERA5, CC BY 4.0" atfı, ~25 km notu), ScenarioCompare
(yan yana m2 tablosu, checks listesi, koşullar, skor + formül), CrossSection.tsx (koridor: bina | yaya | tampon |
aday şerit | yol, ölçekli SVG, önce/sonra), AllocationBar.tsx (çokgen: önce/sonra yığınlı çubuk, "dağılım
şeması, yerleşim değil" etiketi), SourcesPanel (kaynaklar, varsayımlar, bilinmeyenler, saha kontrolleri).
Durum renk dışında metinle de gösterilir; klavyeyle gezilebilir.
Kabul: iki demo JSON'u ile ekran doğru çizilir; null alanlar "bilinmiyor" yazar, 0 yazmaz.
```

**C10 · Dayanıklılık ve demo modu** (F3–F4, P2)

```text
Her dış çağrıya zaman aşımı (AI 45 sn, Open-Meteo 15 sn, Nominatim 10 sn). Hata durumunda alan null + Türkçe
uyarı; sunucu asla çökmez. Gerçek analiz tamamlanınca "Demo olarak kaydet" (server/data/demo/*.json, is_demo
true). /api/demo/:name ve arayüzde "Kayıtlı demo" rozeti. Demo konumları için iklim önbelleğini önceden doldur.
README: kurulum, .env, atfılar (OSM, Open-Meteo, uydu sağlayıcısı), bilinen sınırlar.
Kabul: E2E-3 (ağ kapalıyken uygulama açılır, kayıtlı demo gösterilir, canlı sonuç gibi sunulmaz).
```

AI ajanlarıyla çalışırken: her görevden sonra diff insan tarafından okunur, özellikle sayısal varsayılanlar ve katalog değerleri. Ajanın bitki ölçüsü, mevzuat genişliği veya maliyet rakamı "tamamlaması" kabul edilmez.

## Riskler ve doğrulanan dış bağımlılıklar

En büyük risk teknik değil erişimdir: ücretsiz Gemini (veya Groq) anahtarı ilk saatte alınıp gerçek bir fotoğrafla denenmezse P0'ın fotoğraf adımı çalışmaz. ChatGPT Plus veya Codex aboneliği API erişimi sağlamaz (gereksinim §12); bu yüzden ücretsiz katmanlı sağlayıcılar seçildi.

| Risk | Etki | Önlem / yedek |
| --- | --- | --- |
| AI API anahtarı veya kota yok | Fotoğraf analizi çalışmaz | Faz 0'da ilk iş; servis katmanı tek dosya, gerekirse başka multimodal sağlayıcıya 1 saatte geçilir |
| Görsel girdi + strict JSON birlikte desteklenmeyebilir | Şema hataları | Gemini structured output sayfası görsel girdiyi açıkça anmıyor; G0 duman testi bunu doğrular, olmazsa JSON modu + Zod doğrulama |
| Uydu anahtarı alınamaz | Yalnız normal harita | Gereksinimde izin verilen yedek; ölçüm etkilenmez |
| OSM karoları engellenir | Harita boş | Karo URL'si yapılandırılabilir; uydu katmanı veya demo yedeği |
| Open-Meteo erişilemez | İklim yok | Demo konumları önbellekte; bitki önerileri koşullu |
| Katalog değerleri doğrulanamaz | Bitki listesi zayıf | Kategori düzeyinde kal, kaynaksız alan null; adet "bilinmiyor" |
| Sahne ağı kötü | Canlı demo aksar | Yerel çalıştırma, önbellek, etiketli kayıtlı demo |
| Zaman | P0 yetişmez | Kapı kuralları (yol haritası), F3 sonrası yeni özellik yok |

**Doğrulanan koşullar** (12 Aralık 2026 itibarıyla, aşağıdaki sayfalar açılarak okundu):

- [Open-Meteo Terms](https://open-meteo.com/en/terms): ücretsiz API yalnız ticari olmayan kullanım; 600/dk, 5.000/saat, 10.000/gün, 300.000/ay; anahtarsız; CC BY 4.0.
- [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api): `archive-api.open-meteo.com/v1/archive`; ERA5 0,25° (1940'tan beri), ERA5-Land 0,1°; ERA5 verisi yaklaşık 5 gün gecikmeli; çok yıllık analizde yalnız ERA5/ERA5-Land önerilir.
- [OSMF Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/): görünür atfı, geçerli Referer, toplu indirme ve önceden yükleme yasak, SLA yok.
- [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/): en fazla 1 istek/sn, otomatik tamamlama yasak, tanımlayıcı User-Agent, ODbL atfı.
- [Esri Leaflet SSS](https://developers.arcgis.com/esri-leaflet/faq/) ve [ArcGIS Location Platform fiyat](https://location.arcgis.com/pricing/): basemap için API anahtarı ve hesap gerekir; 2M ücretsiz basemap karosu listelenir (dönem sayfada açık yazılmamış).
- [MapTiler Cloud fiyat](https://www.maptiler.com/cloud/pricing/): ücretsiz plan prototip/ticari olmayan kullanım, 5.000 harita oturumu/ay, logo zorunlu; uydu katmanının bu planda olup olmadığı belirtilmemiş.
- [Gemini API fiyat](https://ai.google.dev/gemini-api/docs/pricing), [bölgeler](https://ai.google.dev/gemini-api/docs/available-regions?hl=tr), [structured output](https://ai.google.dev/gemini-api/docs/generate-content/structured-output?hl=en) ve [Groq vision](https://console.groq.com/docs/vision) / [limitler](https://console.groq.com/docs/rate-limits): P0'da kullanılan ücretsiz sağlayıcılar; ayrıntı Ekip sekmesinde. Aşağıdaki iki OpenAI kaynağı yalnız ücretli alternatif olarak kalır.
- [OpenAI Models](https://developers.openai.com/api/docs/models): güncel modeller görsel girdi kabul ediyor; GPT-6.2 Sol 1M token başına 2 $ girdi / 10 $ çıktı, GPT-6.1 Terra 1 $ / 5 $.
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs): Responses API'de `text.format` ile `json_schema` + `strict: true`; null alanlar tip birleşimiyle (`["string","null"]`); uygulama yine de ret, eksik yanıt ve iş kurallarını doğrulamalı.

**Doğrulanmayan ve Faz 0'da kontrol edilecekler:** Leaflet-Geoman ücretsiz sürüm lisansı ve özellikleri; Esri Static Basemap Tiles URL biçimi ve atfı (hesap açılınca); görsel girdiyle strict JSON'un birlikte çalışması; ekip büyüklüğü ve AI sağlayıcısı tercihi.
