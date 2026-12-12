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

### 12 Ara 16:30 · C4 · Çizim aracı
- **Yapan:** Codex
- **PR / branch:** — / p1/c4-cizim
- **Ne yapıldı:** Leaflet-Geoman ile koridor ve çokgen çizim modları eklendi. Koridor modunda merkez çizgisi, en az iki enkesit, engel aralıkları ve saha ölçüleri; çokgen modunda saha sınırı ve korunan alanlar çizilebiliyor. Çizimler düzenlenip silinebiliyor, shared geometri motoruyla anlık metre/m² önizlemesi yapılıyor ve analiz kimliği varsa C5 endpoint’ine kaydediliyor.
- **Değişen dosyalar:** client/src/DrawStep.tsx, client/src/map/DrawingMap.tsx, client/src/map/drawTools.ts, client/src/api.ts, client/src/App.tsx, client/src/styles.css, client/src/__tests__/App.test.tsx, client/src/__tests__/drawTools.test.ts, client/package.json, package-lock.json, client/README.md
- **Testler:** Client Vitest: 10/10 geçti. Client typecheck ve production build geçti.
- **Elle doğrulama:** Çizim bileşeni ve Geoman entegrasyonu build/test ile doğrulandı; tarayıcıda gerçek çizim etkileşimi ayrıca denenmeli.
- **Sözleşme etkisi:** yok
- **Varsayımlar / bilinmeyenler:** C8 analiz oluşturma akışını bağlayana kadar DrawStep analiz kimliği olmadan çalışır; geçerli çizimde kaydetme Türkçe analiz kimliği uyarısı verir.
- **Açık işler / riskler:** C8 ile analysisId, gerçek analiz modu ve wizard state bağlanmalı. Geoman paketinin üretim bundle’ı 500 kB uyarısı üretiyor; işlevsel hata değil, C8/P1 optimizasyonunda ele alınabilir.

### 12 Ara 15:35 · C3 · Harita ve konum seçimi
- **Yapan:** Codex
- **PR / branch:** — / p1/c3-harita
- **Ne yapıldı:** OSM tabanlı Leaflet haritası, sunucu yapılandırmasına bağlı uydu katmanı, geocode araması ve haritaya tıklayarak konum seçimi eklendi. Seçilen konum enlem/boylam olarak gösteriliyor ve arama sonucu seçildiğinde harita konuma odaklanıyor.
- **Değişen dosyalar:** `client/src/api.ts`, `client/src/map/MapView.tsx`, `client/src/LocationStep.tsx`, `client/src/App.tsx`, `client/src/main.tsx`, `client/src/styles.css`, `client/src/__tests__/App.test.tsx`, `client/src/__tests__/api.test.ts`, `client/package.json`, `package-lock.json`
- **Testler:** Client Vitest: 6/6 geçti. Client production build geçti. Uydu katmanı eksik URL ile görünmüyor testi eklendi.
- **Elle doğrulama:** Vite arayüzü tarayıcıda açıldı; OSM haritası, katman düğmesi, arama alanı, OSM atfı ve kadastro uyarısı görüldü. Backend başlatma ortam kaynaklı `uv_os_get_passwd ENOMEM` hatası nedeniyle geocode ve gerçek health yanıtı ayrıca doğrulanamadı.
- **Sözleşme etkisi:** yok
- **Varsayımlar / bilinmeyenler:** `satellite_configured` tek başına uydu katmanı oluşturmaz; URL ve atıf health yanıtında gerçekten sağlanırsa katman gösterilir. Bu alanların S3 sözleşmesine eklenip eklenmeyeceği P1/P2 kararıdır.
- **Açık işler / riskler:** P2 health sözleşmesi uydu URL/atıf alanlarını yayınlamadan uydu düğmesi görünmez; backend health/geocode endpointleri C5 ile tamamlanmalı; Leaflet-Geoman çizim araçları C4 kapsamındadır.
