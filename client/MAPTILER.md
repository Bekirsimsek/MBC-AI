# MapTiler yüksek ayrıntılı uydu — P1 entegrasyonu

## Hybrid'i etkinleştirme

`p1/high-resolution-satellite` dalı PR #32 üzerine kuruludur. Sunucu için `p2/maptiler-backend` dalındaki
`e44d32f` sürümü veya aynı sözleşmeyi sunan bir sürüm gerekir. Eski sunucu anahtarı kullanmaz.
P2 sunucusunun ortamında mevcut `MAPTILER_API_KEY` yanında şu ayarları kullanın.

```dotenv
MAPTILER_HYBRID_ID=hybrid-v4
MAPTILER_HYBRID_TILE_SIZE=512
```

Ekibin doğruladığı Satellite kaynağı için `MAPTILER_SATELLITE_ID=satellite-v2` ve
`MAPTILER_SATELLITE_TILE_SIZE=512` ayarlayın. Sunucuyu yeniden başlatıp sayfayı yenileyin.
Hybrid görüntüsü için katman seçicisinde “Uydu - Varsayılan”ı seçin. Anahtarı paylaşmayın.
Tarayıcıda görünen bu anahtarı yalnız izin verilen origin'lerle kullanın.

## P2 yanıt örneği

```json
{
  "ok": true,
  "satellite_configured": true,
  "satellite_tile_url": "MEVCUT_SENTINEL_2_ADRESI",
  "satellite_attribution": "MEVCUT_SENTINEL_2_ATFI",
  "satellite_max_native_zoom": 14,
  "maptiler": {
    "satellite": {
      "tilejson_url": "https://api.maptiler.com/tiles/satellite-v2/tiles.json?key=PUBLIC_KEY_PLACEHOLDER",
      "tile_size": 512
    },
    "hybrid": {
      "tilejson_url": "https://api.maptiler.com/maps/hybrid-v4/tiles.json?key=PUBLIC_KEY_PLACEHOLDER",
      "tile_size": 512
    }
  }
}
```

Yukarıdaki adresler örnektir. Başka bir kaynak kullanıldığında gerçek karo boyutunu doğrulayın.
`satellite-v4` Tiles API örneğinde yer alır; SDK kaynak belgesi ise ham veri için `satellite-v2` der.
İstemci sürüm üretmez; sunucunun verdiği sürümlü uydu/Hybrid TileJSON adresini ve metadata içindeki gerçek karo adresini kullanır.

P2 kabul ölçütleri:

- Yalnız `MAPTILER_API_KEY` ile oluşturulmuş, tarayıcıda kullanılmak üzere origin kısıtlamalı **public** MapTiler
  adresleri eklenir. `process.env` serileştirilmez; Gemini, Groq ve diğer özel anahtarlar veya özel karo URL'leri dönmez.
- Anahtar boşsa `maptiler` alanı çıkarılır; mevcut Sentinel-2 alanları aynen korunur. İsteğe bağlı Hybrid erişilemiyorsa
  yalnız `hybrid` alanı çıkarılır. Anahtarı P1 ortamına veya kaynak koda kopyalamak gerekmez.
- Hesabın gerçekten kullanabildiği tileset ID'si, `format`, karo boyutu ve TileJSON `maxzoom` doğrulanır.
  `tile_size` gerçek piksel boyutudur; yer çözünürlüğü değildir. Ham Tiles API karolarına Maps API'ye özgü `256/` veya
  `@2x` eki uydurulmaz. Hybrid için raster Maps API TileJSON kullanılır; vector `style.json` verilmez.
- URL'ler ve anahtarlar loglanmaz. Testler yalnız sahte anahtarlarla yapılır; tüm özel anahtarların dışarıda kaldığı test edilir.
- `/api/health` her çağrıda dış sağlayıcıya kontrol isteği atmaz. Karo proxy'si, indirme servisi veya gizli-kota aşma yolu eklenmez.
- S3 yayıncısı olarak API belgesi ve backend testleri P2 tarafından güncellenir; gerekiyorsa sözleşme yayın süreci izlenir.

## Katman davranışı

Main'deki [`BaseLayers.tsx`](src/map/BaseLayers.tsx) ortak giriş noktası korunur;
[`MapBaseLayers.tsx`](src/map/MapBaseLayers.tsx) ve [`layerCatalog.ts`](src/map/layerCatalog.ts) konum, çizim ve arazi tarama haritalarında ortak kullanılır.
Leaflet, Geoman, arama, koordinatlar ve hesap akışı değiştirilmedi. Sonuç ekranındaki Sentinel-2 AI kontrolü de
bu görsel altlık çalışmasından bağımsızdır; yüksek çözünürlüklü analiz yapılmış gibi etiketlenmez.

- Konum, çizim ve arazi tarama haritaları “Varsayılan” (OpenStreetMap) seçili olarak açılır.
  İkinci seçenek “Uydu - Varsayılan” (MapTiler Hybrid), üçüncü seçenek “Uydu” (MapTiler Satellite).
  MapTiler yapılandırılmadığında yalnız “Varsayılan” görünür.
  Sunucunun Sentinel-2 karo alanları katman listesine eklenmez. Sonuç ekranındaki uydu kontrolü ayrı çalışır.
