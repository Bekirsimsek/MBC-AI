# Ekip sözleşmeleri, sınırlar ve AI sağlayıcı kararı

Bu belge üç parçanın (P1 Arayüz, P2 Sunucu, P3 Hesap çekirdeği) birbirleriyle nasıl konuştuğunu tanımlar. Kurallar
`AGENTS.md` ile birlikte bağlayıcıdır. Mimari ayrıntılar için [plan.md](plan.md).

## Parçalar, sahiplik ve sınırlar

Her dosyanın tek bir sahibi vardır. Sahibi olmayan biri o dosyayı değiştirmek isterse sahibine yazar veya sahibin onaylayacağı küçük bir PR açar; başkasının klasörüne doğrudan commit atılmaz.

|  | P1 · Arayüz | P2 · Sunucu ve dış servisler | P3 · Hesap çekirdeği ve veri |
| --- | --- | --- | --- |
| Sahip olunan yollar | `client/**` | `server/src/**`, `server/data/demo/**`, `.env.example`, kök `package.json` scriptleri | `shared/**`, `server/data/catalog/**`, `docs/**`, `AGENTS.md` dosyaları |
| Ajan görevleri | C3, C4, C8, C9 | C5, C6, C10 | C1, C2, C7 |
| Teslim ettiği | 5 adımlı sihirbaz, harita/çizim, sonuç ekranı, kesit ve dağılım şemaları | Tüm HTTP endpointleri, AI/iklim/geocode servisleri, hata biçimi, demo kayıtları | Zod şemaları, geometri/iklim/bitki/senaryo motorları, fixture JSON'ları, kaynaklı katalog |
| Kullandığı sözleşme | S1 şema, S3 HTTP API | S1 şema, S2 hesap fonksiyonları, S4 AI arayüzü | — (S1 ve S2'yi kendisi yayınlar) |
| Yayınladığı sözleşme | — | S3 HTTP API, S4 AI arayüzü | S1 şema, S2 hesap fonksiyonları |
| Yapamaz | Geometri/senaryo hesabı yazmak (yalnız `shared` fonksiyonlarını çağırır), API anahtarı kullanmak, dış servislere doğrudan istek atmak (OSM karoları hariç) | Hesap mantığını sunucuya kopyalamak, şemayı yerel olarak genişletmek, kataloğa değer eklemek | Sunucu veya arayüz kodu yazmak, `shared` içinde ağ/dosya/zaman/rastgele kullanmak, kaynaksız katalog değeri girmek |
| Ek sorumluluk | Demo ekran akışı, arayüz erişilebilirliği | README kurulum, dış servis anahtarları, demo laptop kurulumu | Saha fotoğrafları ve ölçümleri, E2E testleri, sunum |

İstisna: her parça kendi klasöründeki `TASKS.md`, `PROMPTS.md` ve `REPORT.md` dosyalarının sahibidir ve onları kendisi günceller. `docs/reports/GATES.md` kapı toplantısını yöneten kişi tarafından güncellenir.

Bağımlılık sırası: P3 C1'i (şemalar + iskelet) F0 içinde bitirir; P1 ve P2 bundan sonra paralel çalışır. P1, P2'nin endpointleri hazır olana kadar P3'ün fixture'larıyla çalışır; P2, P3'ün motorları hazır olana kadar S2 imzalarının boş (stub) uygulamalarını kullanır. Kimse başkasını beklemek zorunda kalmaz.


## Sözleşmeler (S1–S4)

Dört sözleşme vardır ve her birinin tek bir yayıncısı olur. Bir sözleşme yalnız yayıncısının PR'ıyla ve onu kullanan kişinin onayıyla değişir.

```mermaid
flowchart LR
  P3[P3 · Hesap çekirdeği<br/>shared/] -- S1 şema --> P1[P1 · Arayüz<br/>client/]
  P3 -- S1 şema + S2 hesap fonksiyonları --> P2[P2 · Sunucu<br/>server/]
  P2 -- S3 HTTP API --> P1
  P2 -- S4 AI arayüzü --> X[Gemini / Groq / mock]
```

| Sözleşme | Yayıncı | Kullanan | Dosya |
| --- | --- | --- | --- |
| S1 Veri şeması | P3 | P1, P2 | `shared/src/schemas.ts`, `shared/src/aiSchema.ts`, `shared/fixtures/*.json` |
| S2 Hesap fonksiyonları | P3 | P2 (P1 yalnız önizleme için) | `shared/src/index.ts` |
| S3 HTTP API | P2 | P1 | `docs/api.md` |
| S4 AI sağlayıcı arayüzü | P2 | P2 içi | `server/src/services/ai/` |

**S1 · Veri şeması** (yayıncı P3, dosya `shared/src/schemas.ts` + `shared/src/aiSchema.ts`). Ana plandaki veri modelinin Zod hali; tüm tipler `z.infer` ile türetilir ve kimse elle tip yazmaz. Dosyada `export const CONTRACT_VERSION = 1` bulunur; geriye uyumsuz her değişiklikte artırılır ve PR başlığı `[contract]` ile başlar. P3 ayrıca `shared/fixtures/street.analysis.json` ve `lot.analysis.json` dosyalarını üretir: şemadan geçen, gerçekçi, tam doldurulmuş örnek analizler. P1 bunlarla çalışır.

**S2 · Hesap fonksiyonları** (yayıncı P3, giriş noktası `shared/src/index.ts`). Hepsi saf ve eşzamanlıdır; kullanıcı hatasında fırlatmaz, `Result` döner:

```ts
type Result<T> = { ok: true; value: T; warnings: string[] } | { ok: false; errors: { code: string; message_tr: string }[] };

computeMeasurements(geometry: SiteGeometry, mode: GeometryMode, params: DesignParams,
                    field: FieldMeasurement[]): Result<{ measurements: Measurement[] }>;
summarizeClimate(daily: OpenMeteoDaily, period: { start: string; end: string }): ClimateSummary; // eksikse alanlar null
filterPlants(catalog: PlantRecord[], climate: ClimateSummary | null, ctx: PlantContext): PlantCandidate[];
buildScenarios(input: ScenarioInput): Result<{ scenarios: Scenario[] }>; // geçersiz senaryo valid:false ile gelir
validateCatalog(plants: unknown, interventions: unknown): Result<{ plants: PlantRecord[]; interventions: Intervention[] }>;
```

P3, C1 ile birlikte bu imzaları boş gövdeyle (stub) yayınlar; P2 ilk saatten itibaren bunları çağırabilir. Gerçek uygulamalar F1'de gelir, imza değişmez.

**S3 · HTTP API** (yayıncı P2, belge `docs/api.md`). Ana plandaki endpoint tablosu aynen geçerlidir: gövde ve yanıtlar S1 tipleridir, hata biçimi `{ error: { code, message_tr, details? } }`. P2 her endpoint için `docs/api.md`'ye bir örnek istek/yanıt ekler. P1 `client/src/api.ts` içinde tek bir anahtarla (`VITE_USE_FIXTURES=true`) fixture'lar ile gerçek sunucu arasında geçiş yapar.

**S4 · AI sağlayıcı arayüzü** (yayıncı P2, `server/src/services/ai/`). Sağlayıcı değişimi sunucunun geri kalanını etkilemez:

```ts
interface PhotoAnalyzer {
  name: 'gemini' | 'groq' | 'mock';
  analyze(image: { bytes: Buffer; mime: 'image/jpeg' | 'image/png' }, catalogIds: string[]): Promise<PhotoAnalysis>;
} // her sağlayıcı S1 aiSchema'yı JSON şeması olarak gönderir, yanıtı Zod ile doğrular, başarısızlıkta status:'failed' döner
```

**Değişiklik kuralları:** 12 Aralık 19:30'dan (G1 öncesi entegrasyon başlangıcı) sonra S1 ve S2'de yalnız geriye uyumlu değişiklik yapılır (alan eklemek serbest, silmek veya yeniden adlandırmak yasak). 23:30'dan sonra sözleşmeler dondurulur.

12 Aralık 22:05 geriye uyumlu S2 eklemeleri (isteğe bağlı): `ScenarioInput.photo_facts` (canlı fotoğraf gözlemleri, yalnız açıklama ve müdahale kimliği; sayı yok), `Scenario.evidence_links` (hangi gözlem/iklim verisi senaryoyu nasıl değiştirdi), `Allocation.plant_id` (seçilen katalog bitkisi).


## Ücretsiz AI API kararı

Ana sağlayıcı **Gemini API ücretsiz katmanı**, varsayılan model `gemini-2.5-flash` (`.env.example`, `GEMINI_MODEL`). 12 Aralık ekip testinde `gemini-3.8-flash` ilk denemede zaman aşımına uğradı, `gemini-2.5-flash` gerçek fotoğrafla şemaya uygun yanıt verdi (`server/REPORT.md`, C6/C10 kayıtları); model `GEMINI_MODEL` ile değiştirilebilir. Türkiye desteklenen bölgeler arasında, görsel girdi alıyor ve JSON şemasına uygun çıktı verebiliyor. Bedeli, ücretsiz katmanda gönderilen içeriğin Google ürünlerini geliştirmek için kullanılabilmesi. Bu yüzden yalnız ekibin kendi çektiği, yüz ve plaka içermeyen fotoğraflar gönderilir.

| Sağlayıcı | Model | Koşul (doğrulandı) | Rol |
| --- | --- | --- | --- |
| Gemini API | `gemini-2.5-flash` (varsayılan; alternatif `gemini-3.8-flash`, `gemini-3.5-flash-lite`) | Ücretsiz katmanda "Free of charge"; ücretsiz katman verisi ürün geliştirmede kullanılır ([fiyat](https://ai.google.dev/gemini-api/docs/pricing)); Türkiye listede ([bölgeler](https://ai.google.dev/gemini-api/docs/available-regions?hl=tr)); JS SDK `@google/genai`, `responseMimeType: "application/json"` + `responseJsonSchema` ([structured output](https://ai.google.dev/gemini-api/docs/generate-content/structured-output?hl=en)) | Ana |
| Groq | `qwen/qwen3.8-27b` | Görsel girdi + JSON modu ([vision](https://console.groq.com/docs/vision)); strict `json_schema` destekli modeller arasında ([structured outputs](https://console.groq.com/docs/structured-outputs)); 30 istek/dk, 1.000 istek/gün, 8K token/dk ([limitler](https://console.groq.com/docs/rate-limits)) | Yedek |
| Mock | Sabit JSON | Ağ ve anahtar gerektirmez; yanıt `model: "mock"` ile etiketlenir, arayüzde "Deneme verisi" rozeti çıkar | Geliştirme ve testler |

Doğrulanmayan iki nokta Faz 0 duman testinde kontrol edilir: Gemini'nin ücretsiz katmandaki dakika/gün limitleri (doküman sayı vermiyor, AI Studio'da görünüyor) ve görsel girdiyle şema çıktısının birlikte çalışması. Demo için bu limitler fazlasıyla yeterli: bir analiz tek bir AI çağrısıdır.

Ortam değişkenleri (`server/.env`): `AI_PROVIDER=gemini|groq|mock`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`.  uydu için de ücretsiz yol ArcGIS Location Platform'un ücretsiz hesabıdır, alınamazsa yalnız OSM haritası kullanılır.

