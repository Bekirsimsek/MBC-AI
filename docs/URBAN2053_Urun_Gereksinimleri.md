# URBAN2053 — Ürün Tanımı, Kapsam ve Gereksinimler

**Etkinlik:** GENÇLİK 2053 | Yapay Zekâ ve İnovasyon Hackathonu  
**Tema:** Yapay zekâ ile sürdürülebilir bir gelecek tasarlamak  
**Son teslim:** 13 Aralık 2026, 13.00 (Türkiye saati)  
**Jüri sunumu:** 5 dakika  
**GitHub:** https://github.com/Bekirsimsek/MBC-AI  
**Belge durumu:** Geliştirme öncesi önerilen ürün kapsamı (v1.0); mimari ve sağlayıcı seçimleri henüz kesinleşmedi.

## 1. Proje nedir?

URBAN2053; sokak, cadde ve boş kentsel arazileri fotoğraf, harita/uydu görüntüsü, kullanıcı tarafından sağlanan fiziksel ölçüler ve konuma bağlı iklim verileriyle analiz eden yapay zekâ destekli sürdürülebilir kentsel dönüşüm karar destek platformudur.

Sistem mevcut alanın fiziksel kapasitesini anlamayı, mevcut kullanım ve kısıtları belirlemeyi, hangi bölümün sürdürülebilir dönüşüme aday olduğunu hesaplamayı ve o alanın gerçek koşullarına uygun alternatif tasarımlar üretmeyi amaçlar.

**Temel ilke: Önce alanı anla, sonra ölç, kısıtları kontrol et, en son tasarla.** Görsel açıdan güzel fakat fiziksel olarak uygulanamaz öneriler üretmemelidir.

URBAN2053 yalnızca ağaç ekleyen bir görsel üretim aracı değildir. Erişilebilir yaya alanları, yeşil altyapı, gölgelendirme, yağmur suyu yönetimi, geçirgen zemin, dinlenme ve kamusal kullanım gibi birbirini tamamlayan çözümler önerir. Bunların kapladığı alanları ve varsa maliyet/etki varsayımlarını gösterir.

Ürün bir ön fizibilite ve karar destek aracıdır; resmi imar planı, mühendislik projesi, kadastro ölçümü veya peyzaj uygulama onayı değildir.

## 2. Problem, hedef kullanıcılar ve değer önerisi

Kentlerde atıl alanlar, dar kaldırımlar, yoğun geçirimsiz yüzeyler, yetersiz gölgelendirme ve erişilebilirlik sorunları bulunabilir. Her alanın boyutu, işlevi ve iklim koşulları farklı olduğundan aynı çözüm her yerde uygulanamaz. Ön değerlendirmeyi yapmak için gereken fotoğraf, mekânsal bilgi ve çevresel veriler de farklı kaynaklarda olabilir.

URBAN2053 bu verileri tek iş akışında bir araya getirir. Örneğin bir kullanıcı, 20 metrelik bir kaldırım kesitinde yaya geçişini koruyarak ne kadar alanı bitkilendirebileceğini; başka bir kullanıcı ise boş bir arazinin ne kadarını yeşil alana, erişilebilir yürüyüş yoluna ve yağmur suyu yönetimine ayırabileceğini görebilir.

Birincil kullanıcı: belediye, kampüs yönetimi, şehir plancısı, peyzaj mimarı veya proje geliştiren kurumların ön değerlendirme ekipleri. İkincil kullanıcı: vatandaşlar ve öğrenciler. MVP'de ayrı vatandaş/yönetici hesapları yoktur; herkes aynı analiz akışını kullanır.

Sürdürülebilirlik boyutları: çevresel (yeşil alan, su, gölge, geçirgen zemin), sosyal (erişilebilirlik, kamusal kullanım, yaya konforu), ekonomik (alan ve kaynak verimliliği, isteğe bağlı maliyet karşılaştırması). BM SKA 11, 13, 6 ve 10 ile ilişkilendirilebilir; resmi uyumluluk veya ölçülmüş etki iddiası değildir.

