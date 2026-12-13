/** Kentİz 2053 opening carousel: slide texts and the small pure helpers behind its controls. */
export const PRODUCT_NAME_TR = 'Kentİz 2053';
export const PRODUCT_SLOGAN_TR = 'Sokaktan kente, sürdürülebilir tasarım.';

/** Which task a slide's button opens on the first screen; null only scrolls down. */
export type HeroTask = 'corridor' | 'polygon' | 'scan' | null;
export type HeroArt = 'street' | 'lot' | 'scan' | 'avenue';

export interface HeroSlide {
  id: string;
  art: HeroArt;
  kicker: string;
  title: string;
  text: string;
  cta: string;
  task: HeroTask;
  /** Short description of the illustration for screen readers. */
  alt: string;
}

/** The first slide is about redesigning streets; every slide after it is about planting trees. */
export const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'sokak', art: 'street', kicker: 'Sürdürülebilir sokak tasarımı', title: PRODUCT_NAME_TR, cta: 'Sokağımı tasarla', task: 'corridor',
    text: 'Kaldırımı ölçün, kısıtları kontrol edin; sokağınızı ağaç, bitki, bisiklet yolu ve oturma yerleriyle yayalar için yeniden düzenleyin.',
    alt: 'Çizim: geniş kaldırımları, ağaçlı orta refüjü, bisiklet yolları ve yeşil şeritleri olan bir caddenin kesiti.',
  },
  {
    id: 'arsa', art: 'lot', kicker: 'Arsa ağaçlandırma', title: 'Boş arsalar küçük ormanlara dönüşsün', cta: 'Arsamı ağaçlandır', task: 'polygon',
    text: 'Arsanızı haritada çizin; alana ve iklime uygun ağaç türleriyle sıra sıra bir dikim planı hazırlayın.',
    alt: 'Çizim: sınırları haritada çizilmiş bir boş arsaya sıralar halinde dikilmiş genç ve olgun ağaçlar.',
  },
  {
    id: 'tarama', art: 'scan', kicker: 'Uygun arazi taraması', title: 'Ağaç dikilecek yeri veriyle bulun', cta: 'Bölge tara', task: 'scan',
    text: 'Haritada bir bölge seçin; su kaynakları, eğim ve iklime göre ağaçlandırmaya uygun alanları renkli haritada görün.',
    alt: 'Çizim: dere kenarındaki bir bölgenin uygun, kısmen uygun ve uygun olmayan karelere ayrıldığı tarama haritası.',
  },
  {
    id: 'orman', art: 'avenue', kicker: 'Kent ormanı', title: 'Her sokak bir gölgelik, her mahalle bir orman', cta: 'Hemen başla', task: null,
    text: 'Sokak ağaçlarından arsa ormanlarına, kentin yeşil dokusunu sokak sokak büyütün.',
    alt: 'Çizim: iki yanı sık ağaçlarla gölgelenmiş, uzaklara uzanan bir cadde.',
  },
];

/** Milliseconds each slide stays on screen while the carousel plays. */
export const HERO_INTERVAL_MS = 7000;

/** Index after moving by `step`, wrapping around both ends. */
export function wrapSlide(index: number, step: number, count: number): number {
  if (count <= 0) return 0;
  return (((index + step) % count) + count) % count;
}
