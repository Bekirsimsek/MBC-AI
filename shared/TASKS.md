# P3 · Hesap çekirdeği ve veri — Yapılacaklar

Her görev tek bir branch ve tek bir PR'dır. Bitince kutuyu işaretle ve `REPORT.md`'ye kayıt ekle. Görev metninin tamamı ve teknik ayrıntılar `PROMPTS.md` ve `../docs/plan.md` içindedir.

## Ajan görevleri

### [x] C1 · Monorepo iskeleti ve şemalar

- **Faz / hedef:** F0 · 12 Ara 14:30–15:30 — kontrol: G0
- **Bağımlılık:** Yok (ilk görev)
- **Ne / nasıl:** `PROMPTS.md` içindeki C1 promptu. Özet:

  > Boş repoda npm workspaces monoreposu kur: client (Vite React TS), server (Express TS, tsx ile dev), shared (TS kütüphane). Kök scriptler: dev (server+client birlikte, concurrently), test (vitest tüm workspaceler), build. Mevcut .gitignore, .env.example, AGENTS.md ve docs/ dosyalarını koru (silme, üzerine yazma); kök README.md'ye yalnız kurulum ve komutlar bölümünü ekle. Lisans ekip kararıdır, sorulmadan ekleme. shared/src/schemas.ts: plandaki Analysis, SiteGeometry, DesignParams, Measurement, ClimateSummary, PlantCandidate, Scenario ve hata biçimi için Zod şemaları + z.infer tipleri. DesignParams varsayılanları: pedestrian_clear_m 1.8, buffer_m 0.2, end_clearance_m 1.0, allow_vehicle_conversion false.

- **Kabul ölçütü:** npm install && npm test && npm run dev çalışır; örnek geçerli/geçersiz Analysis için şema testleri.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

### [x] C2 · Geometri motoru

- **Faz / hedef:** F1 · 15:30–19:30 — kontrol: 17:30 ara kontrol
- **Bağımlılık:** C1
- **Ne / nasıl:** `PROMPTS.md` içindeki C2 promptu. Özet:

  > shared/src/geometry.ts yaz (Turf.js): validatePolygon (>=3 köşe, turf.kinks yok, 1 < alan < 50000 m2), polygonAreaM2, lineLengthM, protectedAreaWithinSite (union ile çakışmaları bir kez say, intersect ile sahaya kırp, taşma varsa uyarı döndür), candidateAreaPolygon, mergeIntervals, effectiveLength, corridorCandidate (min genişlik - yaya - tampon, max(0, ...); ayrıca max genişlikle üst sınır), plantingCount (aralık başına floor((l-2c)/s)+1, s null ise null). shared/src/measurements.ts: ölçüm önceliği field>map>photo_calibrated> ai_observation ve %15 üzeri farkta conflict_with doldurma (ortalama alma).

- **Kabul ölçütü:** plandaki T1–T10 testleri (20x8 m dikdörtgen 160 m2 ±%0,5, köşeleri metre ofsetinden üret).
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

### [x] C7 · İklim, bitki filtresi ve senaryo motoru

- **Faz / hedef:** F1 · 15:30–19:30 — kontrol: G1
- **Bağımlılık:** C1
- **Ne / nasıl:** `PROMPTS.md` içindeki C7 promptu. Özet:

  > shared/src/climate.ts: Open-Meteo daily JSON'dan ClimateSummary (yıllık yağış, yaz yağışı, en sıcak ay ort. max, en soğuk ay ort. min, mutlak min, 30C üstü gün/yıl, yağış/ET0); eksik gün >%10 ise gösterge null. (Open-Meteo'dan veri çeken servis P2'nindir, C5'te yazılır; burada yalnız yanıt tipini ve özetleme fonksiyonunu yaz.) shared/src/plants.ts: plandaki filtre tablosu, reasons[] metinleri. shared/src/scenarios.ts: çokgen şablonları (dengeli 40/25/20/15, ekolojik 55/15/10/20, sosyal 25/35/35/5), min alan altını sıfırlayıp yeniden dağıtma, yuvarlama, sert kısıt checks[], koridor eşik mantığı, şeffaf skor + formula.

- **Kabul ölçütü:** T11–T14 ve T17; geçersiz senaryo hiçbir zaman valid true dönmez.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

## Elle yapılacak işler

- [ ] İki demo alanı seç (bir sokak kesiti, bir boş arazi); bugün ~16:40 gün batımından önce fotoğrafla ve kaldırım genişliğini şerit metreyle ölç.
- [x] `server/data/catalog/plants.json` ve `interventions.json` değerlerini kaynaklarıyla doldur (12–20 kayıt, kategori düzeyi). — 13 bitki + 8 müdahale, insan incelemesi bekliyor
- [ ] E2E-1, E2E-2, E2E-3 testlerini gerçek alanlarla yürüt (F3–F4).
- [ ] 5 dakikalık sunumu hazırla (F5).

## Ek işler

Geliştirme sırasında ortaya çıkan işler buraya eklenir (`- [ ] açıklama — neden`).

- [ ] Koridor modunda kullanıcının aday şeridi ayrıca çokgen olarak çizmesi (plan, koridor adım 5) — C2'de yapılmadı; P1 çizim aracı ve S1'de yeri netleşince eklenir.
- [ ] Koridor dengeli senaryosu için yaya genişletmesi 0,15 m (sosyal +0,3 m'nin yarısı) seçildi; ekip farklı bir "orta" tanımı isterse `CORRIDOR_EXTRA_PEDESTRIAN_M` değişir — plan "ikisinin ortası" diyor, sayı vermiyor.
- [ ] `server/data/catalog/` henüz yok; katalog girilmeden sunucu senaryo uç noktası 503 `CATALOG_UNAVAILABLE` döner — elle iş (değerleri insan girer).