## 3. Analiz kapsamı ve sınırları

| Alan tipi | MVP işlevi | Örnek çözümler |
|---|---|---|
| Sokak | Doğrusal alan; kaldırım, yol, boş şerit ve engeller | Yaya geçişi, dar alan bitkilendirme, gölge, geçirgen şerit |
| Cadde/bulvar | Sokak ile aynı doğrusal analiz motoru; daha geniş kesit ve farklı kullanım bölgeleri | Refüj, yeşil koridor, yaya alanı, uygun koşullarda bisiklet altyapısı |
| Boş kentsel arazi | Haritada sınırı çizilen yüzey; toplam ve korunacak alanlar | Cep park, kent bahçesi, dinlenme, yürüyüş yolu, yağmur bahçesi |
| Meydan, kampüs avlusu, otopark | Gelecek kapsamı; zaman kalırsa arazi analizinin uyarlanması | Gölge, geçirgen zemin, kamusal kullanım |

Sokak ve cadde iki ayrı teknik sistem değildir. MVP'de iki geometri modu vardır: **doğrusal koridor** ve **çokgen alan**. Pilot analiz tek bir kısa sokak/cadde kesiti veya tek bir araziyle sınırlıdır; bütün şehir analiz edilmez.

Kullanıcı alan tipini seçebilir; AI fotoğraftan önerir ve kullanıcı yanlış sınıflandırmayı düzeltebilir. Boş görünen alan otomatik olarak kamusal, kullanılabilir veya imara uygun kabul edilmez. Kullanıcı kapsam ve korunacak bölgeleri onaylar.

## 4. Kullanıcı deneyimi: uçtan uca akış

1. **Yeni analiz:** Kullanıcı konum arar veya haritada nokta seçer; şehir/ilçe veya koordinat belirlenir.
2. **Harita ve uydu:** Normal harita ile uydu/hava görüntüsü katmanı arasında geçiş yapar. Sokak/cadde için analiz edilecek kesiti ve ölçüm çizgilerini; arazi için sınır çokgenini çizer. Gerektiğinde korunacak alanları/engel bölgelerini işaretler.
3. **Fotoğraf:** Aynı konuma ait en az bir güncel saha fotoğrafı yükler. Fotoğrafın seçilen alanı temsil ettiğini kendisi doğrular. İsteğe bağlı ek fotoğraf ve gerçek referans ölçüsü girilebilir.
4. **Tercihler:** Alan tipi doğrulanır. Kullanıcı hedefini (dengeli, ekolojik, erişilebilirlik/sosyal) seçer. Varsa mevcut kullanım, korunacak alan, bütçe veya saha ölçüsü ekler.
5. **Analiz:** Görsel AI, harita geometrisi ve iklim verileri bağımsız olarak işlenir. Sonuçlar kaynaklarıyla birlikte birleştirilir. Ölçüm ve kritik kısıtlar kullanıcıya doğrulatılır.
6. **Senaryo:** Sistem en az iki alternatif dönüşüm planı üretir, fiziksel kısıtları denetler ve önerileri gerekçelendirir. Kullanıcı senaryoyu değiştirerek alan dağılımını karşılaştırabilir.
7. **Sonuç:** İşaretli fotoğraf, ölçüm tablosu, iklim özeti, uygun bitki/altyapı önerileri, alan dağılımı ve önce/sonra şeması sunulur. İsteğe bağlı rapor dışa aktarma sonraki önceliktir.

## 5. Girdiler

