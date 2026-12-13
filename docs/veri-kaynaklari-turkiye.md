# Türkiye geneli açık coğrafi veri kaynakları kataloğu

Sahibi P3. Bu belge yalnız **kaynak kataloğudur**: ham veri repoya kopyalanmaz (repo herkese açıktır, veriler büyüktür ve
güncellenir). Lisans ve çözünürlük bilgileri 13 Ara 2026'da tablodaki kaynak sayfalarından okundu; kullanmadan önce
lisans sayfasına yeniden bakın. "Uygulamada" sütunu, verinin URBAN2053'te nerede kullanıldığını veya kullanılabileceğini söyler;
"kullanılıyor" yazanlar kodda bugün çağrılan servislerdir.

Kural hatırlatması (kök `AGENTS.md` §5–6, §11): dış servislere toplu istek atma, karo önceden indirme ve otomatik tamamlama yok;
her kaynak görünür atıf ister.

## 1. Kullanılan kaynaklar
| Veri | Sağlayıcı | Lisans | Çözünürlük / kapsama | Erişim | Uygulamada |
| --- | --- | --- | --- | --- | --- |
| OpenStreetMap (yol, kaldırım, bina, park) | OpenStreetMap Foundation | ODbL; "© OpenStreetMap contributors" atfı ve ODbL bağlantısı ([telif](https://www.openstreetmap.org/copyright)) | vektör, dünya | `tile.openstreetmap.org` (karo), Overpass, Nominatim | **kullanılıyor**: harita altlığı, yol genişliği, arazi taraması, adres arama |
| ERA5 yeniden analiz (Open-Meteo arşivi üzerinden) | ECMWF / Copernicus C3S; Open-Meteo | CC BY ([CDS](https://cds.climate.copernicus.eu/doi/10.24381/cds.adbb2d47)); Open-Meteo CC BY 4.0, ticari olmayan ücretsiz kullanım | 0,25° × 0,25°, saatlik, 1940–bugün | `archive-api.open-meteo.com/v1/archive?models=era5` | **kullanılıyor**: iklim özeti, `min_temp_c` ile bitki filtresi |
| Copernicus DEM GLO-90 (Open-Meteo Elevation API) | ESA / Copernicus; Open-Meteo | GLO-90 dünya genelinde ücretsiz lisans; Copernicus ve Open-Meteo atfı ([Elevation API](https://open-meteo.com/en/docs/elevation-api)) | 90 m, yüzey modeli (DSM: bina ve ağaç dahil) | `api.open-meteo.com/v1/elevation` | **kullanılıyor**: rakım |
| Sentinel-2 L2A | ESA / Copernicus; Microsoft Planetary Computer | Copernicus Sentinel veri lisansı: serbest kullanım, "Contains modified Copernicus Sentinel data [yıl]" atfı ([lisans](https://ewds.climate.copernicus.eu/licences/ec-sentinel)) | 10 m (görünür/NIR bantlar), ~5 gün tekrar | Planetary Computer STAC | **kullanılıyor**: NDVI |
| Sentinel-2 cloudless mozaik | EOX IT Services | 2016: CC BY 4.0; 2018–2024: **CC BY-NC-SA 4.0** ([EOX](https://eox.at/2025/03/sentinel-2-cloudless-2024/)) | ~10 m, yıllık bulutsuz mozaik | `tiles.maps.eox.at` WMTS | **kullanılıyor**: uydu altlığı. Ticari kullanımda 2016 katmanına geçilmeli. |
| SoilGrids 2.0 | ISRIC | CC BY 4.0 ([belge](https://docs.isric.org/globaldata/soilgrids/)) | 250 m, 6 standart derinlik; pH, organik karbon, kum/silt/kil, hacim ağırlığı, KDK, azot | REST (şu an duraklatılmış, beta), WCS, WebDAV | **kullanılıyor**: toprak dokusu. REST kesintisine karşı WCS yedeği düşünülmeli. |
| Climate TRACE varlık düzeyi emisyonlar (v6 API) | Climate TRACE koalisyonu | CC BY 4.0, "Climate TRACE" atfı ([veri](https://climatetrace.org/data)) | Tesis ve ilçe düzeyi kaynaklar (karayolu, bina yakıtı, santral, çimento, atık...), yıllık, CO₂e (100 yıl) | `api.climatetrace.org/v6/assets`, il sınırı `admins/{id}/geojson` (GADM) | **kullanılıyor**: Şehir karnesi 2053, il içi kaynakların toplamı. Resmî il envanteri değildir |
| CAMS Avrupa hava kalitesi (Open-Meteo Air Quality API) | ECMWF / Copernicus CAMS; Open-Meteo | Copernicus atfı; Open-Meteo CC BY 4.0 ([belge](https://open-meteo.com/en/docs/air-quality-api)) | ~10 km model, saatlik PM2.5, PM10, NO₂, O₃ | `air-quality-api.open-meteo.com/v1/air-quality` | **kullanılıyor**: Şehir karnesi, DSÖ 2021 kılavuzuyla karşılaştırma |
| CMIP6 HighResMIP (Open-Meteo Climate API) | CMIP6 modelleri; Open-Meteo | CC BY 4.0 ([belge](https://open-meteo.com/en/docs/climate-api)) | ~10–50 km, günlük, 1950–2050; RCP8.5'e yakın senaryo | `climate-api.open-meteo.com/v1/climate` | **kullanılıyor**: Şehir karnesi, 2041–2050 ısınma projeksiyonu (3 model) |

## 2. Eklenebilecek ücretsiz kaynaklar
| Veri | Sağlayıcı | Lisans | Çözünürlük / kapsama | Erişim | Uygulamada nerede |
| --- | --- | --- | --- | --- | --- |
| ESA WorldCover 2021 v200 | ESA / VITO | CC BY 4.0 ([Zenodo](https://zenodo.org/records/7254221)) | 10 m, 11 arazi örtüsü sınıfı, 2021 | Zenodo, AWS Open Data, Earth Engine | Arazi taramasında yeşil/yapılı/çıplak alan oranı; NDVI'ya ikinci kanıt |
| Dynamic World V1 | Google, National Geographic Society, WRI | CC BY 4.0 ([katalog](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_DYNAMICWORLD_V1)) | 10 m, 9 sınıf, 2015-06-27'den bugüne, Sentinel-2 her geçişte | Earth Engine | Mevsimsel arazi örtüsü değişimi (boş arazinin gerçekten boş olup olmadığı) |
| Copernicus DEM GLO-30 | ESA / Copernicus | Copernicus lisansı, kamuya ücretsiz ([AWS kaydı](https://registry.opendata.aws/copernicus-dem/)) | 30 m DSM; bazı ülke karoları kamuya açık değil (Türkiye için ayrıca doğrulanmalı) | AWS Open Data, Copernicus Data Space | Eğim ve yağmur suyu akış yönü; yağmur bahçesi yeri |
| GHSL Built-up Surface (GHS-BUILT-S R2023A) | AB Ortak Araştırma Merkezi (JRC) | CC BY 4.0 ([AWS kaydı](https://registry.opendata.aws/ghs-built-s/)) | 10 m (yalnız 2018); 100 m ve 1 km 1975–2030, 5 yıllık | AWS Open Data, JRC | Yapılaşma yoğunluğu, ısı adası bağlamı |
| Hansen Global Forest Change | Univ. of Maryland | CC BY 4.0 ([katalog](https://developers.google.com/earth-engine/datasets/catalog/UMD_hansen_global_forest_change_2020_v1_8)) | ~30 m (Landsat), yıllık ağaç örtüsü kaybı | Earth Engine, GLAD | Kent çevresi ağaç örtüsü kaybı |
| CORINE Land Cover 2018 | EEA / Copernicus Land | Tam, açık ve ücretsiz erişim; kaynak belirtilmeli, değiştirilmiş veri belirtilmeli ([EEA kaydı](https://sdi.eea.europa.eu/catalogue/srv/api/records/960998c1-1870-4e82-8051-6485205ebbac)) | 100 m raster, 25 ha en küçük alan, 44 sınıf, EEA39. **Türkiye'nin 2018 kapsamı okunan sayfada doğrulanamadı** (1990 ve 2006 sürümlerinde Türkiye geçiyor) | CLMS (giriş gerekir), Earth Engine | Avrupa ile karşılaştırılabilir arazi kullanımı |
| WorldClim 2.1 | worldclim.org | Sayfada açık lisans yazmıyor; Fick & Hijmans (2017) atfı isteniyor ([sayfa](https://worldclim.org/data/worldclim21.html)). **Lisans netleşmeden ürüne koyma.** | 30″ (~1 km) – 10′; 1970–2000 aylık sıcaklık, yağış, güneş, rüzgâr + 19 biyoiklim değişkeni | worldclim.org | Uzun dönem iklim normali (ERA5'e ek) |
| HydroSHEDS v1 | WWF / McGill | Bilimsel, eğitim ve ticari kullanım ücretsiz; ayrıntılı lisans teknik belgede ([ürün](https://hydrosheds.org/products/hydrosheds)) | 3″, 15″, 30″, 5′, 6′ | hydrosheds.org | Dere ağı ve havza; taşkın/yağmur suyu bağlamı |
| GBIF tür kayıtları | GBIF | Veri setine göre CC0, CC BY veya CC BY-NC ([koşullar](https://gbif.org/terms)) | nokta kayıtları | GBIF API (tekil sorgu) | Bir türün o ilde doğal kaydı var mı (bitki kataloğu için kanıt); CC BY-NC kayıtlar ticari kullanımda ayıklanmalı |

## 3. Bitki kataloğu için tür bilgisi kaynakları
| Kaynak | Ne verir | Not |
| --- | --- | --- |
| Kew POWO | Türkiye'de doğal yayılış ("Native to") | `native_tr` alanının birincil kaynağı |
| NC State Extension Plant Toolbox | USDA zon, boy, genişlik, ışık, nem, bakım, zehirlilik | `server/data/catalog` dönüştürme kuralları bu kaynağa göre yazıldı |
| Missouri Botanical Garden Plant Finder | Zon, yayılım, su, bakım | Mevcut kayıtların bir kısmı |
| Utah State Univ. Tree Browser | Ağaç büyüme hızı | `growth_rate` |
| EUFORGEN | Avrupa ağaç türlerinin doğal yayılışı | Türk fındığı gibi POWO sayfası okunamayan türlerde |
| *Türkiye Bitkileri Listesi (Damarlı Bitkiler)*, Güner vd. (2012) | Türkiye florasının resmî adlandırması | Basılı/çevrim içi; lisansı ayrıca kontrol edilmeli, değer kaynağı olarak henüz kullanılmadı |

## 4. Açık sorular
- CORINE 2018 ve Copernicus DEM GLO-30 için Türkiye kapsamı CLMS/ESA karo listesinden doğrulanmalı.
- EOX 2018+ mozaiği ticari olmayan lisanslıdır; hackathon sonrası ürünleşirse 2016 katmanı veya Sentinel-2 L2A kullanılmalı.
- Yeni bir kaynağı kodda kullanmak P2 (sunucu) işidir; bu belge yalnız seçenekleri listeler.
