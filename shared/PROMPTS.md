# P3 · Hesap çekirdeği ve veri — Ajan promptları

Bu promptlar araçtan bağımsızdır (Codex, Claude Code, Gemini CLI, Copilot Chat, Cursor). Kullanım sırası:

1. Ajanı `shared/ (C1 için repo kökü)` içinde başlat.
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
GIT: main'de çalışma. Görev branch'i p3/<görev>-<kısa-ad> (güncel main'den). Yalnız bu branch'e commit et ve
yalnız bu branch'i pushla. Asla merge etme, force push yapma, main'e push etme.
```

## C1 · Monorepo iskeleti ve şemalar (F0, P3)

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

## C2 · Geometri motoru (F1, P3)

```text
shared/src/geometry.ts yaz (Turf.js): validatePolygon (>=3 köşe, turf.kinks yok, 1 < alan < 50000 m2),
polygonAreaM2, lineLengthM, protectedAreaWithinSite (union ile çakışmaları bir kez say, intersect ile sahaya kırp,
taşma varsa uyarı döndür), candidateAreaPolygon, mergeIntervals, effectiveLength, corridorCandidate
(min genişlik - yaya - tampon, max(0, ...); ayrıca max genişlikle üst sınır), plantingCount (aralık başına
floor((l-2c)/s)+1, s null ise null). shared/src/measurements.ts: ölçüm önceliği field>map>photo_calibrated>
ai_observation ve %15 üzeri farkta conflict_with doldurma (ortalama alma).
Kabul: plandaki T1–T10 testleri (20x8 m dikdörtgen 160 m2 ±%0,5, köşeleri metre ofsetinden üret).
```

## C7 · İklim, bitki filtresi ve senaryo motoru (F1, P3)

```text
shared/src/climate.ts: Open-Meteo daily JSON'dan ClimateSummary (yıllık yağış, yaz yağışı, en sıcak ay ort. max,
en soğuk ay ort. min, mutlak min, 30C üstü gün/yıl, yağış/ET0); eksik gün >%10 ise gösterge null.
(Open-Meteo'dan veri çeken servis P2'nindir, C5'te yazılır; burada yalnız yanıt tipini ve özetleme fonksiyonunu yaz.) shared/src/plants.ts: plandaki filtre tablosu, reasons[] metinleri.
shared/src/scenarios.ts: çokgen şablonları (dengeli 40/25/20/15, ekolojik 55/15/10/20, sosyal 25/35/35/5), min alan
altını sıfırlayıp yeniden dağıtma, yuvarlama, sert kısıt checks[], koridor eşik mantığı, şeffaf skor + formula.
Kabul: T11–T14 ve T17; geçersiz senaryo hiçbir zaman valid true dönmez.
```
