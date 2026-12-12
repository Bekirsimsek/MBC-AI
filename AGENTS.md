# URBAN2053 — Yapay zekâ ajanları için kurallar

Bu dosya, bu repoda çalışan **her** yapay zekâ ajanı (Codex, Claude Code, Gemini CLI, Copilot, Cursor vb.) ve insanlar için
bağlayıcı kurallardır. Araç hangisi olursa olsun önce bu dosyayı, sonra çalıştığın parçanın klasöründeki `AGENTS.md`
dosyasını oku. İkisi çelişirse klasördeki dosya kazanır; ikisi de kullanıcının açık talimatının altında kalır.

## 0. İşe başlarken (her oturumda, bu sırayla)
1. **Parçanı belirle.** Çalıştığın klasör `client/` ise P1, `server/` ise P2, `shared/` ise P3'sün. Repo kökünde
   başlatıldıysan ve kullanıcı parçayı söylemediyse **hiçbir dosyayı değiştirmeden** kullanıcıya hangi parçada
   çalışacağını sor.
2. **Kuralları oku.** Bu dosya → parçanın `AGENTS.md` dosyası → `docs/contracts.md` → `docs/workflow.md`.
3. **Görevini bul.** Kullanıcı bir görev adı verdiyse (ör. "C4") onu yap. Vermediyse parçanın `TASKS.md` dosyasında
   işaretlenmemiş ve bağımlılıkları bitmiş **ilk** görevi seç, görevin adını ve planını kullanıcıya yazıp onay al.
   Görevin tam metni parçanın `PROMPTS.md` dosyasında, teknik ayrıntılar `docs/plan.md` içindedir.
4. **Branch'e geç.** Koda dokunmadan önce §8'deki Git kurallarına göre kendi görev branch'ini oluştur veya ona geç.
5. **Bağımlılığı kontrol et.** Gerekli görev (ör. C1 iskeleti) henüz `main`'de değilse başlama; kullanıcıya neyin
   beklendiğini söyle veya sözleşmedeki stub/fixture ile ilerlenip ilerlenmeyeceğini sor.

## 1. Ürün özeti
URBAN2053; sokak, cadde ve boş kentsel arazileri saha fotoğrafı, harita çizimi ve konuma bağlı iklim verisiyle analiz eden
ve fiziksel kısıtları kontrol edilmiş sürdürülebilir dönüşüm senaryoları üreten bir karar destek prototipidir.
Temel ilke: **önce alanı anla, sonra ölç, kısıtları kontrol et, en son tasarla.**
Hackathon teslimi: 13 Aralık 2026, 13:00 (İstanbul). Kod dondurma: 10:00.

## 2. Önce oku
| Dosya | Ne için |
| --- | --- |
| `docs/URBAN2053_Urun_Gereksinimleri.md` | Ürün gereksinimleri (kaynak belge) |
| `docs/plan.md` | Mimari, veri modeli, API, motorlar, testler, yol haritası, C1–C10 görevleri |
| `docs/contracts.md` | Parçalar arası 4 sözleşme (S1–S4) ve değişiklik kuralları |
| `docs/workflow.md` | Branch/PR kuralları, kapı (gate) kontrolleri, raporlama |
| `docs/agent-prompting.md` | Herhangi bir AI aracına görev verirken kullanılacak başlangıç promptu |
| `<parça>/AGENTS.md`, `<parça>/TASKS.md` | Çalıştığın parçanın sınırları ve görevleri |

## 3. Üç parça ve sahiplik
| Parça | Klasör | Sahip olduğu yollar | Görevler |
| --- | --- | --- | --- |
| P1 · Arayüz | `client/` | `client/**` | C3, C4, C8, C9 |
| P2 · Sunucu ve dış servisler | `server/` | `server/**` (katalog hariç), `.env.example`, kök `package.json` scriptleri | C5, C6, C10 |
| P3 · Hesap çekirdeği ve veri | `shared/` | `shared/**`, `server/data/catalog/**`, `docs/**`, tüm `AGENTS.md` dosyaları | C1, C2, C7 |

Bir ajan **yalnız görevinin ait olduğu parçanın yollarında** dosya oluşturur veya değiştirir. Başka bir parçaya dokunman
gerekiyorsa DUR ve kullanıcıya hangi dosyada neyin neden gerektiğini yaz.

## 4. Yapı ve komutlar
npm workspaces monoreposu: `client` (React + Vite + TypeScript), `server` (Express + TypeScript), `shared` (saf TypeScript).
Node 20+. Komutlar (C1 tamamlandıktan sonra): `npm install`, `npm run dev`, `npm test`, `npm run build`.
Bir görev `npm test` yeşil olmadan bitmiş sayılmaz.

## 5. Kesin kurallar
1. Sözleşmeler (`docs/contracts.md`) yalnız yayıncısı olan parça tarafından ve `[contract]` başlıklı PR ile değişir.
   Tipleri elle yazma; `shared` içindeki Zod şemalarından `z.infer` ile al.
2. Sayısal alanlar SI biriminde ve adında birimiyle tutulur (`length_m`, `area_m2`, `temp_c`, `precip_mm`).
   Bilinmeyen değer `null`'dır, asla `0` değildir.
