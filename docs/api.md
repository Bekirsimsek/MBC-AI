# HTTP API (S3 sözleşmesi)

Yayıncı: **P2 · Sunucu**. Kullanan: **P1 · Arayüz**. Gövde ve yanıt tipleri S1 şemasıdır (`shared/src/schemas.ts`).
Bu dosya, endpoint uygulandıkça P2 tarafından örnek istek/yanıtlarla doldurulur. Değişiklik kuralları için
[contracts.md](contracts.md).

## Endpointler

| Metot | Yol | Gövde / yanıt | Not |
| --- | --- | --- | --- |
| GET | `/api/health` | `{ ok, ai_configured, ai_mode, satellite_configured }` | `ai_mode`: `live` (anahtarlı model), `mock` (etiketli deneme), `off` (fotoğraf analizi çalışmaz). Arayüz uydu düğmesini ve fotoğraf adımı uyarısını buna göre gösterir |
| GET | `/api/geocode?q=` | `[{ label, lat, lon }]` | Nominatim vekili, 1 istek/sn, önbellek |
| GET | `/api/geocode/reverse?lat=&lon=[&detail=street]` | `{ label }` (ör. "Moda, Kadıköy, İstanbul"; `detail=street` ile `{ label, street_use, street_use_evidence }`: "Bahariye Caddesi, Moda Mahallesi, Kadıköy, İstanbul" ve tıklanan bina/yerin OSM etiketlerinden sokak bölgesi tahmini (`guessStreetUse`; bulunamazsa `null`)) | Seçilen nokta için bir kez (haritaya tıklama); ~100 m (cadde için ~10 m) yuvarlanmış önbellek, 1 istek/sn; yoksa 503 `REVERSE_GEOCODE_UNAVAILABLE` |
| POST | `/api/analyses` | `{ location, mode, goal }` → `Analysis` | Kimlik üretir |
| GET | `/api/analyses/:id` | `Analysis` |  |
| PUT | `/api/analyses/:id/geometry` | `{ geometry, params, field_measurements[] }` → `{ measurements, warnings }` | Geçersiz geometri 422 + Türkçe mesaj |
| POST | `/api/analyses/:id/photo` | multipart `photo` (JPEG/PNG, ≤ 8 MB) → `PhotoAnalysis` | AI hatasında 200 + `status: failed`. `width_estimates` (kaldırım ve yol, m) en düşük öncelikli ölçü olarak (`ai_observation`, "fotoğraftan tahmin, düşük güven") ölçülere eklenir |
| PATCH | `/api/analyses/:id/observations` | `{ area_type?, obstacles_removed?, obstacles_added? }` | Kullanıcı düzeltmesi |
| POST | `/api/analyses/:id/climate` | → `ClimateSummary` veya `null` + uyarı | Önbellek: koordinat 0,01°'ye yuvarlanır |
| POST | `/api/analyses/:id/scenarios` | `{ goal, params }` → `{ plant_candidates, scenarios }` | Geometri yoksa 409 |
| POST | `/api/analyses/:id/advice` | `{ place_label?, street_use_evidence? }` → `Advice` (`source: ai\|mock\|rules`, `comment_tr`, `recommendations_tr`, `fallback_reason_tr`) | Yalnız sokak. Sayılar motordan gelir; AI yanıtında rakam varsa reddedilir, anahtar yoksa etiketli kural özeti döner. Geometri yoksa 409, boş arazide 422 |
| POST | `/api/map/road-width` | `{ street: LineString }` (≤ 1500 m) → `{ road: RoadWidthEstimate \| null, street: MapStreetFacts }` | OpenStreetMap (Overpass) bina izlerinden binadan binaya yol genişliği ve sokağın etiketleri (taşıt yolu, kaldırım). Çizgi başına tek istek, önbellekli, en fazla 1 istek/sn, tanımlayıcı User-Agent. Harita verisi yoksa 503 |
| GET | `/api/catalog/plants`, `/api/catalog/interventions` | katalog JSON |  |
| GET | `/api/demo/:name` | `Analysis` (`is_demo: true`) | Arayüzde "Kayıtlı demo" rozeti |
| POST | `/api/analyses/:id/demo/:name` | gövdesiz → `Analysis` (`is_demo: true`), 201 | Yerel operatör işlemi; kimlik doğrulama yok, yalnız yerel ağda kullanın |
| GET | `/api/cities` | `[{ id, name_tr, fetched_at }]` | Şehir karnesi: `server/data/cities/*.json` önbelleğindeki şehirler (çevrimdışı çalışır) |
| GET | `/api/cities/:id` | `CityProfile` (`indicators[]`: değer, birim, dönem, kaynak, DSÖ düzeyi; `emission_groups`, `challenges`, `sources`) | Sayılar `buildCityProfile` ile hesaplanır; bilinmeyen değer `null`. Yoksa 404 `CITY_NOT_FOUND` |
| POST | `/api/cities/:id/plan` | gövdesiz → `CityPlan` (`source: ai\|mock\|rules`, `situation_tr`, `actions[]`: kapalı listeden `action_id`, dönem, gerekçe, dayandığı göstergeler, IPCC/DSÖ kaynakları) | AI yanıtında rakam, liste dışı eylem, ölçülen soruna karşılık gelmeyen eylem veya bilinmeyen gösterge varsa bir kez yeniden sorulur, sonra etiketli kural planı döner. Sunucu açıkken şehir başına bir AI yanıtı saklanır |

