# P3 · Hesap çekirdeği ve veri (`shared/`)

Bu klasör URBAN2053'ün **P3 Hesap çekirdeği ve veri** parçasıdır. Uygulama kodu C1 iskelet görevinden sonra buraya gelir.

## Sorumluluk
Monorepo iskeleti, Zod şemaları (S1), fixture JSON'ları, geometri/ölçüm/iklim/bitki/senaryo motorları (S2) ve testleri, kaynaklı bitki ve müdahale kataloğu.

## Sahip olunan yollar
`shared/**`, `server/data/catalog/**`, `docs/**`, tüm `AGENTS.md` dosyaları

## Sözleşmeler
- Kullandığı: Yok (S1 ve S2'yi kendisi yayınlar).
- Yayınladığı: S1 veri şeması ve S2 hesap fonksiyonları.
- Ayrıntı: [../docs/contracts.md](../docs/contracts.md)

## Yapamaz
- Sunucu (`server/src`) veya arayüz (`client/`) kodu yazmak.
- `shared` içinde ağ, dosya, ortam değişkeni, zaman veya rastgelelik kullanmak.
- Kaynaksız katalog değeri girmek.
- 12 Aralık 19:30'dan sonra S1/S2'de geriye uyumsuz değişiklik yapmak.

## Ek sorumluluk
Saha fotoğrafları ve şerit metre ölçümleri (bugün gün batımından önce), katalog değerleri, E2E testleri, sunum.

## Bu klasördeki dosyalar
| Dosya | İçerik |
| --- | --- |
| `AGENTS.md` | Bu parçada çalışan her AI ajanı ve insan için sınırlar ve kurallar |
| `TASKS.md` | Yapılacaklar: her görevin ne olduğu, nasıl yapılacağı, kabul ölçütü, bağımlılık ve hedef saat |
| `PROMPTS.md` | Görevler için her AI aracına verilebilecek hazır promptlar |
| `REPORT.md` | Yapılmış geliştirmelerin kaydı (her görev/PR sonunda güncellenir) |

## Nasıl çalışılır
1. Kök [`AGENTS.md`](../AGENTS.md), bu klasördeki `AGENTS.md` ve [`../docs/workflow.md`](../docs/workflow.md) dosyalarını oku.
2. `TASKS.md` içinden sıradaki görevi seç, panodaki kartını "Sürüyor"a al, `p3/<görev>-<kısa-ad>` adıyla branch aç.
3. AI ajanını `shared/ (C1 için repo kökü)` içinde başlat; [`../docs/agent-prompting.md`](../docs/agent-prompting.md) başlangıç promptu + `PROMPTS.md` görev metnini ver.
4. Diff'i oku, `npm test` çalıştır, `REPORT.md`'ye kayıt ekle, `TASKS.md`'de işaretle.
5. Yalnız kendi branch'ini pushla (`git push -u origin p3/<görev>-<kısa-ad>`). `main`'e push etme, merge etme.
6. PR'ı aç; incelemeden sonra `main`'e merge'ü yalnız entegrasyon sorumlusu yapar.

Görevler: C1, C2, C7. İlgili plan bölümleri ([../docs/plan.md](../docs/plan.md)): "Veri modelleri", "Harita, uydu ve geometrik ölçüm" (geometri algoritmaları), "İklim ve bitki uygunluğu motoru", "Fiziksel kısıt ve senaryo optimizasyon motoru", "Test senaryoları" (T1–T14).