| Girdi | Zorunluluk / işlev |
|---|---|
| Konum (enlem, boylam) | Zorunlu; harita ve iklim verilerini ilişkilendirir |
| Saha fotoğrafı | Ana birleşik analiz için zorunlu; JPEG/PNG, boyut sınırı uygulanır |
| Harita geometrisi | Metrik alan hesabı için zorunlu veya eşdeğer kullanıcı ölçüsü gerekir |
| Alan tipi | AI önerir, kullanıcı doğrular |
| Korunacak alan ve mevcut kullanım | Senaryo öncesi kullanıcı onayı; erişim, yollar, yapılar, geçişler |
| Referans ölçüsü | İsteğe bağlı; fotoğraf ölçek tahminini destekler |
| Hedef/öncelik | Varsayılan dengeli; ekolojik veya sosyal/erişilebilirlik seçilebilir |
| Bütçe, güneş/gölge, toprak, bakım, altyapı bilgisi | İsteğe bağlı; bilinmiyorsa belirsizlik olarak gösterilir |

Fotoğrafın EXIF konumu zorunlu değildir; varsa yalnızca konum önerisi olarak kullanılır. Harita geometrisi olmayan fotoğraflar nitel analiz alabilir fakat güvenilir m² planı üretmez.

## 6. Modül A — Harita ve uydu tabanlı mekânsal analiz

Normal harita ve uydu/hava görüntüsü, kullanıcının alanı tanımasına ve sınırı çizmesine yardımcı olur. MVP'de uydu görüntüsünden otomatik nesne tespiti veya otomatik fotoğraf-uydu eşleştirmesi yapılmaz. Entegrasyon, aynı kullanıcı onaylı konum ve analiz kaydı üzerinden kurulur.

- Çokgen çizme/düzenleme/silme: arazi sınırı ve varsa ayrılmış bölgeler.
- Çizgi ölçümü: koridor uzunluğu, mevcut yol/kaldırım genişliği, farklı noktalarda enkesit ölçüleri. Ölçüm çizgisi mümkün olduğunca ilgili sınıra dik çizilmelidir.
- Koordinatlardan metre ve m² hesabı: uygun coğrafi geometri kütüphanesi ile yapılır; piksel sayısı veya dil modeli kullanılmaz. Harita koordinatları ve birimler açık tutulur; geometri geçerliliği kontrol edilir.
- Sokak/cadde için genişlik değişiyorsa tek sabit genişlik varsayılmaz; ölçüm noktaları ve yaklaşık sonuç gösterilir. Kullanıcı aday şeridi ayrıca çokgenle çizebilir.
- Korunacak alanlar hesaba katılır; çakışan bölgeler iki kere çıkarılmaz. Çizilen sınır dışına taşan öneriler reddedilir.

Harita ölçümleri de uydu çözünürlüğü, görüntü tarihi, konum doğruluğu ve kullanıcının çizimine bağlı tahmindir. Harita sınırı kadastro parseli anlamına gelmez. Eski görüntüler veya belirsiz sınırlar uyarı üretir.

## 7. Modül B — AI saha fotoğrafı analizi ve yaklaşık ölçüm

Hazır bir multimodal görüntü modeli fotoğraftan alan tipini, görünür nesneleri, mevcut işlevleri ve potansiyel sürdürülebilirlik sorunlarını çıkarır. MVP'de özel model eğitimi yoktur.

Algılanabilecek sınıflar: yol, kaldırım, bina/duvar, araç, ağaç/bitki, boş zemin, asfalt/beton, bank, direk, merdiven, rampa, yaya geçişi ve görünür engeller. Görselde açıkça görülemeyen nesne veya koşullar 'bilinmiyor' olarak kalır. İşaretleme yalnızca model güvenilir konum bilgisi döndürürse fotoğraf üzerinde gösterilir; aksi halde metin ve kullanıcı işaretlemesi kullanılır.

AI, olası referans nesneleri (araç, parke taşı, kapı, şerit çizgisi vb.) önerebilir. Bunların gerçek ölçüleri değişir; varsayılan ölçüler yalnızca düşük güvenli ön tahmin içindir. Perspektif ve derinlik farklılıkları nedeniyle farklı düzlemlerdeki nesnelerin piksel oranları doğrudan metreye çevrilmez. Tek fotoğraf, ölçek bilgisi olmadan kesin gerçek boyut vermez.

