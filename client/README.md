# P1 · Arayüz (`client/`)

Bu klasör URBAN2053'ün **P1 Arayüz** parçasıdır. Uygulama kodu C1 iskelet görevinden sonra buraya gelir.

## Tek terminalde başlatma

Eski sunucu ve arayüz terminallerini Ctrl+C ile durdurun. İlk kurulumda proje kökünde `npm install` çalıştırın.
Aynı klasörde tek terminalden şu komutu kullanın.

```powershell
npm start -w client
```

Express 3001 portunda başlar. Vite, `/api/health` hazır olduktan sonra çalışır. Tarayıcıda [localhost:5173](http://localhost:5173/)
adresini açın. Tarayıcıdaki API isteklerini Vite sunucuya yönlendirir. Ctrl+C her iki süreci durdurur.

Sunucu 30 saniyede hazır olmazsa `[server]` çıktısını ve `PORT` değerinin 3001 olduğunu kontrol edin.
5173 doluysa komut başka porta geçmeden durur. Sunucu kodu veya ortam ayarları değişirse komutu yeniden çalıştırın.
Arayüz değişiklikleri otomatik yüklenir. Ayrı çalıştırma için mevcut `npm run start -w server` ve
`npm run dev -w client` komutları da kullanılabilir.

## Sorumluluk
5 adımlı sihirbaz (Konum → Çizim → Fotoğraf → Tercihler → Sonuç), harita ve çizim araçları, sonuç ekranı, koridor kesit şeması ve çokgen dağılım şeması.

## Sahip olunan yollar
`client/**`

## Sözleşmeler
- Kullandığı: S1 veri şeması (P3), S3 HTTP API (P2). Önizleme için S2 hesap fonksiyonlarını yalnız çağırabilir.
- Yayınladığı: Yok.
- Ayrıntı: [../docs/contracts.md](../docs/contracts.md)

Çizim araçları için kullanılan `@geoman-io/leaflet-geoman-free` paketi MIT lisanslıdır. C4 çizim ekranında OSM atfı
haritanın üzerinde görünür; geometri çizimi dağılım/ölçüm girdisidir, kadastro sınırı değildir.

## Yapamaz
- Geometri, iklim, bitki veya senaryo hesabı yazmak (yalnız `shared` fonksiyonlarını çağırır).
- API anahtarı kullanmak veya dış servislere doğrudan istek atmak (OSM karoları hariç; uydu karo URL'si sunucudan gelir).
- `server/`, `shared/` veya `docs/` altında dosya değiştirmek.
- Yeni UI kütüphanesi (MUI, Tailwind vb.) eklemek.

## Ek sorumluluk
Demo ekran akışı ve arayüz erişilebilirliği.

## Bu klasördeki dosyalar
| Dosya | İçerik |
| --- | --- |
| `AGENTS.md` | Bu parçada çalışan her AI ajanı ve insan için sınırlar ve kurallar |
| `TASKS.md` | Yapılacaklar: her görevin ne olduğu, nasıl yapılacağı, kabul ölçütü, bağımlılık ve hedef saat |
| `PROMPTS.md` | Görevler için her AI aracına verilebilecek hazır promptlar |
| `REPORT.md` | Yapılmış geliştirmelerin kaydı (her görev/PR sonunda güncellenir) |

## Nasıl çalışılır
1. Kök [`AGENTS.md`](../AGENTS.md), bu klasördeki `AGENTS.md` ve [`../docs/workflow.md`](../docs/workflow.md) dosyalarını oku.
2. `TASKS.md` içinden sıradaki görevi seç, panodaki kartını "Sürüyor"a al, `p1/<görev>-<kısa-ad>` adıyla branch aç.
3. AI ajanını `client/` içinde başlat; [`../docs/agent-prompting.md`](../docs/agent-prompting.md) başlangıç promptu + `PROMPTS.md` görev metnini ver.
4. Diff'i oku, `npm test` çalıştır, `REPORT.md`'ye kayıt ekle, `TASKS.md`'de işaretle.
5. Yalnız kendi branch'ini pushla (`git push -u origin p1/<görev>-<kısa-ad>`). `main`'e push etme, merge etme.
6. PR'ı aç; incelemeden sonra `main`'e merge'ü yalnız entegrasyon sorumlusu yapar.

Görevler: C3, C4, C8, C9. İlgili plan bölümleri ([../docs/plan.md](../docs/plan.md)): "Frontend, backend ve klasör yapısı", "Harita, uydu ve geometrik ölçüm", "Modüller arası veri akışı", "Test senaryoları" (E2E-1, E2E-2).
