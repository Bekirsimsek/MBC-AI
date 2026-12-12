# P3 · Hesap çekirdeği ve veri — Geliştirme raporu

Bu dosya, bu parçada **yapılmış** geliştirmelerin kalıcı kaydıdır. Her tamamlanan görev veya birleşen PR için en üste
(Kayıtlar başlığının hemen altına) yeni bir kayıt eklenir. AI ajanı kullanıldıysa kaydı ajan yazar, insan kontrol eder.
Planlanan işler burada değil `TASKS.md` içindedir.

## Kayıt şablonu

```markdown
### GG Ara SS:DD · C? · kısa başlık
- **Yapan:** kişi adı (+ kullanılan ajan/araç)
- **PR / branch:** #.. / p3/c?-...
- **Ne yapıldı:** 1–3 cümle
- **Değişen dosyalar:** ...
- **Testler:** eklenen testler ve sonuç (ör. 12/12 geçti)
- **Elle doğrulama:** denenen adımlar
- **Sözleşme etkisi:** yok | S? değişti (CONTRACT_VERSION ..)
- **Varsayımlar / bilinmeyenler:** ...
- **Açık işler / riskler:** ...
```

## Kayıtlar

### 12 Ara 15:15 · C1 · Monorepo iskeleti, S1 şemaları ve S2 stub'ları
- **Yapan:** Bekir (+ Claude Code)
- **PR / branch:** PR henüz açılmadı / p3/c1-iskelet
- **Ne yapıldı:** npm workspaces monoreposu (`shared`, `server`, `client`) kuruldu; kök `dev` (concurrently), `test`, `build`, `typecheck` scriptleri eklendi. `shared/src/schemas.ts` ve `aiSchema.ts` içinde plandaki tüm veri modeli Zod ile yazıldı (`CONTRACT_VERSION = 1`, tipler `z.infer`). `shared/src/index.ts` S2 imzalarını yayınlar: `validateCatalog` gerçek, diğerleri C2/C7'ye kadar stub. İki fixture (`street`, `lot`) eklendi.
- **Değişen dosyalar:** `package.json`, `package-lock.json`, `tsconfig.base.json`, `README.md` (yalnız "Kurulum ve komutlar" bölümü), `shared/{package.json,tsconfig.json}`, `shared/src/{schemas,aiSchema,index}.ts`, `shared/src/__tests__/*.test.ts`, `shared/fixtures/{street,lot}.analysis.json`, `server/{package.json,tsconfig.json}`, `server/src/{app,index}.ts`, `server/src/__tests__/health.test.ts`, `client/{package.json,tsconfig.json,vite.config.ts,index.html}`, `client/src/{main,App}.tsx`, `client/src/__tests__/App.test.tsx`
- **Testler:** 34/34 geçti (shared 32: fixture'lar şemadan geçer, geçerli/geçersiz Analysis, DesignParams varsayılanları, T4 sıfır/negatif saha ölçüsü, AI şemasında katalog dışı müdahale (T16) ve sayısal alan yokluğu, stub'lar fırlatmaz, katalog doğrulayıcı; server 1: `/api/health`; client 1: App render). `npm run typecheck` ve `npm run build` temiz.
- **Elle doğrulama:** temiz `node_modules` ile `npm install` (npm 10.9) → `npm test` → `npm run dev`; `curl localhost:3001/api/health` ve Vite proxy üzerinden `localhost:5173/api/health` `{"ok":true,"contract_version":1}` döndü, arayüz 5173'te açıldı.
- **Sözleşme etkisi:** S1 ilk kez yayınlandı (CONTRACT_VERSION 1); S2 imzaları stub olarak yayınlandı.
- **Varsayımlar / bilinmeyenler:**
  - Planda tanımı olmayan yardımcı şemalar eklendi: `FieldMeasurement`, `OpenMeteoDaily`, `PlantRecord`, `Intervention`, `PlantContext`, `ScenarioInput`, `UserCorrections`. `PhotoAnalysis`, `status` alanına göre ayrışan birleşimdir: `ok` ise AI alanları + `model` + `user_corrections`, `failed` ise `model` + `error { code, message_tr }`.
  - `DesignParams.irrigation` ve `light` için varsayılan `unknown` seçildi (planda varsayılan yok).
  - Fixture ölçüm/senaryo sayıları plan ve gereksinim §10 örneklerinden alındı (20 m × 2,6 m koridor; 520 m² arazi, 40/25/20/15 ve 55/15/10/20 şablonları); C2/C7 motorları gelince yeniden üretilmeli. İklim ve bitki değerleri uydurulmadı (null / boş).
  - Plan React 18 diyordu; React 19 kullanıldı (react-leaflet 5 bunu istiyor). Sürümler Node 20.19+ ile uyumlu seçildi (Vite 8, Vitest 4, concurrently 9, TypeScript 5.9).
  - `shared` derlenmeden TS kaynağı olarak tüketilir (`main: src/index.ts`); `server` `tsx` ile çalışır, `build` yalnız tip denetimidir.
- **Açık işler / riskler:**
  - Sunucu `server/.env` dosyasını henüz yüklemiyor (P2, C5).
  - npm 10 ile lockfile yokken `npm install` "edgesOut" hatası veriyordu; lockfile npm 11 ile üretildi, npm 10 bu lockfile ile sorunsuz kuruyor. `package-lock.json` silinmemeli.
  - PR'ı Bekir açacak; inceleme başka parçadan biri tarafından yapılmalı.