**Ölçüm önceliği:** (1) kullanıcı tarafından sahada ölçülen doğrulanmış boyut, (2) harita üzerinden çizilen metrik geometri, (3) bilinen referans ölçüsü ve geçerli görüntü geometrisiyle kalibre edilmiş fotoğraf tahmini, (4) yalnızca AI gözlemi. Her ölçüm kendi yöntemiyle etiketlenir. Farklı kaynaklar uyuşmazsa otomatik ortalama alınmaz; kullanıcıya çelişki gösterilir.

Kalibre fotoğraf ölçümü MVP'de desteklenebilirse: kullanıcı aynı düzlemde bilinen uzunluğu işaretler; yaklaşık ölçekleme yalnızca geometrik koşullar uygunsa yapılır. Yeterli kalibrasyon yoksa gerçek metre sonucu verilmez, harita veya saha ölçüsü istenir. Dört noktalı perspektif düzeltme, derinlik haritası ve otomatik ölçek çıkarımı P1/P2'dir.

AI yanıtı yapılandırılmış JSON olmalı: `area_type`, `observations`, `obstacles`, `candidate_zones`, `reference_candidates`, `recommended_interventions`, `unknowns`. Modelin gözlemleri ve güven nitelikleri ayrı; metrik ölçümler hesaplama modülünden gelir. Geçersiz JSON doğrulanır ve hata yönetimi uygulanır.

## 8. Modül C — Konum, iklim ve bitki uygunluğu

Seçilen koordinattan iklim verisi alınır. Mümkünse çok yıllı geçmiş sıcaklık ve yağış özeti kullanılır; veri dönemi ve kaynak belirtilir. Bugünkü hava durumu uzun vadeli bitki uygunluğunun tek ölçütü değildir. Veri eksikse kullanıcıya bildirilir; hayali değer oluşturulmaz.

Bitki önerisi yalnızca LLM'nin genel bilgisine bırakılmaz. MVP'de küçük, doğrulanmış bir bitki/bitki kategorisi kataloğu kullanılır. Her kayıt için mümkün olan alanlar: ad, boyut/olgun taç genişliği, minimum yetişme alanı ve dikim aralığı, sıcaklık/soğuk toleransı, su ihtiyacı, ışık gereksinimi, bakım, yerel uyum ve kaynak. Doğrulanmamış değerler bilinmiyor olarak kalır; belirli tür kesin önerilmez.

Öneri motoru iklim + fiziksel alan + güneş/gölge ve bakım koşullarına göre uygun seçenekleri filtreler ve nedenini açıklar. Kök alanı, yer altı altyapısı, toprak, drenaj, görüş mesafesi ve yerel mevzuat bilinmiyorsa öneri koşulludur. Yerel ekoloji açısından istilacı türler ve alerjenlik gibi riskler doğrulanabildiğinde hesaba katılır.

Dar koridorda ağaç sığmıyorsa zorla ağaç önerilmez; çalı, yer örtücü, geçirgen zemin veya başka bir çözüm tercih edilebilir. Dikim adedi, onaylı dikim uzunluğu ve türün dikim aralığı üzerinden, uç boşlukları ve engeller dikkate alınarak yaklaşık hesaplanır. Uygun veri yoksa adet bilinmiyor olarak gösterilir.

## 9. Modül D — Dönüşüm ve alan optimizasyonu

Bu modül, hesaplanmış geometriyi AI tarafından önerilen müdahalelerle birleştirir. LLM açıklama ve aday üretir; fiziksel kapasite, alan dağılımı, adet ve kısıt doğrulama deterministik kodla yapılır.

