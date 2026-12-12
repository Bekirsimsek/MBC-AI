# P2 · Sunucu ve dış servisler — Ajan promptları

Bu promptlar araçtan bağımsızdır (Codex, Claude Code, Gemini CLI, Copilot Chat, Cursor). Kullanım sırası:

1. Ajanı `server/` içinde başlat.
2. [`../docs/agent-prompting.md`](../docs/agent-prompting.md) içindeki **başlangıç promptunu** doldurup ver.
3. Aşağıdaki **ortak bağlamı** ve ardından görevin promptunu ekle.
4. Ajan bitirince [`../docs/agent-prompting.md`](../docs/agent-prompting.md) kontrol listesini uygula.

## Ortak bağlam

```text
ORTAK BAĞLAM: URBAN2053, npm workspaces monoreposu (client: React+Vite+TS, server: Express+TS, shared: saf TS).
Kurallar: tüm sayısal alanlar SI biriminde ve adında birimiyle (length_m, area_m2); bilinmeyen değer null, asla 0.
shared içinde fetch/fs/Date.now/Math.random yok. LLM hiçbir metrik değer üretmez. Kullanıcıya giden metinler Türkçe.
API anahtarları yalnız server/.env içinde; .env asla commit edilmez. Yeni bağımlılık eklemeden önce gerekçe yaz.
Her görev Vitest testleriyle biter ve `npm test` yeşil olmalıdır.
Görev sonunda bu parçanın REPORT.md dosyasına şablona uygun kayıt ekle ve TASKS.md'de görevi işaretle.
GIT: main'de çalışma. Görev branch'i p2/<görev>-<kısa-ad> (güncel main'den). Yalnız bu branch'e commit et ve
yalnız bu branch'i pushla. Asla merge etme, force push yapma, main'e push etme.
```

## C5 · Sunucu çekirdeği ve endpointler (F1, P2)

```text
server/src: Express uygulaması, store.ts (Map<id, Analysis>, saveDemo/loadDemo JSON), routes/analyses.ts,
routes/catalog.ts, routes/geocode.ts. Plandaki endpoint tablosunun tamamını uygula; gövdeleri shared Zod
şemalarıyla doğrula; hata biçimi { error: { code, message_tr, details } }. Geometri endpointi ölçümleri
shared/geometry ile SUNUCUDA yeniden hesaplar. Nominatim servisi: 1 istek/sn kuyruğu, APP_CONTACT içeren
User-Agent, dosya önbelleği. Open-Meteo servisi (server/src/services/openMeteo.ts): archive-api.open-meteo.com/v1/archive,
son 10 tam yıl, models=era5, timezone=auto, dosya önbelleği (0.01 derece), özet için shared summarizeClimate. /api/health { ok, ai_configured, satellite_configured }.
Kabul: supertest ile her endpoint için mutlu yol + 1 hata testi; geometri olmadan senaryo isteği 409.
```

## C6 · AI fotoğraf servisi (F1, P2)

```text
shared/src/aiSchema.ts: plandaki fotoğraf analizi şeması (Zod; tüm alanlar required, additionalProperties false,
sayısal alan yok, intervention_id katalog enum'u). server/src/services/ai/: PhotoAnalyzer arayüzü + gemini (@google/genai, inlineData görsel
responseMimeType application/json + responseJsonSchema), groq (qwen/qwen3.8-27b, json_schema strict) ve mock
sağlayıcıları; seçim process.env.AI_PROVIDER, model GEMINI_MODEL / GROQ_MODEL. Planda verilen sistem talimatını
kullan. Yanıtı Zod ile yeniden doğrula; başarısızsa 1 kez tekrar dene, sonra { status: 'failed' } döndür.
multer memoryStorage, yalnız image/jpeg ve image/png, en fazla 8 MB, fotoğraf diske yazılmaz.
Kabul: mock ile T15, T16; GEMINI_API_KEY varsa gerçek tek fotoğrafla duman testi (T18) ayrı script olarak.
```

## C10 · Dayanıklılık ve demo modu (F3–F4, P2)

```text
Her dış çağrıya zaman aşımı (AI 45 sn, Open-Meteo 15 sn, Nominatim 10 sn). Hata durumunda alan null + Türkçe
uyarı; sunucu asla çökmez. Gerçek analiz tamamlanınca "Demo olarak kaydet" (server/data/demo/*.json, is_demo
true). /api/demo/:name ve arayüzde "Kayıtlı demo" rozeti. Demo konumları için iklim önbelleğini önceden doldur.
README: kurulum, .env, atfılar (OSM, Open-Meteo, uydu sağlayıcısı), bilinen sınırlar.
Kabul: E2E-3 (ağ kapalıyken uygulama açılır, kayıtlı demo gösterilir, canlı sonuç gibi sunulmaz).
```
