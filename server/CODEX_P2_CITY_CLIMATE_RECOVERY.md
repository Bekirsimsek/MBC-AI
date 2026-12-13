# Kentİz 2053 · Şehir karnesi veri kurtarma

13 Aralık 2026 · `p2/fix-city-climate-data` · Taban `eaa1b9bbe63665881dfe3309a2afd4fd45991142` · Kod ve veri commit’i `e030670edda84738a677893ac5e8cd52f0129330`

**Demo sonucu** Dokuz şehir API’de listelendi. İstanbul ve Karabük dahil yedi şehrin iklim karnesi hazır. Sekiz eski kaydın emisyon ve hava kalitesi bölümleri başlangıç commit’iyle derin eşit. Gaziantep ve Trabzon için iklim alanları kota nedeniyle hâlâ `null`.

## Canlı veri ve göstergeler

Başlangıçta sekiz şehirde de ERA5 ve CMIP6 boştu. Koordinatlar enlem ve boylamdır. HTTP sütununda sırasıyla ERA5 ve CMIP6 durumları var. ERA5 1991–2025 için 35 tam yıl içeriyor. T, ≥30 °C gün/yıl ve yağış değişimi 2016–2025 dönemine aittir. ΔT ve yağış farklarının referansı 1991–2020’dir. Son sütundaki °C değerleri MPI, MRI ve shared motorunun model ortalamasıdır.

| Şehir | Merkez | HTTP | Yıl / model | T °C | ΔT °C | Sıcak gün | Yağış % | 2041–2050 ΔT °C |
|---|---|---|---|---:|---:|---:|---:|---|
| İstanbul | 41.01, 28.98 | 200/200 | 35 / 2 | 16,0 | +0,8 | 11 | +1 | 1,9 / 1,4 / 1,7 |
| Karabük | 41.20488, 32.62768 | 200/200 | 35 / 2 | 15,3 | +1,1 | 77 | +2 | 1,8 / 1,4 / 1,6 |
| Ankara | 39.93, 32.86 | 200/200 | 35 / 2 | 13,9 | +0,6 | 75 | −3 | 1,8 / 1,5 / 1,7 |
| İzmir | 38.42, 27.14 | 200/200 | 35 / 2 | 19,2 | +0,8 | 118 | −1 | 1,9 / 1,3 / 1,6 |
| Bursa | 40.19, 29.06 | 200/200 | 35 / 2 | 16,1 | +0,6 | 59 | −2 | 1,9 / 1,3 / 1,6 |
| Antalya | 36.89, 30.71 | 200/200 | 35 / 2 | 20,7 | +1,0 | 133 | −9 | 1,8 / 1,3 / 1,6 |
| Konya | 37.87, 32.48 | 200/200 | 35 / 2 | 14,6 | +0,9 | 72 | +7 | 1,8 / 1,5 / 1,7 |
| Gaziantep | 37.07, 37.38 | sorgulanmadı | — | — | — | — | — | — |
| Trabzon | 41.00, 39.72 | sorgulanmadı | — | — | — | — | — | — |