**Müdahale kataloğu:** bitkilendirme, ağaçlandırma, geçirgen zemin, yağmur bahçesi, gölgelik, erişilebilir yürüyüş yolu/kaldırım düzenlemesi, oturma ve dinlenme alanı, bisiklet parkı. Bisiklet yolu, araç alanı dönüşümü ve benzeri müdahaleler yalnızca kullanıcı izin verdiğinde ve ilgili teknik kontrollerin gerektiği belirtilerek aday olabilir. Her müdahalenin alan/uzunluk gereksinimi, uyumluluk koşulu ve varsa doğrulanabilir maliyet/etki girdisi bulunur.

**Sert kısıtlar:** toplam ayrılan alan seçilen alanı aşamaz; korunacak alanlar işgal edilemez; alanlar çakışmaz veya ortak kullanım açıkça modellenir; seçilen yaya geçiş genişliği ve diğer gerekli geçişler korunur; altyapı ve mülkiyet belirsizse uygulama onayı verilmez. Standartlara uygunluk iddiası için ilgili resmi gereksinim ayrıca doğrulanır. Varsayılan genişlikler prototip tasarım parametresidir, mevzuat hükmü değildir.

**Senaryolar:** dengeli (çevresel + sosyal), ekolojik (yeşil ve geçirgen alan), sosyal/erişilebilirlik (yaya ve kamusal kullanım). MVP en az iki farklı geçerli alternatif üretir; üçüncüsü zaman uygunsa. Yeterli alan yoksa bunu söyler ve alternatif düşük alanlı müdahale sunar; geçersiz senaryo üretmez.

P0'da basit bir kural/puanlama ve aday kombinasyon denetimi yeterlidir. Tam optimizasyon, küresel optimum iddiası, bina gölge simülasyonu ve ayrıntılı maliyet optimizasyonu zorunlu değildir. Skor kullanılırsa hesap yöntemi açık olmalı; gerçek sürdürülebilirlik sertifikası olarak sunulmamalıdır.

## 10. Örnek hesaplar ve çıktılar

**Doğrusal alan — temsili:** Kullanıcının onayladığı 20 m uzunluk, 2,6 m kaldırım genişliği, 1,8 m korunacak yaya şeridi ve 0,2 m ek tampon varsayımı olsun. Aday şerit genişliği = max(0, 2,6 − 1,8 − 0,2) = 0,6 m; engel yok ve genişlik sabitse aday alan = 20 × 0,6 = 12 m². Ağaç için uygunluk otomatik kabul edilmez; doğrulanmış gereksinimleri karşılayan yer örtücü veya başka müdahale önerilebilir. 1,8 m bir örnek tasarım girdisidir, resmi standart iddiası değildir.

**Çokgen alan — temsili:** Haritada çizilen arazi 600 m²; korunacak 80 m² düşüldüğünde 520 m² aday dönüşüm alanı kalır. Bir senaryo 240 m² yeşil alan, 120 m² yürüyüş yolu, 100 m² sosyal alan, 60 m² yağmur bahçesi ayırabilir. Toplam 520 m². Gerçek şekle sığma, eğim ve altyapı kontrolü ayrıca gerekir. Yağmur bahçesi ile yeşil alan örtüşüyorsa iki kere toplamaya dahil edilmez.

Bu rakamlar ürünün hesap mantığını açıklayan örneklerdir; gerçek saha verisi veya ölçülmüş etki değildir. Alan bütçesi planı geometrik yerleşim doğrulaması yapılmadan 'inşa edilebilir tasarım' olarak etiketlenmez.

## 11. Sonuç ekranı ve sürdürülebilirlik metrikleri

