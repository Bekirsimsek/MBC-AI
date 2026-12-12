# URBAN2053

**GENÇLİK 2053 Yapay Zekâ ve İnovasyon Hackathonu** projesi.

URBAN2053, mevcut şehir dokusunu yapay zekâ ile analiz eden; iklim, erişilebilirlik ve fiziksel kısıtları birlikte değerlendirerek sürdürülebilir sokak tasarımları üreten, alternatifleri karşılaştıran ve geleceğin şehirlerini görselleştiren bir karar destek sistemidir.

Saha fotoğrafı (Gemini), harita (OpenStreetMap), iklim verisi (Open-Meteo / ERA5), kaldırım yönetmeliği ve kaynaklı bitki kataloğu
birlikte değerlendirilir. Sonuç ekranında sokağa özel tasarım tablosu (Mevcut durum → Önerilen dönüşüm → Amaç), altı
ölçütlü alternatif karşılaştırması ve hesaplanan tasarımdan çizilen kuş bakışı şematik plan bulunur. Sayılar yalnız
deterministik hesap motorundan gelir; yapay zekâ gözlem yapar, ölçü uydurmaz.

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

## Kurulum ve komutlar

Gereksinim: Node.js 20.19 veya üstü (npm ile gelir).

```bash
npm install          # tüm workspace'lerin (client, server, shared) bağımlılıklarını kurar
npm run dev          # sunucu (http://localhost:3001) ve arayüz (http://localhost:5173) birlikte açılır
npm test             # tüm workspace'lerde Vitest testleri
npm run build        # tip denetimi + arayüz üretim derlemesi (client/dist)
npm run typecheck    # yalnız tip denetimi
```

Sunucu ayarları için `.env.example` dosyasını `server/.env` olarak kopyalayın; `server/.env` asla commit edilmez.
Arayüz geliştirme sunucusu `/api` isteklerini 3001 portundaki sunucuya yönlendirir.

## Ekip için hızlı başlangıç

1. [`AGENTS.md`](AGENTS.md) ve [`docs/workflow.md`](docs/workflow.md) dosyalarını oku.
2. Kendi parçanın klasörüne geç (`client/`, `server/` veya `shared/`) ve oradaki `README.md` ile `TASKS.md`'yi oku.
3. AI ajanını kendi klasöründe başlat; [`docs/agent-prompting.md`](docs/agent-prompting.md) başlangıç promptunu ve
   `PROMPTS.md` içindeki görev metnini ver.
4. Her görev sonunda parçanın `REPORT.md` dosyasına kayıt ekle.

## Atıflar

Harita verisi © OpenStreetMap contributors · İklim verisi Open-Meteo (CC BY 4.0, ERA5).
