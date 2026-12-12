# AI ajanlarına görev verme rehberi

Bu rehber araçtan bağımsızdır: Codex, Claude Code, Gemini CLI, Copilot Chat, Cursor veya bir sohbet arayüzü için aynıdır.

## 1. Ajanı doğru klasörde başlat

Codex ve benzeri araçlar `AGENTS.md` dosyalarını repo kökünden çalıştıkları klasöre doğru okur ve birleştirir; klasöre
yakın dosya önceliklidir. Bu yüzden **ajanı kendi parçanın klasöründe başlat**:

| Parça | Ajanın başlatılacağı klasör |
| --- | --- |
| P1 · Arayüz | `client/` |
| P2 · Sunucu | `server/` |
| P3 · Hesap çekirdeği | `shared/` (C1 iskelet görevi için repo kökü) |

`AGENTS.md` dosyalarını kendiliğinden okumayan bir araç kullanıyorsan aşağıdaki başlangıç promptu bunu telafi eder.

## 2. Başlangıç promptu (her görevde, her araçta)

Aşağıdaki metni kopyala, köşeli parantezleri doldur, ardından görevin promptunu `<parça>/PROMPTS.md` dosyasından ekle.

```text
Sen URBAN2053 reposunda [P1 Arayüz | P2 Sunucu | P3 Hesap çekirdeği] parçası için çalışan bir yazılım ajanısın.
İşe başlamadan önce şu dosyaları oku ve kurallarına uy:
- AGENTS.md (kök) ve [client|server|shared]/AGENTS.md
- docs/contracts.md (S1–S4 sözleşmeleri)
- docs/plan.md içindeki ilgili bölüm: [bölüm adı]
- [client|server|shared]/TASKS.md içindeki [C?] görevi
Yalnız şu yollarda dosya değiştirebilirsin: [parçanın sahip olduğu yollar].
Başka bir yola dokunman gerekirse dur ve bana ne gerektiğini söyle.
Sayısal değer uydurma; bilinmeyen değer null. Gizli anahtar veya .env dosyası yazma.
Git: main'de çalışma ve main'e push etme. Önce [p1|p2|p3]/[görev]-[kısa-ad] branch'ini güncel main'den aç (varsa ona geç).
Yalnız bu branch'e commit et ve yalnız bu branch'i pushla. Merge etme, force push yapma, PR'ı merge etme.
Görev bitince: testleri çalıştır, [client|server|shared]/REPORT.md dosyasına şablona uygun bir kayıt ekle,
TASKS.md'de görevi işaretle, branch'i pushla ve bana branch adını, değişen dosyaları, testleri ve elle denenecek adımları özetle.

GÖREV:
[PROMPTS.md'deki görev metni]
```

## 3. Ajan çıktısını kabul etmeden önce

- [ ] Diff'i satır satır okudum; başka parçanın klasörüne dokunulmamış.
- [ ] Sayısal varsayılanlar, katalog değerleri ve metinler uydurma değil; kaynaksız olanlar `null` + `TODO(kaynak)`.
- [ ] `npm test` yeşil; testler silinmemiş veya zayıflatılmamış.
- [ ] `.env`, anahtar veya kişisel fotoğraf eklenmemiş.
- [ ] Değişiklikler kendi görev branch'inde; `main`'e commit/push veya merge yapılmamış.
- [ ] `REPORT.md` kaydı doğru ve eksiksiz.

## 4. Ajan takılırsa

Aynı hatayı iki denemede çözemeyen ajanı durdur. Hatayı, denenenleri ve ilgili dosyaları kısa bir notla yeni bir oturumda
ver ya da kartına `blocker` etiketi koyup ekipten yardım iste.
