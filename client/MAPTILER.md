# MapTiler yüksek ayrıntılı uydu — P1 entegrasyonu

Branch: `p1/high-resolution-satellite`. Yalnız P1 dosyaları değiştirildi. İlk inceleme tesliminde commit/push yapılmadı;
kullanıcının sonraki isteğiyle bu branch'e commit/push ve PR açılması yetkilendirildi. Merge yapılmaz.

## Mevcut durum ve P2 görevi

P1 hazırdır; canlı MapTiler için P2 bağlantısı henüz yoktur. Mevcut
[`server/src/app.ts`](../server/src/app.ts) içindeki `/api/health`, `MAPTILER_API_KEY` değişkenini
kullanmaz. Anahtarın sunucu ortamında bulunması tek başına bu entegrasyonu etkinleştirmez.
Bu çalışma sunucu ortam dosyasını okumaz veya değiştirmez.

P2 ayrı branch'inde aşağıdaki geriye uyumlu S3 uzantısını yayınlamalıdır. Bu belge bir **entegrasyon önerisidir**;
[`docs/api.md`](../docs/api.md) veya sözleşmeler değiştirilmemiştir.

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

Yukarıdaki anahtar, URL ve karo boyutu örnektir; hesaba ait canlı TileJSON ve karo boyutu P2 tarafından doğrulanmalıdır.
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

[`MapBaseLayers.tsx`](src/map/MapBaseLayers.tsx), konum, çizim ve arazi tarama haritalarında ortak kullanılır.
Leaflet, Geoman, arama, koordinatlar ve hesap akışı değiştirilmedi. Sonuç ekranındaki Sentinel-2 AI kontrolü de
bu görsel altlık çalışmasından bağımsızdır; yüksek çözünürlüklü analiz yapılmış gibi etiketlenmez.

- Geçerli MapTiler Satellite varsa ilk tercih odur; yalnız Hybrid varsa o seçilir. MapTiler yoksa OSM varsayılandır,
  sunucunun sunduğu Sentinel-2 ayrıca seçilebilir. Yapılandırılmayan MapTiler seçeneği gösterilmez.
- `/api/health` ve her yapılandırılmış TileJSON sayfa oturumunda bir kere alınır, StrictMode/ekran geçişleri paylaşır.
  Health ve metadata isteklerinde 5 saniye sınırı vardır. TileJSON, `api.ts` üzerinden doğrudan MapTiler'a gider;
  uygulama backend'iyle iletişim yine yalnız `api.ts` üzerindendir.
- Yalnız etkin katmanın görünen karoları yüklenir. Retina çoğaltma ve ekran dışı karo tamponu kapalıdır;
  hareket/zoom bitene kadar yeni karo isteği ertelenir. Ön indirme, toplu indirme veya tile proxy yoktur.
- Metadata 401/403/429/5xx, bozuk yanıt veya ağ hatasında ilgili MapTiler katmanı sunulmaz ve uyarı gösterilir.
  Bir etkin MapTiler karosu hata verirse iki MapTiler stili de sayfa oturumu boyunca devre dışı kalır;
  önce mevcut Sentinel-2, sonra OSM seçilir. Sentinel-2 hata verirse OSM seçilir. Tüm sağlayıcılar hata verirse
  tekrar döngüsüne girilmez; çizim/konum ve hata açıklaması korunur.
- HTML görüntü hatası HTTP durum kodunu güvenilir biçimde sunmadığından, UI **kota dolduğunu kesin olarak iddia etmez**;
  erişim, kota veya ağ hatası olabileceğini söyler. Geçici tek karo hatası da korumacı failover başlatır.
- Yeni anahtar/kota düzeltmesi sonrası tekrar denemek için sayfa yenilenir. Public anahtar tarayıcı Network panelinde
  görülebilir; bu nedenle doğru origin kısıtlaması gerekir. İstemci bu anahtarı saklamaz veya loglamaz.

## Karo özellikleri ve doğrulama sınırı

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
Sentinel-2/EOX atfı kendi katmanında korunur.
[Ücretsiz plan](https://www.maptiler.com/cloud/pricing/) prototip/ticari olmayan kullanım içindir.
Leaflet gibi üçüncü taraf istemciler istek bazında sayılır; SDK oturum limitleriyle karıştırılmamalıdır.
Hesap kotası ve uydu kapsamı panelden ayrıca kontrol edilmelidir. Tarayıcı/bellek paylaşımı dışında kalıcı karo
arşivi veya servis-worker önbelleği eklenmemiştir.

## Elle doğrulama

1. MapTiler alanı olmayan mevcut sunucuyla konum seç; OSM ve Sentinel-2 seçeneklerinin çalıştığını kontrol et.
2. Sokak modunda çizgi; gelişmiş araçlarla yol/kaldırım enkesiti; arazi modunda saha/korunan çokgen çiz, düzenle ve sil.
3. P2 uzantısı yayınlandığında sayfayı yenile. MapTiler Satellite varsayılan, logo ve sağlayıcı atıfları görünür olmalı.
4. Hybrid'e ve OSM/Sentinel-2'ye geç; konum, çizim ve Geoman araçları korunmalı. Yerel detay/görüntü tarihi uyarısını kontrol et.
5. Network panelinden etkin sağlayıcının karolarını engelle: MapTiler → Sentinel-2 → OSM geçişini ve uyarıyı kontrol et.
   Network URL'lerini anahtar içerebileceği için kopyalama/loglama. Etkin olmayan katmanlardan karo isteği olmamalı.
6. Sunucu MapTiler alanını çıkardığında yüksek ayrıntılı seçenekler kaybolmalı, uygulama anahtarsız çalışmalı.

Canlı MapTiler ve hesaba özgü metadata doğrulaması, mevcut backend bu uzantıyı yayınlamadığından P2 görevine bağlıdır.
