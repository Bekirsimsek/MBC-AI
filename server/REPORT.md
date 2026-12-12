# P2 · Sunucu ve dış servisler — Geliştirme raporu

Bu dosya, bu parçada **yapılmış** geliştirmelerin kalıcı kaydıdır. Her tamamlanan görev veya birleşen PR için en üste
(Kayıtlar başlığının hemen altına) yeni bir kayıt eklenir. AI ajanı kullanıldıysa kaydı ajan yazar, insan kontrol eder.
Planlanan işler burada değil `TASKS.md` içindedir.

## Kayıt şablonu

```markdown
### GG Ara SS:DD · C? · kısa başlık
- **Yapan:** kişi adı (+ kullanılan ajan/araç)
- **PR / branch:** #.. / p2/c?-...
- **Ne yapıldı:** 1–3 cümle
- **Değişen dosyalar:** ...
- **Testler:** eklenen testler ve sonuç (ör. 12/12 geçti)
- **Elle doğrulama:** denenen adımlar
- **Sözleşme etkisi:** yok | S? değişti (CONTRACT_VERSION ..)
- **Varsayımlar / bilinmeyenler:** ...
- **Açık işler / riskler:** ...
```

## Kayıtlar

### 12 Ara · C5 · Sunucu çekirdeği (ilk uygulama, doğrulama bekliyor)
- **Yapan:** P2 (+ ChatGPT)
- **PR / branch:** PR açılmadı / p2/c5-server
- **Ne yapıldı:** Analiz deposu, ortak hata biçimi, S1 istek doğrulama, S2 ölçüm/senaryo bağlantıları, Open-Meteo ve Nominatim servisleri, dosya önbelleği, katalog ve kayıtlı demo okuma/yazma altyapısı, .env yükleme ve health endpointi yazıldı. C6 fotoğraf yolu açıkça başarısız/henüz yapılandırılmadı sonucu verir.
- **Değişen dosyalar:** Yalnız server/ altında app.ts, index.ts, store.ts, errors.ts, routes/, services/, __tests__/ ve bu rapor.
- **Testler:** HTTP ve servis testleri yazıldı; bu ortamda GitHub erişimi connector üzerinden var ancak Git/NPM ağ erişimi ve bağımlılıklar yok. Test/build/typecheck çalıştırılamadı. Mevcut native fetch + Vitest yaklaşımı korundu, Supertest eklenmedi. C5 kutusu işaretlenmedi.
- **Elle doğrulama:** C1 main ve S1/S2 kaynakları incelendi; canlı servis/yerel uygulama testi yapılmadı.
- **Sözleşme etkisi:** S1/S2 değiştirilmedi. Health contract_version alanı korunuyor; ai_configured ve satellite_configured yalnız yapılandırma sinyali. Uydu karo URL'sinin anahtar sızdırmadan istemciye aktarımı P1/P3 ile netleştirilmeli.
- **Varsayımlar / bilinmeyenler:** C2/C7 hazır değilse NOT_IMPLEMENTED 503 dönüyor; gerçek katalog P3'ten bekleniyor. AI fotoğraf servisi C6 görevi. İstek şemaları S1 alanlarıyla birleştirildi. Geometri/iklim/senaryo matematiği shared'da kalıyor.
- **Açık işler / riskler:** npm ci/test/typecheck/build ve ekip incelemesi zorunlu. C6 ve C10 ayrı branch ve PR gerektirir. S2 ScenarioInput fotoğraf engel düzeltmelerini doğrudan taşımıyor; P3 ile doğrulanmalı. docs/api.md örnekleri için P3'e bildirim gerekli.
