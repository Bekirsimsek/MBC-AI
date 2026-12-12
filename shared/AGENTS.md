# shared — P3 Hesap çekirdeği kuralları

Bu dosya kök `AGENTS.md` dosyasına eklenir; çelişki olursa bu dosya geçerlidir.

- Yalnız `shared/**`, `server/data/catalog/**`, `docs/**` ve `AGENTS.md` dosyalarında değişiklik yap.
  (İstisna: C1 iskelet görevi kök yapılandırma dosyalarını ve boş `client/`, `server/` iskeletlerini oluşturur.)
- Saf TypeScript: `fetch`, `fs`, `process.env`, `Date.now`, `Math.random`, `console.log` yok. Aynı girdi = aynı çıktı.
- Kullanıcı hatasında `throw` etme; `Result { ok: false, errors: [{ code, message_tr }] }` döndür.
- Geometri Turf.js ile yapılır; koordinatlar WGS84 GeoJSON `[lon, lat]`. Piksel tabanlı veya LLM tabanlı ölçüm yok.
- S2 imzaları (`src/index.ts`) sözleşmedir; imza değişikliği gerekiyorsa DUR ve kullanıcıya sor.
- Geriye uyumsuz şema değişikliğinde `CONTRACT_VERSION` artırılır, `fixtures/*.json` güncellenir ve fixture'ların
  şemadan geçtiğini doğrulayan test vardır.
- Katalogdaki her sayısal değer bir kaynak URL'si taşır; kaynak yoksa `null`. Ajan katalog değeri uydurmaz,
  yalnız şemayı ve doğrulayıcıyı yazar; değerleri insan girer.
- `docs/plan.md` içindeki T1–T14 testleri bu parçanın kabul ölçütüdür.
- Git: yalnız `p3/<görev>-<kısa-ad>` branch'inde çalış ve yalnız onu pushla. `main`'e commit/push ve merge yasak (kök `AGENTS.md` §8).