## Hata biçimi

Tüm hatalar aynı biçimdedir:

```json
{ "error": { "code": "INVALID_GEOMETRY", "message_tr": "Çokgen kendini kesiyor. Lütfen sınırı yeniden çizin.", "details": {} } }
```

Bir alt servis (AI, iklim, geocode) başarısız olursa analiz kaydı bozulmaz: ilgili alan `null` kalır ve `warnings`
dizisine kullanıcıya gösterilecek Türkçe metin eklenir. AI hatası HTTP 200 + `status: "failed"` döner.

İklim yanıtı senaryolardan sonra gelirse (`POST /api/analyses/:id/climate`) senaryolar silinmez: kayıtlı hedef ve
parametrelerle yeni iklim verisiyle yeniden hesaplanır. Yeniden hesaplama yapılamazsa (ör. katalog alınamadı) önceki
senaryolar kalır ve `warnings` dizisine bunu söyleyen Türkçe bir uyarı eklenir.

## Örnek istek ve yanıtlar

<!-- P2: her endpoint uygulandığında buraya bir örnek ekle. Şablon:

### POST /api/analyses
İstek:
```json
{ "location": { "lat": 41.0, "lon": 29.0, "label": null }, "mode": "corridor", "goal": "balanced" }
```
Yanıt (201):
```json
{ "id": "...", "...": "..." }
```
-->

### POST /api/analyses/:id/demo/:name

Tamamlanmış bir canlı analizin anlık görüntüsünü `server/data/demo/<name>.json` olarak kaydeder. Canlı analiz değişmez.
`name`: 1–80 karakter, yalnız ASCII harf, rakam, `_` ve `-`. Var olan demonun üzerine yazılmaz.

İstek: gövde yok.

```http
POST /api/analyses/0b6c…/demo/sokak-kadikoy
```

Yanıt (201): S1 `Analysis`, `is_demo: true` (geri kalan alanlar canlı analizle aynı).

```json
{ "id": "0b6c…", "is_demo": true, "mode": "corridor", "geometry": { "…": "…" }, "measurements": [ "…" ],
  "scenarios": [ { "id": "corridor-balanced", "valid": true, "…": "…" } ], "warnings": [ "…" ] }
```

Hatalar:

| Durum | `code` | `message_tr` |
| --- | --- | --- |
| 404 | `ANALYSIS_NOT_FOUND` | Analiz bulunamadı. |
| 400 | `INVALID_DEMO_NAME` | Demo adı geçersiz. |
| 409 | `DEMO_INCOMPLETE` | Demo kaydetmek için geometri, ölçüm ve geçerli senaryo gereklidir. |
| 409 | `DEMO_EXISTS` | Bu isimde demo zaten kayıtlı. Başka isim seçin. |
| 500 | `DEMO_SAVE_FAILED` | Demo dosyası kaydedilemedi. |

