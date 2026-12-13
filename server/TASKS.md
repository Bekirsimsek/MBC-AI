# P2 · Sunucu ve dış servisler — Yapılacaklar

Her görev tek bir branch ve tek bir PR'dır. Bitince kutuyu işaretle ve `REPORT.md`'ye kayıt ekle. Görev metninin tamamı ve teknik ayrıntılar `PROMPTS.md` ve `../docs/plan.md` içindedir.

## Ajan görevleri

### [x] C5 · Sunucu çekirdeği ve endpointler

- **Durum (12 Ara 16:00):** Entegrasyon sorumlusu tarafından `main`'e alındı; server 25/25 geçiyor, typecheck ve build yeşil. Ayrıntı REPORT.md.

- **Faz / hedef:** F1 · 15:30–19:30 — kontrol: G1
- **Bağımlılık:** C1 (S2 stub'ları yeterli)
- **Ne / nasıl:** `PROMPTS.md` içindeki C5 promptu. Özet:

  > server/src: Express uygulaması, store.ts (Map<id, Analysis>, saveDemo/loadDemo JSON), routes/analyses.ts, routes/catalog.ts, routes/geocode.ts. Plandaki endpoint tablosunun tamamını uygula; gövdeleri shared Zod şemalarıyla doğrula; hata biçimi { error: { code, message_tr, details } }. Geometri endpointi ölçümleri shared/geometry ile SUNUCUDA yeniden hesaplar. Nominatim servisi: 1 istek/sn kuyruğu, APP_CONTACT içeren User-Agent, dosya önbelleği. Open-Meteo servisi (server/src/services/openMeteo.ts): archive-api.open-meteo.com/v1/archive, son 10 tam yıl, models=era5, timezone=auto, dosya önbelleği (0.01 derece), özet için shared summarizeClimate. /api/health { ok, ai_configured, satellite_configured }.

- **Kabul ölçütü:** supertest ile her endpoint için mutlu yol + 1 hata testi; geometri olmadan senaryo isteği 409.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

### [ ] C6 · AI fotoğraf servisi

- **Durum:** Kod main'e alındı (62455b8); 155/155 test, typecheck/build, T18 ve gerçek HTTP create/photo/get başarılı (gemini-2.5-flash). SDK/Multer tercihi ve ekip inceleme kaydı teyidi bekleniyor.

- **Faz / hedef:** F1 · 15:30–19:30 — kontrol: G0 (duman testi), G1
- **Bağımlılık:** C1, C5
- **Ne / nasıl:** `PROMPTS.md` içindeki C6 promptu. Özet:

  > shared/src/aiSchema.ts: plandaki fotoğraf analizi şeması (Zod; tüm alanlar required, additionalProperties false, sayısal alan yok, intervention_id katalog enum'u). server/src/services/ai/: PhotoAnalyzer arayüzü + gemini (@google/genai, inlineData görsel responseMimeType application/json + responseJsonSchema), groq (qwen/qwen3.8-27b, json_schema strict) ve mock sağlayıcıları; seçim process.env.AI_PROVIDER, model GEMINI_MODEL / GROQ_MODEL. Planda verilen sistem talimatını kullan. Yanıtı Zod ile yeniden doğrula; başarısızsa 1 kez tekrar dene, sonra { status: 'failed' } döndür. multer memoryStorage, yalnız image/jpeg ve image/png, en fazla 8 MB, fotoğraf diske yazılmaz.

- **Kabul ölçütü:** mock ile T15, T16; GEMINI_API_KEY varsa gerçek tek fotoğrafla duman testi (T18) ayrı script olarak.
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

### [ ] C10 · Dayanıklılık ve demo modu

- **Durum:** 43a23ce üzerinde 169/169 test (server 43), typecheck/build başarılı. Demo GET, gerçek Open-Meteo ve Nominatim başarılı; tekrar iklim isteği aynı sonucu verdi. Gerçek saha demo kayıtları, warm:demo, fiziksel ağsız arayüz E2E-3, güncel main ile entegrasyon ve ekip incelemesi bekleniyor.

- **Faz / hedef:** F3–F4 · 23:30–10:00 — kontrol: G2, G3
- **Bağımlılık:** C5, C6, C7
- **Ne / nasıl:** `PROMPTS.md` içindeki C10 promptu. Özet:

  > Her dış çağrıya zaman aşımı (AI 45 sn, Open-Meteo 15 sn, Nominatim 10 sn). Hata durumunda alan null + Türkçe uyarı; sunucu asla çökmez. Gerçek analiz tamamlanınca "Demo olarak kaydet" (server/data/demo/*.json, is_demo true). /api/demo/:name ve arayüzde "Kayıtlı demo" rozeti. Demo konumları için iklim önbelleğini önceden doldur. README: kurulum, .env, atfılar (OSM, Open-Meteo, uydu sağlayıcısı), bilinen sınırlar.

- **Kabul ölçütü:** E2E-3 (ağ kapalıyken uygulama açılır, kayıtlı demo gösterilir, canlı sonuç gibi sunulmaz).
- **Bitti sayılması için:** testler yeşil, diff okundu, `REPORT.md` kaydı var, PR başka parçadan biri tarafından incelendi.

## Elle yapılacak işler

- [x] Gemini API anahtarını Google AI Studio'dan al, `server/.env` içine koy (T18 ve HTTP doğrulandı).
- [ ] Gerekirse Groq anahtarını yedek olarak al.
- [ ] Uydu için ArcGIS Location Platform ücretsiz hesabını dene; olmazsa uydu olmadan devam kararı (G0).
- [ ] Demo laptopta temiz kurulum ve ağsız çalıştırma testi (F4).

## Ek işler

Geliştirme sırasında ortaya çıkan işler buraya eklenir (`- [ ] açıklama — neden`).

- [x] PR #30 düzeltmesi — Çok parçalı OSM alanları, iç halkalar, boş yanıt doğrulaması, süreli önbellek, gerçek İstanbul ve Konya taramaları.
- [x] Arazi taramasında Overpass güvenilirliği — `p2/fix-land-scan-overpass`. Tam sorgu, güvenli yedek, veri ve önbellek doğrulaması, İstanbul ve Konya testleri tamamlandı.
- [ ] Yol genişliği Overpass dayanıklılığı — `p2/fix-overpass-road-width`; Codex ortamında 478/478 test, typecheck ve build başarılı. Yerel canlı bağlantı HTTP 200, 1381 ms ile doğrulandı. Son entegrasyon testleri ve PR incelemesi bekleniyor.
- [x] Görsel AI kanıta bağlı yorum iyileştirmesi — `p2/fix-ai-service-grounding`; 468/468 test, canlı Gemini fotoğraf ve uydu servisi testi başarılı. PR #18 main'e alındı. Uydu yorum doğruluğu sınırlı.
- [x] Earth Data önbellek güvenilirliği — `p2/fix-earth-cache`. Mod izolasyonu, aylık NDVI yenilemesi, SoilGrids hata ve süre yönetimi, eşzamanlı sorgular ve canlı açık → kapalı → açık doğrulaması tamamlandı.
- [x] MapTiler backend MVP — `p2/maptiler-backend`. İsteğe bağlı Satellite ve Hybrid yapılandırması ile testler hazır. S3 onayı ve canlı hesap doğrulaması bekleniyor.
- [x] Kamusal veri servislerinde bağlantı güvenilirliği — `p2/public-data-transport`. Kapsamı sınırlı proxy, iptal, güvenli hata günlükleri, 25 yeni test, İstanbul ve Konya canlı doğrulaması tamamlandı.
- [x] Fotoğraf sınıflandırması ve tavsiye güvenilirliği — `p2/fix-photo-classification`. Üç gerçek Gemini yanıtı ve karşı örneklerle birlikte 18 regresyon testi tamamlandı. [Rapor ve P3 bağımlılıkları](CODEX_P2_PHOTO_CLASSIFICATION_FIX.md).
- [x] Şehir iklim verisi kurtarma ve Karabük — `p2/fix-city-climate-data`. Güvenli yenileme, dokuz şehir ve demo doğrulaması tamamlandı.
- [ ] Kota yenilenince Gaziantep ve Trabzon için `npm run warm:cities -w server -- all --missing-climate` çalıştırıp doğrula.
