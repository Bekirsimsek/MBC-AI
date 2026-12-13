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


## C10 · Yerel kurulum ve kayıtlı demo

Repo kökünde Node 20.19+ (veya 22.12+) ve npm kullanın: `npm ci`, `npm test`, `npm run typecheck`, `npm run build`.
PowerShell'de `Copy-Item .env.example server/.env` (yalnız dosya yoksa) ile yerel yapılandırmayı oluşturun.
Gerçek AI için `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-2.5-flash` ve kendi anahtarınızı kullanın.
`APP_CONTACT` için ekibin iletişim bilgisini yazın; uydu değerleri yoksa OSM kullanılır. Anahtarı ve fotoğrafı commit etmeyin.
Sunucu: `npm run start -w server`; bütün uygulama: `npm run dev`. Health: `GET /api/health`.

### Toprak ve bitki örtüsü (uydu kontrolünden ayrı)

- `POST /api/satellite/earth` gövde `{ polygon }`: yalnız NDVI (Sentinel-2) ve SoilGrids özetini döndürür; görüntü ve
  yapay zekâ çağrısı yapmaz. Arsa sonucu açılınca bir kez çağrılır, iki kaynak da kendi önbelleğini kullanır.

### Yol genişliği ve Overpass bağlantısı

- `POST /api/map/road-width` için `OVERPASS_URL` boşsa Türkiye çevresinde önce
  [Dresel Avrupa](https://ovp.dresel.systems/) denenir. [Geofabrik Avrupa](https://download.geofabrik.de/europe.html)
  Türkiye'yi de kapsar. Diğer bölgelerde ilk adres private.coffee'dir. Yedek overpass-api.de'dir.
  Bölgesel yanıt boşsa küresel sunucudan doğrulama istenir. Toplam ağ bütçesi 45 saniyedir.
- Süreçte tanımlı `OVERPASS_URL`, `server/.env` içindeki değerden önce gelir. Özel adres kullanılırsa
  çizgi otomatik olarak başka sağlayıcıya gönderilmez. Ayar değişikliğinden sonra sunucuyu yeniden başlatın.
- Proxy gerektiren ağlarda Node 22.21+ veya 24.5+ kullanın. Varsayılan yol sorguları `HTTPS_PROXY` ve
  `NO_PROXY` değerlerini (küçük harfli biçimleri dahil) kullanır. Süreçte `NODE_USE_ENV_PROXY` açıkça
  ayarlanmışsa ya da özel Overpass adresi varsa bağlantıyı Node'un kendi `fetch` ayarları yönetir.
- `[road-width]` kayıtlarında HTTP durumu, süre ve hata türünü kontrol edin. HTTP 200 ile gelen HTML hata
  sayfaları harita verisi sayılmaz. Bina izlerinden hesaplanan değer tahmindir. Eksik genişlikler `null` kalır.

### Kayıt ve ağsız prova

- Canlı analizde geometri ve ölçüm kaydedilip en az bir geçerli senaryo üretildikten sonra, yerel operatör izinli sonuçları
  `POST /api/analyses/:id/demo/:name` (gövdesiz) ile kaydeder. 201 yanıtı S1 Analysis, is_demo:true. Aynı isim 409;
  eksik analiz 409, geçersiz isim 400. İsim 1–80 ASCII harf/rakam/alt çizgi/tire. Canlı analiz değişmez.
- Arayüzde: canlı sonucun en altındaki "Sonucu sakla → Demo olarak kaydet" bölümü aynı endpointi çağırır.
- `GET /api/demo` bu bilgisayardaki geçerli demoları listeler (`DemoSummary`: ad, konum etiketi, mod, örnek veri mi, tarih);
  başlangıç ekranındaki "Kayıtlı demolar" listesi buradan dolar, gerçek kayıtlar örnek verinin önünde görünür.
- `GET /api/demo/:name` kayıtlı anlık görüntüyü okur; fotoğraf dosyası veya API anahtarı saklanmaz.
  Yeni yerel demo JSON dosyaları gitignore ile dışlanır; kişisel bilgi/konum kontrolü ve izin olmadan paylaşmayın.
- Hazır örnek: `GET /api/demo/ornek-arazi`. P3 fixture kopyasıdır, mock ve örnek veridir; gerçek saha analizi değildir.
- Gerçek saha demolarını kaydettikten sonra internet açıkken `npm run warm:demo -w server -- sokak arazi`
  (isimleri gerçek kayıtlarla değiştirin). Script yalnız belirtilen kayıtları işler ve önbelleği ağsız yeniden okumayı doğrular;
  örnek fixture için ağ çağrısı yapmaz. İklim özeti eksik göstergeler içerebilir.
- Sunucuyu yeniden başlatıp Wi-Fi kapalıyken demo GET isteğini ve P1 arayüzünü kontrol edin.
  P1 her kayıtlı sonuçta “Kayıtlı demo”, mock ise “Deneme verisi” göstermeli; OSM/uydu karoları ağsız çalışmayabilir.
  OSM karolarını topluca önceden indirmeyin. Demo kayıtları canlı servis hatasında otomatik canlı sonuç yerine konmaz.

### Atıflar ve bilinen sınırlar

- Harita: © OpenStreetMap contributors (https://www.openstreetmap.org/copyright); Nominatim OSM verisi, 1 istek/sn.
- İklim: Open-Meteo Historical Weather API, ERA5, CC BY 4.0 (https://open-meteo.com/); son 10 tam yıl, yaklaşık grid verisi.
- Uydu: etkinse sağlayıcı şartlarına uygun `SATELLITE_ATTRIBUTION` P1'de görünmeli; anahtar yoksa devre dışı.
- AI 45 sn toplam, Open-Meteo 15 sn, Nominatim 10 sn dış çağrı zaman aşımı. AI hata durumunda status:failed,
  iklim null + Türkçe uyarı, geocode 503 + Türkçe hata. Sadece fotoğrafta görülen nitel gözlem; fiziksel hesaplar shared'da.
- Yerel hackathon prototipi: kimlik doğrulama yok; demo yazma endpointini herkese açık üretim ortamında yayınlamayın.
  Gerçek saha demo kayıtları ve çevrimdışı arayüz E2E-3 testi ekip tarafından ayrıca yapılmalıdır.