- Konum, alan tipi, fotoğraf ve harita geometrisi.
- Görsel AI bulguları ve varsa işaretlemeler; kullanıcı tarafından doğrulanan/düzeltilen bilgiler.
- Ölçüm tablosu: toplam alan veya uzunluk, korunan alan, aday dönüşüm alanı, yaya genişliği, kaynak/yöntem ve belirsizlik.
- İklim özeti: sıcaklık/yağış göstergeleri, veri dönemi ve kaynağı; uygun bitki/çözüm gerekçeleri.
- Senaryo karşılaştırması: m² dağılımı, gerekli alan/uzunluk, korunan yaya alanı, yeni bitkilendirilebilir alan, yeni geçirgen alan, doğrulanabiliyorsa dikim adedi; uygulanabilirlik koşulları.
- Önce/sonra görünümü: harita veya 2B şemada renkli alan dağılımı. Geometrik yerleşim hesaplanmadıysa bu bir dağılım şeması olarak etiketlenir. Fotogerçekçi üretken görsel P1 olup yalnızca konsepttir; ölçüm veya uygulama kanıtı değildir.
- Kaynaklar, varsayımlar, bilinmeyenler, sonraki saha kontrolleri.

Karbon tasarrufu, gerçek sıcaklık düşüşü, yağmur suyu tutma kapasitesi, yatırım maliyeti ve canlı kullanım artışı ek ölçüm veya doğrulanmış model olmadan kesin rakam olarak verilmez. MVP doğrudan hesaplanabilir m² ve metre gibi metriklere odaklanır. Bütçe verisi doğrulanmışsa senaryo maliyeti hesaplanabilir; yoksa maliyet sınıfı koşullu gösterilir.

## 12. Uygulama gereksinimleri ve teknik sınırlar

Mimari sonraki aşamada belirlenecek. Aşağıdakiler teknoloji bağımsız işlevsel bileşenlerdir:

| Bileşen | Sorumluluk |
|---|---|
| Web arayüzü | Fotoğraf yükleme, konum seçimi, harita çizimi, tercihler, analiz durumu, sonuçlar |
| Harita/geometry servisi | Koordinatlar, katmanlar, ölçümler, alan doğrulama |
| Görsel AI servisi | Fotoğraftan yapılandırılmış gözlem ve müdahale adayları |
| İklim servisi | Koordinata bağlı iklim özeti, kaynak ve veri dönemi |
| Bitki/müdahale kataloğu | Kaynaklı kurallar ve gereksinimler |
| Senaryo motoru | Adayları filtreleme, alan bütçesi, kısıtlar, sıralama |
| Analiz birleştirme | Tek analiz kaydında veri kaynaklarını ve sonuçları ilişkilendirme |

Mantıksal veri akışı: konum + çizim + fotoğraf + kullanıcı girdisi → geometri ölçümü / görüntü gözlemi / iklim özeti (bağımsız işlenebilir) → doğrulama ve birleştirme → bitki/müdahale filtreleme → senaryo hesaplama → rapor.

Önerilen temel veri modeli: `Analysis` (id, konum, alan tipi, geometri, fotoğraf referansı, hedef); `Measurement` (değer, birim, yöntem, kaynak, belirsizlik); `Observation` (sınıf, açıklama, konum varsa, doğrulama durumu); `ClimateSummary` (dönem, göstergeler, kaynak); `Intervention` ve `PlantCandidate` (gereksinimler, kaynak); `Scenario` (alan dağılımı, kontroller, metrikler, varsayımlar). Bilinmeyen sayısal alanlar null olmalı, sıfırmış gibi ele alınmamalıdır.

Olası araçlar: React/TypeScript, Leaflet veya eşdeğer harita kütüphanesi, çizim eklentisi, Turf.js veya coğrafi geometri eşdeğeri, lisansı uygun harita/uydu sağlayıcısı, Open-Meteo benzeri tarihsel iklim sağlayıcısı, hazır multimodal AI API. Tek backend dili ve mümkün olduğunca az bağımlılık tercih edilir; kesin stack bu belgenin konusu değildir.

AI ve varsa veri sağlayıcı anahtarları sunucuda/environment değişkenlerinde tutulur, GitHub'a commit edilmez. Anahtarlar, kota, maliyet, ağ erişimi, kullanım şartları, harita atıfları ve veri lisansları ilk iş olarak doğrulanır. ChatGPT Plus veya Codex erişimi uygulamanın AI API erişimini garanti etmez.