- OpenStreetMap en fazla 19. zoom düzeyine çıkar. MapTiler için doğal sınır TileJSON'daki `maxzoom` değerine
  ve karo boyutuna göre belirlenir. 512 px için Leaflet `tileSize: 512` ve `zoomOffset: -1` kullanır.
  Doğal ayrıntı seviyesi aşılırsa dijital yakınlaştırma uyarısı gösterilir.
- `/api/health` ve her yapılandırılmış TileJSON sayfa oturumunda bir kere alınır, StrictMode/ekran geçişleri paylaşır.
  Health ve metadata isteklerinde 5 saniye sınırı vardır. TileJSON, `api.ts` üzerinden doğrudan MapTiler'a gider;
  uygulama backend'iyle iletişim yine yalnız `api.ts` üzerindendir.
- Yalnız etkin katmanın görünen karoları yüklenir. Yüksek yoğunluklu ekranlarda Hybrid için [Maps API](https://docs.maptiler.com/cloud/api/maps/) `@2x` görüntüsü istenir. Tamamen başarısız olursa standart Hybrid denenir. Bu seçenek kaynak görüntünün yer çözünürlüğünü değiştirmez. Leaflet'in karo sayısını artıran detectRetina ayarı ve ekran dışı tampon kapalıdır;
  hareket/zoom bitene kadar yeni karo isteği ertelenir. Ön indirme, toplu indirme veya tile proxy yoktur.
- Metadata 401/403/429/5xx, bozuk yanıt veya ağ hatasında ilgili MapTiler katmanı sunulmaz ve uyarı gösterilir.
  Karo hatasında karar tek `tileerror` ile değil, Leaflet görünümünün tamamlanan `load` döngüsünde verilir.
  Tek hata veya kısmi başarı katmanı kapatmaz; metin uyarısı ve “Katmanı yeniden dene” düğmesi gösterilir.
  En az üç farklı karo başarısız olur ve hiç karo yüklenmezse Hybrid yerine önce Satellite, ardından OpenStreetMap denenir.
  Aynı karonun tekrar eden hataları tek sayılır. Yeni görünümde yükleme sayacı sıfırlanır.
  Başarısız sağlayıcılar yalnız o haritanın otomatik yedek zincirinde atlanır; radyo seçenekleri kaldırılmaz,
  başka haritalara taşınan veya oturumluk bir sağlayıcı yasağı yoktur. Tüm sağlayıcılar hata verirse otomatik
  istek döngüsü yapılmaz; kullanıcı tekrar deneyebilir, çizim/konum korunur.
- HTML görüntü hatası HTTP durum kodunu güvenilir biçimde sunmadığından, UI **kota dolduğunu kesin olarak iddia etmez**;
  erişim, kota veya ağ hatası olabileceğini söyler. Geçici tek karo hatası failover başlatmaz.
- Karo erişimi düzeldikten sonra katman tekrar seçilebilir veya “Katmanı yeniden dene” düğmesine basılabilir;
  tekrar deneme otomatik yedek geçmişini temizler ve sadece seçilen görünümü yeniden yükler.
  Health'teki anahtar/metadata yapılandırması değiştiyse sayfa yenilenir. Public anahtar tarayıcı Network panelinde
  görülebilir; bu nedenle doğru origin kısıtlaması gerekir. İstemci bu anahtarı saklamaz veya loglamaz.

## Karo özellikleri ve doğrulama sınırı

Ekip, 512 × 512 piksel Satellite karoları için TileJSON yanıtında `/tiles/satellite-v2/{z}/{x}/{y}`,
Hybrid için `/maps/hybrid-v4/{z}/{x}/{y}.jpg` yolunu doğruladı. İstemci Satellite adresine uzantı eklemez.
Uzantısız şablon yalnızca `https://api.maptiler.com` üzerindeki sürümlü Satellite kaynağında kabul edilir.
Hybrid için raster uzantısı gereklidir.

Resmi [SDK kaynak belgesi](https://docs.maptiler.com/sdk-js/api/sources/), `satellite-v2`, `.jpg`, kaynak `maxzoom: 20`
örneği verir. Resmi [raster kaynak örneği](https://docs.maptiler.com/sdk-js/examples/map-tiles/) 256 px,
[veri kaynakları örneği](https://docs.maptiler.com/guides/map-design/editor/data-sources/) ise 512 px tanımlar.
[Tiles API](https://docs.maptiler.com/cloud/api/tiles/) TileJSON örneğinde `satellite-v4` kullanır.
Bu farklı örneklerden hesabın gerçek metadata'sı doğrulanmış gibi tek bir sabit değer çıkarılmamıştır.

İstemci `maxzoom`, `minzoom`, raster karo adresi ve sağlayıcı atıflarını TileJSON'dan okur. Piksel boyutu P2
yapılandırmasından gelir; metadata `tileSize`/`tilesize` içeriyorsa uyuşmayan yapılandırma reddedilir.
512 px için [resmi Leaflet ayarları](https://docs.maptiler.com/guides/map-reference/raster-tile-sizes/)
uygulanır: `tileSize: 512`, `zoomOffset: -1`. Leaflet `maxNativeZoom = TileJSON.maxzoom - zoomOffset`;
örneğin kaynak 20 ise Leaflet 21'dir. 256 px için offset 0'dır. UI daha fazla büyütmeyi
“Dijital yakınlaştırma; ek görüntü ayrıntısı sağlamaz” diye etiketler. Gerçek yer çözünürlüğü veya görüntü tarihi
uydurulmaz; yerel ayrıntı seviyesinin değişebileceği belirtilir.

## Atıf ve ücretsiz plan

MapTiler etkin olduğunda [zorunlu metin atfı ve bağlı logo](https://docs.maptiler.com/guides/map-design/attribution/add-attribution/)
gösterilir; TileJSON'daki görüntü sağlayıcısı atıfları da korunur. OSM atfı tüm katmanlarda görünür;
Sonuç ekranındaki uydu analizinde Sentinel-2/EOX atfı korunur.
[Ücretsiz plan](https://www.maptiler.com/cloud/pricing/) prototip/ticari olmayan kullanım içindir.
Leaflet gibi üçüncü taraf istemciler istek bazında sayılır; SDK oturum limitleriyle karıştırılmamalıdır.
Hesap kotası ve uydu kapsamı panelden ayrıca kontrol edilmelidir. Tarayıcı/bellek paylaşımı dışında kalıcı karo
arşivi veya servis-worker önbelleği eklenmemiştir.

## Elle doğrulama

1. MapTiler yapılandırması yokken yalnız “Varsayılan” görünmeli. Sunucu Sentinel-2 adresi döndürse bile
   harita bu kaynaktan karo istememeli.
2. Sokak modunda çizgi; gelişmiş araçlarla yol/kaldırım enkesiti; arazi modunda saha/korunan çokgen çiz, düzenle ve sil.
3. MapTiler yapılandırılmışken sayfayı yenile. “Varsayılan” seçili olmalı. “Uydu - Varsayılan”ı seçince MapTiler logosu ve sağlayıcı atıfları görünmeli;
   MapTiler katmanında 10 m kısıt/notu görünmemeli, yalnız TileJSON doğal zoom sınırı aşılırsa dijital yakınlaştırma notu görünmeli.
4. “Uydu”ya geç. Görüntünün yüklendiğini ve atıfta © işaretinin doğru göründüğünü kontrol et. “Varsayılan”a dön; konum, çizim ve Geoman araçları korunmalı. Yerel detay/görüntü tarihi uyarısını kontrol et.
5. Tek görünür karoyu engelle: katman ve diğer karolar korunmalı. Sonra görünümdeki tüm karoları engelle:
   en az üç farklı hata ve sıfır başarılı karo sonrasında Hybrid → Satellite → OpenStreetMap geçişini kontrol et.
   Seçenekler görünür kalmalı; engeli kaldırıp “Katmanı yeniden dene” ile sayfa yenilemeden toparlanmayı dene.
   Network URL'lerini anahtar içerebileceği için kopyalama/loglama. Etkin olmayan katmanlardan karo isteği olmamalı.
6. Sunucu MapTiler alanını çıkardığında yüksek ayrıntılı seçenekler kaybolmalı, uygulama anahtarsız çalışmalı.

Sunucu bu yapılandırmayı `/api/health` üzerinden sunar. Canlı görüntü kontrolü için izin verilen bir origin ve geçerli tarayıcı anahtarı gerekir.

## Sonuç ekranında uydu önizlemesi

Arazi sonuçlarında “Uydu görüntüsüyle kontrol et” düğmesi, seçili harita katmanından bağımsız olarak
“Uydu” katmanının doğrulanmış MapTiler Satellite kaynağını açar. Ek bir anahtar gerekmez. Görüntü,
çizilen alanı ve yakın çevresini kapsar. Tarayıcı yalnız bu görünüm için gereken karoları ister
(deneme başına en fazla 16). Görüntü sağlayıcının doğal yakınlaştırma düzeyini aşmaz.
Önizleme sunucuya gönderilmez ve uygulama tarafından kalıcı olarak saklanmaz.

MapTiler karoları alınamazsa mevcut Sentinel-2 görüntüsü kaynağıyla gösterilir. Karo hatasında
“MapTiler görüntüsünü yeniden dene” yalnızca önizlemeyi yeniler. Modelin değerlendirdiği Sentinel-2
görüntüsü ve ayrıntı notu, MapTiler yüklendiğinde ayrı başlık altında açılabilir. NDVI ve SoilGrids
kaynakları değişmez. İki uydu görüntüsü farklı tarihlerden gelebilir.

Canlı kontrol için küçük bir arazi çizin. Sonuç ekranında düğmeye basıp aynı noktadaki “Uydu”
katmanıyla karşılaştırın. Sarı dış sınırı, varsa turuncu iç sınırları, logo ve atıfları kontrol edin.
