# client — P1 Arayüz kuralları

Bu dosya kök `AGENTS.md` dosyasına eklenir; çelişki olursa bu dosya geçerlidir.

- Yalnız `client/**` altında dosya oluştur veya değiştir.
- Sunucuyla yalnız `src/api.ts` üzerinden konuş. `VITE_USE_FIXTURES=true` iken `shared/fixtures/*.json` kullanılır.
- Hesap yapma. Çizim sırasındaki anlık önizleme için yalnız `shared` fonksiyonlarını çağır; kaydettikten sonra sunucunun
  döndürdüğü değeri göster (gerçek kaynak sunucudur).
- API anahtarı kullanma. Uydu karo URL'si `/api/health` yanıtından gelir; yapılandırılmamışsa uydu düğmesi gizlenir.
- "© OpenStreetMap contributors" atfı her zaman görünür. Konum aramada otomatik tamamlama yok, yalnız "Ara" düğmesi.
- Her ölçüm değerinin yanında kaynağı/yöntemi görünür; `null` değer "bilinmiyor" yazılır, asla `0` yazılmaz.
- Varsayılan genişlikler "prototip parametresi, mevzuat değil" etiketiyle gösterilir.
- Çokgen modundaki şema "dağılım şeması, yerleşim değil" diye etiketlenir.
- Durumlar renk dışında metinle de gösterilir; tüm kontroller klavyeyle kullanılabilir.
- Kayıtlı demo ve mock AI sonuçları her zaman rozetle etiketlenir ("Kayıtlı demo", "Deneme verisi").
- Fotoğraf yüklemeden önce canvas ile en uzun kenar 1600 px JPEG'e küçült (EXIF silinir) ve kişisel veri uyarısı göster.
- Yeni UI kütüphanesi ekleme; sade CSS (modüller) yeterli.
- Git: yalnız `p1/<görev>-<kısa-ad>` branch'inde çalış ve yalnız onu pushla. `main`'e commit/push ve merge yasak (kök `AGENTS.md` §8).