## 13. İşlevsel olmayan gereksinimler ve hata davranışı

- Web uygulaması masaüstünde sunuma elverişli, mobilde temel kullanım destekli olmalı; Türkçe arayüz, anlaşılır hata mesajları, klavye erişimi ve renk dışında metinle durum gösterimi sağlanmalı.
- Harita/ölçüm ve AI sonuçları farklı kaynaklar olarak etiketlenmeli; hiçbir uydurma güven yüzdesi kullanılmamalı. Kullanıcı düzeltme yapabilmeli.
- Yükleme ve analiz durumları görünür olmalı; ağ/API hatalarında yeniden deneme veya kısmi sonuç sunulmalı. AI başarısızsa görsel analiz yapılmış gibi görünmemeli.
- İklim eksikse geometri hesapları devam edebilir, konuma özgü bitki iddiası devre dışı kalır. Uydu yoksa normal harita veya doğrulanmış kullanıcı ölçüsü kullanılabilir. Geometri eksikse nitel analiz gösterilir, metrik plan bloke edilir.
- Fotoğraflarda kişisel veri (yüz, plaka vb.) bulunabileceği kullanıcıya bildirilmeli; gereksiz depolama yapılmamalı, demo için izinli fotoğraf seçilmeli. Dosya türü ve boyutu doğrulanmalı.
- Demo yedeği olarak daha önce gerçek sistemle işlenmiş örnek analiz saklanabilir; 'kayıtlı demo' açıkça etiketlenir, canlı AI sonucu gibi sunulmaz.

## 14. Hackathon kapsamı: P0 / P1 / P2

**P0 — 13.00 teslimine kadar zorunlu çekirdek:**
- Tek kullanıcı akışı, yeni analiz ve konum seçimi.
- Normal harita ve erişim/lisans doğrulanırsa uydu katmanı; çizgi ve çokgen çizimi ile gerçek geometri hesabı (uydu yoksa normal harita fallback).
- Sokak/cadde ve boş arazi için ortak iki geometri modu; kullanıcı onaylı korunacak alan ve ölçü girdisi.
- Gerçek hazır AI API ile en az bir saha fotoğrafının yapılandırılmış analizi.
- Konuma bağlı iklim özeti ve kaynaklı küçük bitki/çözüm kataloğu; gerçek veri yoksa koşullu kategori önerileri.
- En az iki kısıt kontrollü senaryo, ölçülebilir alan dağılımı ve metrik karşılaştırması.
- Basit 2B önce/sonra dağılım şeması, kaynak ve belirsizlik göstergeleri.
- İki örnek alanla uçtan uca test, demo yedeği, README ve 5 dakikalık sunum.

**P1 — yalnızca çekirdek tamamlanırsa:** fotoğraf üzerinde gelişmiş işaretleme/kalibrasyon, üçüncü senaryo, ölçekli yerleşim çizimi, bütçe karşılaştırması (kaynaklı birim fiyat varsa), PDF/rapor dışa aktarma, fotogerçekçi üretken görsel, ek fotoğraf desteği.

**P2 — hackathon sonrası:** otomatik uydu segmentasyonu, saha fotoğrafı ile uydu görüntüsünün geometrik eşleştirilmesi, çoklu görüntü/3B rekonstrüksiyon, gelişmiş gölge/ısı/karbon ve hidroloji modelleme, şehir geneli analiz, resmi imar/altyapı entegrasyonu, kurum panelleri ve kullanıcı hesapları.

Kapsam kararı: Öncelik uyduyu 'göstermek' değil, çizimden metrik hesap üretmek; AI'ı 'güzel görsel' için değil, sahayı anlamak ve bağlama uygun öneri için kullanmaktır. 13.00 teslimine yetişme garantisi yoktur; ekip yetkinliği, mevcut repo, API erişimi ve veri kaynakları henüz doğrulanmamıştır.

## 15. Kabul kriterleri ve testler

