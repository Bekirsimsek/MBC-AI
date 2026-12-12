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