Kaydedilen demo `GET /api/demo/:name` ile okunur. Yeni demo JSON'ları `server/data/demo/.gitignore` ile dışlanır;
`main`'e konacak onaylı demolar `git add -f` ile bilinçli olarak eklenir.

Diğer endpointlerin örnekleri henüz eklenmedi.


## `POST /api/land-scan` · Uygun arazi taraması (12 Aralık, eklendi)

Bir dikdörtgen bölgeyi ızgaraya böler ve her hücreyi `agriculture | trees | unsuitable` olarak sınıflar. Ön taramadır,
kesin tespit değildir (toprak verisi yok). Sunucu bir Overpass isteği (su kaynakları bölgenin 1,5 km dışına kadar,
arazi kullanımı bölge içinde), bir Open-Meteo yükseklik isteği (en fazla 100 nokta) ve bölge merkezi için mevcut iklim
servisini çağırır; üçü de önbelleklidir. Hesap `shared/src/landScan.ts` içindeki `scanLand` ile yapılır.

İstek:

```json
{ "bbox": { "south": 39.575, "west": 32.14, "north": 39.5894, "east": 32.161 } }
```

Yanıt (kısaltılmış):

```json
{ "scan": { "area_km2": 2.88, "cell_size_m": 179, "rows": 9, "cols": 10,
  "counts": { "agriculture": 44, "trees": 28, "unsuitable": 18 },
  "cells": [ { "row": 0, "col": 0, "class": "agriculture", "elevation_m": 879, "slope_pct": 2, "water_distance_m": 140,
    "built_share": 0, "water_share": 0, "forest_share": 0, "farm_share": 1, "existing": "farmland",
    "reasons_tr": [ "Arazi hafif eğimli (yaklaşık %2 eğim); tarıma elverişli.", "Sulama suyuna yakın.", "…" ] } ],
  "climate_notes_tr": [ "…" ], "notes_tr": [ "Ön tarama, kesin tespit değil. …" ],
  "data_status": { "map": true, "elevation": true, "climate": true }, "parameters": [ "…" ] },
  "warnings": [] }
```

Yükseklik veya iklim alınamazsa tarama yine döner; `data_status` ilgili alanı `false` yapar ve `warnings` Türkçe açıklar.

| Durum | `code` | `message_tr` |
| --- | --- | --- |
| 400 | `INVALID_BBOX` | Taranacak bölgeyi kontrol edin. |
| 400 | `SCAN_AREA` | Bölge 4 km²'den büyük veya 0,01 km²'den küçük (mesaj alanı söyler). |
| 503 | `MAP_DATA_UNAVAILABLE` | Harita verisi alınamadı; arazi kullanımı bilinmeden tarama yapılamaz. |

## Kanıt ve ölçüm ekleri (13 Aralık, eklendi)

- `POST /api/satellite` yanıtına isteğe bağlı `ndvi` (Sentinel-2 L2A NDVI özeti: `status`, `scene_date`, `median`, `mean`, `p2`, `p98`, `class`, `class_tr`, `note_tr`), `soil` (SoilGrids 0–30 cm: `status` `ok|no_data|unavailable`, `clay_pct`, `sand_pct`, `silt_pct`, `ph`, `organic_carbon_g_per_kg`, `texture_tr`, `ph_class_tr`) ve `checks_tr` (yorumun ölçümle çeliştiği durumlar) eklendi.
- `POST /api/land-scan` yanıtına `ndvi` ve `soil` eklendi (bölge geneli; parça sınıflarını değiştirmez).
- `POST /api/analyses/:id/advice` yanıtına `recommendations_basis` eklendi: her öneri için `photo | map | regulation | plant_catalog | user_input | general` (`general` ekranda "Tahmin").
- `GET /api/health` yanıtına `earth_data` (NDVI ve toprak servisleri açık mı; `EARTH_DATA=off` ile kapanır) eklendi.
