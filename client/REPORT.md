# P1 · Arayüz — Geliştirme raporu

Bu dosya, bu parçada **yapılmış** geliştirmelerin kalıcı kaydıdır. Her tamamlanan görev veya birleşen PR için en üste
(Kayıtlar başlığının hemen altına) yeni bir kayıt eklenir. AI ajanı kullanıldıysa kaydı ajan yazar, insan kontrol eder.
Planlanan işler burada değil `TASKS.md` içindedir.

## Kayıt şablonu

```markdown
### GG Ara SS:DD · C? · kısa başlık
- **Yapan:** kişi adı (+ kullanılan ajan/araç)
- **PR / branch:** #.. / p1/c?-...
- **Ne yapıldı:** 1–3 cümle
- **Değişen dosyalar:** ...
- **Testler:** eklenen testler ve sonuç (ör. 12/12 geçti)
- **Elle doğrulama:** denenen adımlar
- **Sözleşme etkisi:** yok | S? değişti (CONTRACT_VERSION ..)
- **Varsayımlar / bilinmeyenler:** ...
- **Açık işler / riskler:** ...
```

## Kayıtlar

### 12 Ara 15:35 · C3 · Harita ve konum seçimi
- **Yapan:** Codex
- **PR / branch:** — / p1/c3-harita
- **Ne yapıldı:** OSM tabanlı Leaflet haritası, sunucu yapılandırmasına bağlı uydu katmanı, geocode araması ve haritaya tıklayarak konum seçimi eklendi. Seçilen konum enlem/boylam olarak gösteriliyor ve arama sonucu seçildiğinde harita konuma odaklanıyor.
- **Değişen dosyalar:** `client/src/api.ts`, `client/src/map/MapView.tsx`, `client/src/LocationStep.tsx`, `client/src/App.tsx`, `client/src/main.tsx`, `client/src/styles.css`, `client/src/__tests__/App.test.tsx`, `client/src/__tests__/api.test.ts`, `client/package.json`, `package-lock.json`
- **Testler:** Client Vitest: 4/4 geçti. Client production build geçti.
- **Elle doğrulama:** Vite arayüzü tarayıcıda açıldı; OSM haritası, katman düğmesi, arama alanı, OSM atfı ve kadastro uyarısı görüldü. Backend başlatma ortam kaynaklı `uv_os_get_passwd ENOMEM` hatası nedeniyle geocode ve gerçek health yanıtı ayrıca doğrulanamadı.
- **Sözleşme etkisi:** yok
- **Varsayımlar / bilinmeyenler:** Uydu karo alanları `/api/health` yanıtında `satellite_tile_url` ve `satellite_attribution` olarak opsiyonel kabul edildi; yapılandırma yoksa katman gizleniyor.
- **Açık işler / riskler:** Backend health/geocode endpointleri C5 ile tamamlanmalı; Leaflet-Geoman çizim araçları C4 kapsamındadır.