**Karabük** [GeoNames / Open-Meteo](https://geocoding-api.open-meteo.com/v1/search?name=Karabuk&countryCode=TR&language=tr) PPLA 744562, [GADM 4.1](https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_TUR_1.json) ve [Climate TRACE il poligonu](https://api.climatetrace.org/v6/admins/TUR.43_1/geojson) `TUR.43_1` ile eşleşti (HTTP 200). [Climate TRACE v6](https://climatetrace.org/data) 2023 Türkiye envanterinde 24 sayfa HTTP 200, 23.040 satır ve 22.747 benzersiz kimlik görüldü. Eşit değerli sayfa sınırlarında yinelenen kimlikler bir kez sayıldı. İl içinde bulunan 129 benzersiz varlıktan shared sınıflandırmasıyla 6,33 milyon t CO₂e hesaplandı. Sayfalama bazı varlıkları atlayabilir. Bu değer resmi il toplamı değildir. [CAMS](https://open-meteo.com/en/docs/air-quality-api) 2025 sorgusu HTTP 200 (1,46 sn), dört kirleticinin her birinde 8.760 saat, PM₂.₅ yıllık ortalama 22,4 µg/m³. İklim ve hava verisi merkez yakınındaki model hücresini temsil eder.

## Kök neden ve sınırlar

- Eski akış bağımsız sorguları tek başarısızlıkta kaybediyor, envanter hatasında önceki emisyonu silebiliyordu. Node 24.22.3 ortamında HTTPS_PROXY tanımlıydı. Aynı kısa ERA5 isteğinde varsayılan fetch 4 sn sonunda zaman aşımına uğradı, kapsamı sınırlı proxy ile HTTP 200 (286 ms) döndü. İlk dosyaların neden boş kaydedildiğini kanıtlayacak eski günlük yok.
- İstanbul’un özgün [ERA5](https://open-meteo.com/en/docs/historical-weather-api) sorgusu HTTP 200 (1,20 sn, 412.643 bayt), [CMIP6](https://open-meteo.com/en/docs/climate-api) HTTP 200 (1,84 sn, 912.669 bayt). İkisi de 4 MiB altında. Geçerli URL’lerde 400, 429 veya 5xx gözlenmedi. Canlı yanıtlar geçici olarak tutulup doğrulama ve shared toplama kodundan geçirildi. İstanbul’un uzun CMIP6 yanıtından yalnız gerekli iki dönem ayrıldı.
- [Open-Meteo ücretsiz kullanım](https://open-meteo.com/en/pricing) ticari olmayan kullanım için dakikada 600, saatte 5.000, günde 10.000 ağırlıklı çağrı. İstanbul’un eski CMIP6 isteği tek başına 939,21 ağırlık gösterdi. Kullanılmayan sütunları ve ara yılları çıkarınca Karabük’te ERA5 273,94 (1,17 sn), CMIP6 234,81 + 78,26 (3,33 + 0,45 sn) oldu. Ölçülen toplam yaklaşık 4.840 olduğunda duruldu. Kesin kalan hesap kotası bilinmiyor.
- ERA5 günlük ortalama, maksimum °C ve yağış mm kontrol edildi. CMIP6 HighResMIP sağlayıcıya göre RCP8.5’e yakın yüksek emisyon varsayımı kullanır. Çoklu modelde `temperature_2m_mean_<model>`, tek modelde `temperature_2m_mean` döndü. Yedi şehirde `EC_Earth3P_HR` 2050’nin 365 gününde boş olduğundan model `null` kaldı. `MPI_ESM1_2_XR` ve `MRI_AGCM3_2_S` için model başına 10.958 referans ve 3.652 gelecek günü doğrulandı. Her fark kendi model normaline göredir. P3 motorunun %90 kapsam eşiği dokuz yılı kabul edebildiğinden P2 önce tam dönem arar. P3’te “hepsi” ifadesi yalnız verisi tam modelleri kapsar.

## Güvenli yenileme ve testler

- `services/warmCities.ts`, `warmCitiesCli.ts`, `cityClimate.ts` ve `publicDataTransport.ts` ile değişen kaynaklar bağımsız doğrulanır. Atomik yeniden adlandırma öncesi CityDataSchema çalışır. Hatalı dosya üzerine yazılmaz. İki yeni Open-Meteo GET yolu eklendi. Sınırlar korunuyor. Climate TRACE tam yenilemede Node fetch kullanır. Proxy gereken ortamda Node 24.5+ için süreçte `NODE_USE_ENV_PROXY=1` seçilebilir.
- `--missing-climate` CAMS ve emisyona dokunmaz. Açıkça null olarak kaydedilmiş eksik model, diğer modeller tam ise yalnız tam yenilemede tekrar sorgulanır. `fetched_at` son içerik değişiminin UTC günüdür. `routes/cities.ts` aynı gün değişen profilde eski planı kullanmaz. Yedi JSON dosyası ve P2 raporları güncellendi.
- `cities.test.ts` ve `warmCities.test.ts` dahil 810/810 test geçti (302 shared, 277 server, 231 client). Typecheck, build ve diff kontrolü başarılı. Vite paket boyutu uyarısı verdi. İstanbul ve Karabük’te ikinci iklim yenilemesi dosyaları değiştirmedi.
- Yerel Express’te liste ve dokuz profil HTTP 200. P1 seçenekleri bu listeden üretiyor. İstanbul ve Karabük planları HTTP 200, altışar eylem, `source=rules`. Tarayıcı ve canlı Gemini testi yapılmadı.

### Windows PowerShell

Depo kökünde sunucuyu `npm run start -w server` ile başlatın. İkinci pencerede aşağıdaki komutlar çalışır. Plan çağrısında yerel AI ayarları geçerlidir.

```powershell
$u = 'http://localhost:3001/api/cities'
(Invoke-RestMethod $u).name_tr
foreach ($id in 'istanbul','karabuk') {
  (Invoke-RestMethod "$u/$id").indicators | Select-Object key,value,period
  (Invoke-RestMethod "$u/$id/plan" -Method Post).source
}
npm run warm:cities -w server -- istanbul --missing-climate
# Saatlik kota yenilendikten sonra kalan iki şehir için
npm run warm:cities -w server -- all --missing-climate
```