3. Metre, m², adet, kısıt ve senaryo hesapları yalnız `shared` içindeki deterministik fonksiyonlarla yapılır.
   Dil modeli çıktısından sayısal ölçü türetme; AI yanıt şemasına sayısal alan ekleme.
   Tek istisna (proje sorumlusu kararı, 12 Aralık 2026): fotoğraf analizindeki `width_estimates` (kaldırım ve yol
   genişliği, m). Bu değer "fotoğraftan tahmin, düşük güven" etiketiyle en düşük öncelikli ölçüdür (`ai_observation`);
   harita ve kullanıcının girdiği değer her zaman önüne geçer.
4. Bitki ölçüleri, mevzuat genişlikleri, maliyet, karbon, sıcaklık veya su etkisi için **değer uydurma**.
   Kaynak yoksa `null` bırak ve `TODO(kaynak)` yorumu ekle. Varsayılan genişlikler "prototip parametresi"dir, mevzuat değildir.
5. Güven yüzdesi üretme; nitel `low | medium | high` kullan.
6. API anahtarları yalnız `server/.env` içindedir. `.env`, anahtar, token veya kişisel fotoğraf **commit etme**. Repo herkese açıktır.
7. Yeni npm bağımlılığı eklemeden önce gerekçesini PR açıklamasına yaz; aynı işi yapan mevcut paket varsa ekleme.
8. Kapsam dışı: veritabanı, kimlik doğrulama, Docker, kuyruk, mikroservis, SSR/Next.js, model eğitimi, P1/P2 özellikleri
   (bkz. `docs/plan.md` kapsam tablosu). Kullanıcı açıkça istemedikçe ekleme.
9. Kullanıcıya görünen metinler Türkçe; kod, değişken adları ve commit mesajları İngilizce.
10. Her yeni fonksiyon için test yaz (Vitest). Testi geçirmek için testi silme, atlama veya zayıflatma.
11. Dış servislere toplu istek atan, önceden karo indiren veya otomatik tamamlama yapan kod yazma (OSM ve Nominatim politikaları).
12. Kayıtlı demo ve mock AI sonuçları her yerde açıkça etiketlenir; canlı sonuç gibi sunulmaz.

## 6. Dış servisler
| Servis | Kullanım | Kural |
| --- | --- | --- |
| AI | `AI_PROVIDER=gemini\|groq\|mock` | Testlerde her zaman `mock`. Ücretsiz katmana yalnız yüz/plaka içermeyen, ekibin kendi fotoğrafları gönderilir. |
| Open-Meteo | `archive-api.open-meteo.com/v1/archive`, `models=era5` | Ticari olmayan ücretsiz kullanım, CC BY 4.0 atfı, önbellek |
| OpenStreetMap | `tile.openstreetmap.org` | Görünür "© OpenStreetMap contributors" atfı |
| Nominatim | sunucu üzerinden | En fazla 1 istek/sn, otomatik tamamlama yok, tanımlayıcı User-Agent |

## 7. Bir görevi bitirirken
1. `npm test` (ve varsa `npm run build`) yeşil.
2. Çalıştığın parçanın `REPORT.md` dosyasına en üste yeni bir kayıt ekle (şablon dosyada).
3. Parçanın `TASKS.md` dosyasında ilgili kutuyu işaretle.
4. Değişiklikleri **kendi görev branch'ine** commit et ve yalnız o branch'i pushla (§8). Merge etme.
5. Kullanıcıya özetle: branch adı, değişen dosyalar, eklenen testler, elle denenecek adımlar, açık kalan TODO'lar ve riskler.

## 8. Git kuralları (kesin)
1. **`main`'de asla çalışma.** `main`'e commit atma, `main`'e push etme. `main` yalnız entegrasyon sorumlusunun
   merge ettiği, her an çalışan daldır.
2. Her görev kendi branch'inde yapılır: `p1/c3-harita`, `p2/c6-ai`, `p3/c2-geometri` biçiminde
   (`p<parça no>/<görev>-<kısa-ad>`). Branch'i güncel `main`'den aç: `git switch main && git pull && git switch -c <branch>`.
   Branch zaten varsa ona geç: `git switch <branch>`.
3. Yalnız **kendi branch'ini** pushla: `git push -u origin <branch>`. Başka birinin branch'ine push etme.
4. **Merge etme.** `git merge`, `gh pr merge`, GitHub'da "Merge" düğmesi, rebase ile `main`'i değiştirmek, otomatik merge
   açmak yasaktır. Pull request'i insan açar (kullanıcı açıkça isterse ajan açabilir ama asla merge etmez).
5. **Force push, `git reset --hard` ile paylaşılan geçmişi silme, `git push --delete` yasaktır.**
6. `main`'deki yenilikleri almak gerekirse kendi branch'ine `git merge origin/main` yapmak serbesttir (yalnız kendi
   branch'in değişir); çakışma çıkarsa başka parçanın dosyasını sen çözme, kullanıcıya bildir.
7. PR'ları başka parçadan biri inceler; `main`'e merge'ü yalnız **entegrasyon sorumlusu** yapar (varsayılan: Bekir,
   ekip değiştirirse `docs/workflow.md` güncellenir).
