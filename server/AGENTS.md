# server — P2 Sunucu ve dış servisler kuralları

Bu dosya kök `AGENTS.md` dosyasına eklenir; çelişki olursa bu dosya geçerlidir.

- Yalnız `server/**` (katalog hariç), `.env.example` ve kök `package.json` scriptlerinde değişiklik yap.
- Hesap mantığı yazma; `shared` fonksiyonlarını çağır. Geometri ölçümlerini her zaman sunucuda yeniden hesapla.
- Her istek gövdesini `shared` Zod şemasıyla doğrula. Hata biçimi: `{ error: { code, message_tr, details? } }`.
- Dış çağrılara zaman aşımı: AI 45 sn, Open-Meteo 15 sn, Nominatim 10 sn. Hata olursa ilgili alan `null` kalır,
  `warnings` dizisine Türkçe mesaj eklenir; sunucu çökmez, mümkünse kısmi sonuç döner.
- AI sağlayıcıları `src/services/ai/` altında `PhotoAnalyzer` arayüzünü uygular (`gemini`, `groq`, `mock`).
  Yanıtı Zod ile doğrula, 1 kez yeniden dene, sonra `status: 'failed'` döndür.
- Fotoğrafı diske yazma ve loglama; yalnız bellekte işle (multer memoryStorage, JPEG/PNG, en fazla 8 MB).
- Nominatim: en fazla 1 istek/sn kuyruğu, `APP_CONTACT` içeren User-Agent, dosya önbelleği. Open-Meteo: `models=era5`,
  son 10 tam yıl, dosya önbelleği (koordinat 0,01°'ye yuvarlanır).
- Yeni endpoint veya alan eklersen `docs/api.md` dosyasına örnek istek/yanıt eklemesi için P3'e bildir ya da PR aç
  (S3 sözleşmesi; `docs/` P3'ündür).
- Testlerde gerçek ağ çağrısı yok, mock kullan. Gerçek AI duman testi ayrı bir scripttir (`npm run smoke:ai`).
- `.env` dosyasını asla oluşturup commit etme; yalnız `.env.example` güncellenir.
- Git: yalnız `p2/<görev>-<kısa-ad>` branch'inde çalış ve yalnız onu pushla. `main`'e commit/push ve merge yasak (kök `AGENTS.md` §8).
