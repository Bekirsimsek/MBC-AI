# URBAN2053

**GENÇLİK 2053 Yapay Zekâ ve İnovasyon Hackathonu** projesi. URBAN2053; sokak, cadde ve boş kentsel arazileri saha
fotoğrafı, harita çizimi ve konuma bağlı iklim verisiyle analiz eden, fiziksel kısıtları kontrol edilmiş sürdürülebilir
kentsel dönüşüm senaryoları üreten bir karar destek prototipidir.

> Önce alanı anla, sonra ölç, kısıtları kontrol et, en son tasarla.

Son teslim: 13 Aralık 2026, 13:00 (İstanbul) · Jüri sunumu: 5 dakika

## Durum

Repo şu an yalnız **kural, görev ve planlama yapısını** içerir. Uygulama kodu, ilk görev olan C1 (monorepo iskeleti)
ile eklenecektir. Planlanan yığın: TypeScript, React + Vite + Leaflet (`client/`), Express (`server/`), saf hesap paketi
(`shared/`), Turf.js, Open-Meteo, Gemini API ücretsiz katmanı (yedek Groq).

## Yapı

```
.
├─ AGENTS.md                  # Tüm AI ajanları ve insanlar için bağlayıcı kurallar (önce bunu oku)
├─ CLAUDE.md, GEMINI.md       # Araçlara özel yönlendirme → AGENTS.md
├─ .github/copilot-instructions.md
├─ .env.example               # server/.env şablonu (gerçek .env asla commit edilmez)
├─ docs/
│  ├─ URBAN2053_Urun_Gereksinimleri.md   # Ürün gereksinimleri
│  ├─ plan.md                 # Mimari ve MVP planı, C1–C10 görevleri
│  ├─ contracts.md            # 3 parça, sınırlar, S1–S4 sözleşmeleri, AI sağlayıcı kararı
│  ├─ workflow.md             # Pano, raporlama, branch/PR kuralları, kapı kontrolleri
│  ├─ api.md                  # HTTP API sözleşmesi
│  ├─ agent-prompting.md      # Herhangi bir AI aracına görev verme rehberi
│  └─ reports/GATES.md        # Kapı toplantısı kayıtları
├─ client/   # P1 · Arayüz            → AGENTS.md, README.md, TASKS.md, PROMPTS.md, REPORT.md
├─ server/   # P2 · Sunucu ve servisler → AGENTS.md, README.md, TASKS.md, PROMPTS.md, REPORT.md
└─ shared/   # P3 · Hesap çekirdeği    → AGENTS.md, README.md, TASKS.md, PROMPTS.md, REPORT.md
```

## Ekip için hızlı başlangıç

1. [`AGENTS.md`](AGENTS.md) ve [`docs/workflow.md`](docs/workflow.md) dosyalarını oku.
2. Kendi parçanın klasörüne geç (`client/`, `server/` veya `shared/`) ve oradaki `README.md` ile `TASKS.md`'yi oku.
3. AI ajanını kendi klasöründe başlat; [`docs/agent-prompting.md`](docs/agent-prompting.md) başlangıç promptunu ve
   `PROMPTS.md` içindeki görev metnini ver.
4. Her görev sonunda parçanın `REPORT.md` dosyasına kayıt ekle.

## Atıflar

Harita verisi © OpenStreetMap contributors · İklim verisi Open-Meteo (CC BY 4.0, ERA5).
