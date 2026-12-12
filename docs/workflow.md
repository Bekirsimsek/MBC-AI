# İş akışı ve gidişat takibi

İlerleme dört kaynaktan izlenir: GitHub Project panosu (anlık durum), her parçanın `TASKS.md` dosyası (görev listesi),
her parçanın `REPORT.md` dosyası (yapılan geliştirmelerin kalıcı kaydı) ve `docs/reports/GATES.md` (kapı toplantısı kararları).

## Pano ve kartlar

Her ajan görevi (C1–C10) ve her elle iş (katalog değerleri, saha fotoğrafları, sunum) bir GitHub Issue'dur.
Kolonlar: Yapılacak → Sürüyor → İncelemede → Bitti. Etiketler: `P1-arayuz`, `P2-sunucu`, `P3-cekirdek`, `contract`,
`blocker`. Kilometre taşları: `G0`–`G3`. Bir kişinin aynı anda en fazla bir kartı "Sürüyor"da olur. Takılan biri kartına
`blocker` etiketi koyar ve ekip kanalına tek satır yazar; 15 dakikadan uzun beklenmez.

## Raporlama

- **`<parça>/REPORT.md`**: Her birleşen PR veya tamamlanan görev için en üste bir kayıt eklenir (şablon dosyada).
  Ajan kullanıldıysa kaydı ajan yazar, insan kontrol eder. Kayıt; ne yapıldığını, değişen dosyaları, testleri,
  elle doğrulamayı, varsayımları ve açık işleri içerir.
- **`<parça>/TASKS.md`**: Görev bitince kutusu işaretlenir; yeni ortaya çıkan iş "Ek işler" bölümüne eklenir.
- **`docs/reports/GATES.md`**: Her kapı saatinde 10 dakikalık toplantının sonucu: geçti/geçmedi, takılanlar,
  kapsam kararı.

## Branch ve PR kuralları

Özet: herkes (insan ve ajan) **yalnız kendi görev branch'inde** çalışır ve **yalnız o branch'i pushlar**. `main`'e doğrudan
commit/push yapılmaz. PR'ı insan açar, başka parçadan biri inceler, `main`'e merge'ü yalnız **entegrasyon sorumlusu**
(varsayılan: Bekir) yapar. Ajanlar hiçbir koşulda merge etmez. Ayrıntı: kök `AGENTS.md` §8.

| Adım | Kim yapar |
| --- | --- |
| Branch açmak, branch'e commit ve push | Görevin sahibi (insan veya ajanı) |
| PR açmak | Görevin sahibi olan insan |
| İnceleme ve onay | Başka parçadan bir kişi (`contract` PR'larında sözleşmeyi kullanan herkes) |
| `main`'e merge | Yalnız entegrasyon sorumlusu |
| `main` bozulursa düzeltme/geri alma | Entegrasyon sorumlusu, ilgili parçayla birlikte |


1. Branch adı: `p1/c3-harita`, `p2/c6-ai`, `p3/c2-geometri` (parça/görev-kısa-ad).
2. Bir PR = bir kart, ideal olarak 400 satırın altında. PR açıklamasında kart numarası (`Closes #12`) ve elle denenen adımlar yazılır.
3. Merge öncesi yerelde `npm test` ve `npm run build` yeşil olmalı. Her PR'ı başka parçadan bir kişi 10 dakika içinde inceler; `contract` etiketli PR'lar sözleşmeyi kullanan herkesin onayını ister.
4. Entegrasyon sorumlusu squash merge yapar; `main` her an çalışır durumda kalır. `main` bozulursa ilk iş onu düzeltmek veya son PR'ı geri almaktır.
5. Bir AI ajanının açtığı veya yazdığı PR, ajanı çalıştıran kişinin sorumluluğundadır: diff okunmadan incelemeye gönderilmez.

## Kapı (gate) kontrolleri

Saatler İstanbul saatidir (G0 ve 17:30 kontrolü 12 Aralık, G1 12 Aralık gece, G2–G3 13 Aralık). Her kapıda üç soru sorulur: ne bitti, ne takılı, kapsam daraltılacak mı? Aşağıdaki kutular o kapının geçme koşuludur; toplantıda işaretlenir.

**G0 · 15:30**

- [ ] C1 `main`'de: `npm install && npm test && npm run dev` üç bilgisayarda da çalışıyor
- [ ] S1 şeması ve S2 stub'ları yayınlandı, fixture'lar hazır
- [ ] Gemini (veya Groq) anahtarıyla gerçek bir fotoğraf şemaya uygun JSON döndürdü
- [ ] Uydu için karar verildi (anahtar var veya yalnız OSM)
- [ ] Saha fotoğrafı çekecek kişi ve iki demo alanı belli

**F1 ara kontrol · 17:30**

- [ ] Saha fotoğrafları ve şerit metre ölçüleri alındı (gün batımından önce)
- [ ] C2 geometri testleri (T1–T10) yeşil
- [ ] Harita çiziyor ve anında m² gösteriyor

**G1 · 23:30**

- [ ] Gerçek sokak: konum → çizim → fotoğraf → tercihler → en az 2 geçerli senaryo, fixture değil gerçek sunucuyla
- [ ] İklim kartı gerçek Open-Meteo verisiyle doluyor
- [ ] Sözleşmeler donduruldu

**G2 · 02:30**

- [ ] Boş arazi akışı korunan alanla tamamlanıyor
- [ ] AI ve iklim hatasında uygulama çökmüyor (T15, T17)
- [ ] Her iki demo alanı için iklim önbelleği dolu

**G3 · 10:00**

- [ ] E2E-1, E2E-2, E2E-3 geçti
- [ ] İki kayıtlı demo JSON'u ve README `main`'de
- [ ] Kod donduruldu; bundan sonra yalnız kritik hata düzeltmesi

Kapı geçilmezse [plan.md](plan.md) içindeki kapsam daraltma kuralı uygulanır; karar `docs/reports/GATES.md` dosyasına ve ilgili karta yazılır.