1. Kullanıcı koordinat seçip çizgi ve geçerli çokgen çizebilir; sonuç metre ve m² olarak gösterilir. Bilinen test geometrisiyle hesap doğrulanır (örneğin 20 × 8 m yerel dikdörtgen ≈ 160 m²; tolerans kullanılan koordinat/modelle belgelenir).
2. Geçersiz/kendiyle kesişen çokgen, negatif ölçü ve analiz sınırını aşan korunmuş alan girdisi reddedilir veya düzeltilmesi istenir.
3. Gerçek bir fotoğraf AI üzerinden işlenir; gözlemler ve bilinmeyenler sonuç ekranına gelir. En az bir AI sınıflandırması kullanıcı tarafından düzeltilebilir.
4. Sokak/cadde ve arazi örnekleri ayrı akışlarda tamamlanır; fotoğraf ve harita aynı analiz kimliği altında tutulur.
5. İklim yanıtı kaynak ve dönemle gösterilir; dar alan veya iklime uyumsuz bitki adayları filtrelenir. Eksik veri hatalı kesin sonuç üretmez.
6. Senaryolar toplam alanı aşmaz, korunacak alanı/yaya şeridini işgal etmez; çakışan alanlar iki kez sayılmaz. Kısıtlar karşılanamıyorsa geçerli çözüm yok mesajı verilir.
7. Kullanıcı en az iki alternatifin metriklerini karşılaştırabilir. Tüm temsili girdiler ve tahminler etiketlenir.
8. API veya ağ hatası testinde uygulama çökmez; kullanılabilen kısmi sonuç gösterilir. Demo yedeği açıkça kayıtlı örnek olarak işaretlenir.

## 16. Jüri demosu ve teslim stratejisi

Önerilen 5 dakika: 0:00–0:40 problem ve 2053 vizyonu; 0:40–1:10 çözümün mantığı; 1:10–3:40 canlı demo (yakındaki gerçek bir alanın haritada çizilmesi, fotoğraf analizi, iki senaryo ve metrikler); 3:40–4:30 özgünlük, iklim/bitki filtresi ve kısıt kontrolü; 4:30–5:00 sürdürülebilirlik, yaygınlaştırma ve kapanış. İkinci alan tipi için kayıtlı gerçek test örneği hazır tutulabilir.

Teslim stratejisi: önce uçtan uca tek akışı çalıştır, sonra ikinci geometri türünü doğrula, ardından görselliği geliştir. 13 Aralık 10.00 hedef kod dondurma, 12.00 prova ve 12.30 hedef teslim; bunlar resmi süre değil ekip içi hedeflerdir.

Jüriye temel mesaj: **URBAN2053 bir şehrin geleceğini yalnızca hayal etmez; dönüşüm için mevcut alanı ölçer, iklimi ve fiziksel kısıtları dikkate alır, seçenekleri karşılaştırılabilir bir plana dönüştürür.**

## 17. GitHub bağlantılı geliştirme sohbetine aktarılacak görev

Bu belgeyi ürün gereksinimi ve kapsam kaynağı olarak kullan. Önce `Bekirsimsek/MBC-AI` reposunun mevcut durumunu, ekip ortamını ve gerekli API/harita erişimlerini kontrol et. Ardından P0'ı tamamlamayı hedefleyen en sade teknik mimariyi, klasör yapısını, veri sözleşmelerini, API uçlarını, görev bağımlılıklarını ve geliştirme sırasını öner. Ölçüm yöntemini, AI çıktılarının JSON doğrulamasını, kısıt motorunu, iki geometri modunu ve servis hata davranışlarını açıkça tasarla. Mimariyi gereksiz mikroservis veya model eğitimi ile büyütme. P1/P2'yi çekirdek geliştirmeden ayrı tut. Belirsiz veya doğrulanmamış bağımlılıkları, demo yedeklerini ve test planını belirt. Bu aşamada önce mimariyi planla; geliştirme ve repo değişikliklerini sonraki açık görevlerle başlat.
