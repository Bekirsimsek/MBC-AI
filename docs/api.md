# HTTP API (S3 sözleşmesi)

Yayıncı: **P2 · Sunucu**. Kullanan: **P1 · Arayüz**. Gövde ve yanıt tipleri S1 şemasıdır (`shared/src/schemas.ts`).
Bu dosya, endpoint uygulandıkça P2 tarafından örnek istek/yanıtlarla doldurulur. Değişiklik kuralları için
[contracts.md](contracts.md).

## Endpointler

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

## Hata biçimi

Tüm hatalar aynı biçimdedir:

```json
{ "error": { "code": "INVALID_GEOMETRY", "message_tr": "Çokgen kendini kesiyor. Lütfen sınırı yeniden çizin.", "details": {} } }
```

Bir alt servis (AI, iklim, geocode) başarısız olursa analiz kaydı bozulmaz: ilgili alan `null` kalır ve `warnings`
dizisine kullanıcıya gösterilecek Türkçe metin eklenir. AI hatası HTTP 200 + `status: "failed"` döner.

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

Henüz uygulanmış endpoint yok.
