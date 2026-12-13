# Kentİz 2053
### Sokaktan kente, sürdürülebilir tasarım.

**GENÇLİK 2053 Yapay Zekâ ve İnovasyon Hackathonu · MBC AI · 32 saatte geliştirilen çalışan MVP**

Bir kenti yeşillendirmek, yalnızca daha fazla ağaç dikmek değildir. Doğru bitkiyi doğru alana yerleştirmek, yaya erişimini korumak, su ihtiyacını ve iklim risklerini değerlendirmek, yatırımın bakımını planlamak gerekir.

**Kentİz 2053**, bu kararları tek bir platformda buluşturur. Kullanıcının haritada seçtiği alanı saha fotoğrafları, coğrafi veriler, uydu gözlemleri ve iklim bilgileriyle değerlendirir; sürdürülebilir sokak, arazi ve şehir planlaması için kaynakları izlenebilir öneriler üretir.

> **Misyonumuz:** Belediyelerin ve kamu kurumlarının sürdürülebilir kentleşme kararlarını, sokak ölçeğinden 2053 şehir vizyonuna kadar veriye dayalı hale getirmek.

[Uygulamanın özellikleri](#dört-ölçekte-karar-desteği) · [Karabük örneği](#karabük-2053) · [Demoyu çalıştır](#hızlı-başlangıç) · [Teknik mimari](#teknik-mimari)

---

## Dört ölçekte karar desteği

| Modül | Çözdüğü ihtiyaç | Ürettiği çıktı |
| --- | --- | --- |
| **Sokak / cadde peyzaj tasarımı** | Yaya erişimini korurken sokağı nasıl yeşillendirebiliriz? | Ölçü ve kısıt analizi, fotoğrafa dayalı gözlemler, üç tasarım alternatifi, bitki önerileri, şematik sokak planı ve koşullu bisiklet yolu önerisi. |
| **Boş arazi yeşillendirme** | Seçilen alanı nasıl değerlendirebiliriz? | Alan ölçümü, korunacak bölgeler, ağaçlandırma yerleşim şeması veya açık tarım/sera için ürün önerileri, iklim ve toprak bilgisi. |
| **Uygun arazi taraması** | Saha araştırmasına hangi bölgelerden başlamalıyız? | Eğim, haritalanmış arazi kullanımı, su kaynaklarına uzaklık ve iklim temelinde renkli ön tarama; seçilen hücreyi detaylı arazi analizine aktarma. |
| **Şehir Karnesi 2053** | Kentin bugünkü çevresel sorunları hangi dönüşüm adımlarını gerektiriyor? | Sektörel emisyon tahminleri, hava kalitesi, geçmiş iklim, gelecek iklim projeksiyonları ve kaynaklara dayalı aşamalı AI yol haritası. |

Modüller birbirini tamamlar: **bölgesel potansiyeli keşfet → seçilen alanı incele → tasarım alternatiflerini değerlendir → çevresel etkiyi ve uygulama gereksinimlerini öngör.**

### Tasarımdan uygulamaya

- **Ekolojik karne:** Olgun ağaç tacına dayalı gölge potansiyeli, karbon tutma tahmini, yağmur suyu potansiyeli ve tozlayıcı dostu bitkiler.
- **Maliyet ve bakım:** Kaynaklı veya kullanıcı tarafından düzenlenebilen birim fiyatlar, isteğe bağlı yaklaşık maliyet hesabı ve ilk üç yıl için bakım/sulama takvimi.
- **Karşılaştırma ve raporlama:** Dengeli, ekolojik ve sosyal tasarım seçenekleri; yazdırılabilir sonuçlar, PDF ve JSON dışa aktarma.
- **Kayıtlı demolar:** Önceden kaydedilmiş analizler ve şehir verileriyle internet kesintisinde sunuma devam edebilme. Canlı ve kayıtlı sonuçlar birbirinden ayrılır.

## Bizi farklılaştıran yaklaşım

Kentİz 2053 yalnızca bir dil modeline soru soran arayüz değildir.

| Yapay zekâ | Deterministik hesap motoru |
| --- | --- |
| Fotoğraf ve uydu görüntülerini yorumlar; gözlemleri, engelleri ve belirsizlikleri belirtir. | Harita geometrisinden uzunluk ve alanı hesaplar, ölçü kaynaklarını korur. |
| Kaynaklı verilerden açıklama ve dönüşüm önerileri oluşturur. | Erişilebilirlik kısıtlarını, bitki kataloğunu, tasarım tahsislerini ve alternatifleri değerlendirir. |
| Şehir yol haritasında tanımlı eylem kataloğundan öneriler seçer. | İklim, emisyon, hava kalitesi ve ekolojik etki göstergelerini hesaplar. |

AI yanıtları şema ve dayanak kontrollerinden geçirilir. Eksik ölçü, bilinmeyen veri olarak kalır; fotoğraftan elde edilen genişlik tahmini varsa düşük güvenli olarak etiketlenir. Modelden gelen bir yorum, doğrulanmış saha ölçümü yerine geçmez.

## Karabük 2053

Yerel ölçekte somut bir kullanım örneği: şehir karnesi, farklı çevre göstergelerini tek bir değerlendirmede toplar.

| Gösterge | Karabük | Veri dönemi / kaynak |
| --- | ---: | --- |
| Sera gazı emisyon tahmini | **6,33 milyon ton CO₂e** | 2023 · Climate TRACE |
| Yıllık PM2.5 ortalaması | **22,4 µg/m³** | 2025 · CAMS |
| Ortalama sıcaklık | **15,3 °C** | 2016–2025 · ERA5 |
| Geçmiş ısınma | **+1,1 °C** | 2016–2025, 1991–2020 referansına göre |
| Yıllık sıcak gün ortalaması (≥30 °C) | **77 gün** | 2016–2025 · ERA5 |
| Gelecek ısınma projeksiyonu | **+1,6 °C** | 2041–2050, 1991–2020 referansına göre · iki CMIP6 modeli |

Bu göstergeler, şehirde hangi çevresel sorunların ele alınması gerektiğini anlamaya ve kaynaklara dayalı dönüşüm eylemlerini önceliklendirmeye yardımcı olur.

Emisyon değeri resmî il envanteri değil, kapsanan Climate TRACE varlıklarının toplam tahminidir. Hava kalitesi ve iklim değerleri şehir merkezi yakınındaki model hücrelerini temsil eder; istasyon ölçümü veya bütün ilin ortalaması değildir. Gelecek iklim değeri, iki geçerli yüksek emisyon varsayımlı modelin projeksiyonudur; kesin bir tahmin değildir.

**Demo veri kapsamı:** İstanbul, Ankara, İzmir, Bursa, Antalya, Konya, Gaziantep, Trabzon ve Karabük. Yedi şehirde geçmiş iklim ve iki modelden gelecek projeksiyonu bulunur. Gaziantep ve Trabzon'un iklim verileri, üçüncü modelin eksik dönemleri gibi, bilinmiyor olarak gösterilir.

[Şehir verileri](server/data/cities/) · [Veri kurtarma ve doğrulama raporu](server/CODEX_P2_CITY_CLIMATE_RECOVERY.md)

## Kamu kurumları için değer

Kentİz 2053, belediyelerin park ve bahçeler, ulaşım, şehir planlama ve iklim birimleri arasında ortak bir değerlendirme zemini oluşturmayı hedefler.

| Karar | Sağlanan destek |
| --- | --- |
| Nerede yatırım yapılmalı? | Bölgesel tarama ile detaylı saha incelemesine aday alanları belirleme. |
| Hangi tasarım değerlendirilmeli? | Fiziksel kısıtlar, erişilebilirlik, iklim ve kullanıcı tercihleri üzerinden alternatif üretme. |
| Nasıl sürdürülebilir? | Ekolojik etki tahminleri, maliyet kalemleri ve bakım gereksinimlerini birlikte görme. |
| Kentin önceliği ne olmalı? | Şehir karnesindeki çevresel göstergeleri 2053 dönüşüm eylemlerine bağlama. |

Bu bir ön fizibilite ve karar destek MVP'sidir. Arazi uygunluğu, mülkiyet, altyapı, zemin, su erişimi ve kesin uygulama ölçüleri sahada doğrulanır. Ekolojik kazanımlar gerçekleşmiş sonuçlar değil, tasarıma bağlı tahminlerdir.

## Veri kaynakları

| Kaynak | Kullanım |
| --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) / Overpass / Nominatim | Konum, yol ve arazi kullanım bilgileri |
| [MapTiler](https://www.maptiler.com/) | İsteğe bağlı yüksek ayrıntılı harita ve uydu önizlemesi |
| [EOX Sentinel-2 cloudless](https://s2maps.eu/) | Uydu görüntüsü üzerinden AI değerlendirmesi |
| [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/) / Sentinel-2 | NDVI bitki örtüsü ölçümü |
| [ISRIC SoilGrids](https://soilgrids.org/) | Bölgesel toprak özelliklerinin model tahmini |
| [Open-Meteo](https://open-meteo.com/) / ERA5 / Copernicus DEM | Geçmiş iklim ve yükseklik verileri |
| [Climate TRACE](https://climatetrace.org/data) | Sektörel sera gazı emisyon tahminleri |
| [CAMS / Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) | PM2.5, PM10 ve NO₂ göstergeleri |
| [CMIP6 / Open-Meteo Climate](https://open-meteo.com/en/docs/climate-api) | Gelecek iklim projeksiyonları |
| [DSÖ hava kalitesi kılavuzu](https://www.who.int/publications/i/item/9789240034228) / IPCC AR6 | Hava kalitesi eşikleri ve şehir eylemleri |
| [Kaynaklı bitki kataloğu](server/data/catalog/) | Bitki seçimi, boyut, su ve bakım özellikleri |

Toprak ve uydu bitki örtüsü bilgileri mevcut arazi taramasında ek değerlendirme amacıyla gösterilir; tarama sınıflarına doğrudan dahil değildir. Kullanım hakları ve atıflar kaynağa özgüdür; ticari kullanım öncesinde ilgili şartlar ayrıca değerlendirilmelidir. Ayrıntılar: [Türkiye veri kaynakları](docs/veri-kaynaklari-turkiye.md).

---

## Hızlı başlangıç

**Gereksinim:** Node.js 20.19+ ve npm (demo Windows/Node.js 24 ortamında çalıştırılmıştır).

```bash
git clone https://github.com/Bekirsimsek/MBC-AI.git
cd MBC-AI
npm install
```

Windows PowerShell:

```powershell
Copy-Item .env.example server/.env
```

macOS/Linux:

```bash
cp .env.example server/.env
```

Mevcut bir `server/.env` dosyanız varsa üzerine yazmayın. Canlı AI kullanmak için `server/.env` dosyasında aşağıdaki değerleri ayarlayın:

```dotenv
AI_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
PORT=3001
```

Kendi Gemini anahtarınızı yalnız yerel dosyada tanımlayın. Anahtar olmadan `AI_PROVIDER=mock` ile etiketli deneme yapılabilir; şehir önerilerinde kural tabanlı seçenek de bulunur. İsteğe bağlı MapTiler ayarları için [sunucu README](server/README.md) ve [harita yapılandırması](client/MAPTILER.md) dosyalarına bakın.

**Tek komutla çalıştırın:**

```bash
npm start -w client
```

- Uygulama: **http://localhost:5173**
- API sağlık kontrolü: http://localhost:3001/api/health
- Kayıtlı şehirler: http://localhost:3001/api/cities

Bu komut Express sunucusunun hazır olmasını bekleyip Vite arayüzünü başlatır. Durdurmak için Ctrl+C kullanın. Portların boş olması gerekir.

### Jüri için önerilen demo akışı

1. Ana ekranda dört ana modülü gösterin.
2. Sokak tasarımında harita çizimi, kullanıcı ölçüleri ve sonuç planını inceleyin.
3. Arazi taramasından bir hücreyi ayrıntılı analize aktarın.
4. **Şehir Karnesi 2053 → Karabük** ekranında çevresel göstergeleri ve 2053 önerilerini gösterin.

İnternet kesilirse yerelde kayıtlı örnek analizleri ve şehir profillerini açabilirsiniz. Canlı harita/uydu ve AI çağrıları internet gerektirir; şehir planında etiketli kural tabanlı çıktı kullanılabilir. Jüri sırasında veri önbelleklerini yeniden indirmek gerekmez.

## Teknik mimari

```mermaid
flowchart LR
    U["Kullanıcı · Harita · Fotoğraf"] --> C["React / Leaflet"]
    C <--> S["Express API"]
    S --> D["Açık veri servisleri ve önbellek"]
    S --> A["Gemini / Groq · Şema denetimi"]
    S <--> E["TypeScript hesap motoru"]
    E --> S
    S --> C
    C --> R["Tasarım · Karne · Rapor"]
```

| Katman | Teknoloji ve sorumluluk |
| --- | --- |
| [client/](client/) | React, TypeScript, Vite, Leaflet; harita çizimi, plan görselleştirme ve raporlama |
| [server/](server/) | Express, TypeScript; dış veri entegrasyonları, AI servisleri, doğrulama, önbellek ve HTTP API |
| [shared/](shared/) | TypeScript, Turf.js, Zod; geometri, bitki uygunluğu, senaryolar ve deterministik göstergeler |

Servisler başarısız olduğunda uygun yerlerde kısmi sonuçlar, uyarılar veya etiketli kural tabanlı öneriler kullanılır. Gerçek API anahtarları repoya eklenmez. Uygulama yerel hackathon prototipidir; halka açık üretim dağıtımı için erişim kontrolü ve operasyonel güvenlik ayrıca ele alınmalıdır.

### Geliştirici komutları

```bash
npm test
npm run typecheck
npm run build
```

[API sözleşmesi](docs/api.md) · [Mimari ve geliştirme planı](docs/plan.md) · [Veri sözleşmeleri](docs/contracts.md) · [Geliştirme kuralları](AGENTS.md)

## Bir sonraki adım

Belediye iş birliğiyle ölçülmüş bir sokak ve doğrulanmış bir arazi üzerinde pilot çalışma; uzman değerlendirmesiyle bitki, altyapı, erişilebilirlik ve maliyet varsayımlarını doğrulamak; uygulama sonrası sonuçları sahada ölçerek karar motorunu geliştirmek.

---

**MBC AI · Gençlik 2053**

Kentİz 2053, 32 saatlik hackathonda arayüz, sunucu ve hesap motoru olmak üzere üç çalışma alanının ortak ürünü olarak geliştirildi.

**Daha yeşil kentler, daha doğru kararlarla başlar.**
