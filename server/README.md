# P2 · Sunucu ve dış servisler (`server/`)

Bu klasör URBAN2053'ün **P2 Sunucu ve dış servisler** parçasıdır. Uygulama kodu C1 iskelet görevinden sonra buraya gelir.

## Sorumluluk
Tüm HTTP endpointleri, AI sağlayıcıları (Gemini, Groq, mock), Open-Meteo ve Nominatim servisleri, ortak hata biçimi, dosya tabanlı analiz deposu ve kayıtlı demolar.

## Sahip olunan yollar
`server/**` (`server/data/catalog/**` hariç), `.env.example`, kök `package.json` scriptleri

## Sözleşmeler
- Kullandığı: S1 veri şeması ve S2 hesap fonksiyonları (P3).
- Yayınladığı: S3 HTTP API (`docs/api.md` örnekleri dahil) ve S4 AI sağlayıcı arayüzü.
- Ayrıntı: [../docs/contracts.md](../docs/contracts.md)

## Yapamaz
- Hesap mantığını sunucuya kopyalamak veya yeniden yazmak.
- Şemayı yerel olarak genişletmek (gerekiyorsa P3'e `[contract]` isteği).
- Kataloğa (`server/data/catalog/`) değer eklemek.
- `client/` veya `shared/` altında dosya değiştirmek.

## Ek sorumluluk
README kurulum bölümü, dış servis anahtarları (Gemini/Groq/uydu), demo laptop kurulumu.

## Bu klasördeki dosyalar
| Dosya | İçerik |
| --- | --- |
| `AGENTS.md` | Bu parçada çalışan her AI ajanı ve insan için sınırlar ve kurallar |
| `TASKS.md` | Yapılacaklar: her görevin ne olduğu, nasıl yapılacağı, kabul ölçütü, bağımlılık ve hedef saat |
| `PROMPTS.md` | Görevler için her AI aracına verilebilecek hazır promptlar |
| `REPORT.md` | Yapılmış geliştirmelerin kaydı (her görev/PR sonunda güncellenir) |

## Nasıl çalışılır
1. Kök [`AGENTS.md`](../AGENTS.md), bu klasördeki `AGENTS.md` ve [`../docs/workflow.md`](../docs/workflow.md) dosyalarını oku.
2. `TASKS.md` içinden sıradaki görevi seç, panodaki kartını "Sürüyor"a al, `p2/<görev>-<kısa-ad>` adıyla branch aç.
3. AI ajanını `server/` içinde başlat; [`../docs/agent-prompting.md`](../docs/agent-prompting.md) başlangıç promptu + `PROMPTS.md` görev metnini ver.
4. Diff'i oku, `npm test` çalıştır, `REPORT.md`'ye kayıt ekle, `TASKS.md`'de işaretle.
5. Yalnız kendi branch'ini pushla (`git push -u origin p2/<görev>-<kısa-ad>`). `main`'e push etme, merge etme.
6. PR'ı aç; incelemeden sonra `main`'e merge'ü yalnız entegrasyon sorumlusu yapar.

Görevler: C5, C6, C10. İlgili plan bölümleri ([../docs/plan.md](../docs/plan.md)): "Veri modelleri ve API endpointleri", "Yapay zekâ entegrasyonu ve fotoğraf analiz motoru", "İklim ve bitki uygunluğu motoru" (veri çekme), "Riskler".
