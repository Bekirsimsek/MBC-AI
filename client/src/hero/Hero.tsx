import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { HeroArt } from './HeroArt';
import { HERO_INTERVAL_MS, HERO_SLIDES, PRODUCT_NAME_TR, PRODUCT_SLOGAN_TR, wrapSlide, type HeroTask } from './heroSlides';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Full-screen opening carousel above the task picker. It plays on its own, stops on hover or focus, can be paused,
 * and never plays on its own when the visitor asked the system for reduced motion.
 */
export function Hero({ onStart }: { onStart: (task: HeroTask) => void }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);
  const count = HERO_SLIDES.length;
  const touchStart = useRef<number | null>(null);

  useEffect(() => { if (prefersReducedMotion()) setPlaying(false); }, []);
  useEffect(() => {
    if (!playing || held) return;
    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') setIndex((i) => wrapSlide(i, 1, count));
    }, HERO_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [playing, held, count, index]);

  function go(step: number) { setIndex((i) => wrapSlide(i, step, count)); }
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowRight') { event.preventDefault(); go(1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); go(-1); }
  }

  const live = playing && !held ? 'off' : 'polite';
  return <section className="hero" aria-roledescription="carousel" aria-label={`${PRODUCT_NAME_TR} tanıtım`} onKeyDown={onKeyDown}
    onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
    onFocus={() => setHeld(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false); }}
    onTouchStart={(event) => { touchStart.current = event.touches[0]?.clientX ?? null; }}
    onTouchEnd={(event) => { const start = touchStart.current; const end = event.changedTouches[0]?.clientX; touchStart.current = null; if (start !== null && end !== undefined && Math.abs(end - start) > 50) go(end < start ? 1 : -1); }}>
    <div className="hero-topbar">
      <span className="hero-brand"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 14-14 14Z" /><path d="M5 19 13 11" /></svg></span>{PRODUCT_NAME_TR}</span>
      <button type="button" className="hero-skip" onClick={() => onStart(null)}>Uygulamaya geç</button>
    </div>
    <div className="hero-slides" aria-live={live}>
      {HERO_SLIDES.map((slide, i) => {
        const active = i === index;
        return <div key={slide.id} id={`hero-slide-${slide.id}`} className={`hero-slide${active ? ' active' : ''}`} role="group" aria-roledescription="slide" aria-label={`${i + 1} / ${count}: ${slide.kicker}`} aria-hidden={!active} inert={!active}>
          <HeroArt art={slide.art} />
          <span className="sr-only">{slide.alt}</span>
          <div className="hero-copy">
            <p className="hero-kicker">{slide.kicker}</p>
            {i === 0 ? <h1 className="hero-title hero-name">{slide.title}</h1> : <h2 className="hero-title">{slide.title}</h2>}
            {i === 0 && <p className="hero-slogan">{PRODUCT_SLOGAN_TR}</p>}
            <p className="hero-text">{slide.text}</p>
            <button type="button" className="btn btn-primary hero-cta" onClick={() => onStart(slide.task)}>{slide.cta}</button>
          </div>
        </div>;
      })}
    </div>
    <div className="hero-controls">
      <button type="button" className="hero-arrow" aria-label="Önceki görsel" onClick={() => go(-1)}><span aria-hidden="true">‹</span></button>
      <div className="hero-dots" role="group" aria-label="Görsel seç">
        {HERO_SLIDES.map((slide, i) => <button key={slide.id} type="button" className={`hero-dot${i === index ? ' active' : ''}`} aria-label={`${i + 1}. görsel: ${slide.kicker}`} aria-current={i === index ? 'true' : undefined} aria-controls={`hero-slide-${slide.id}`} onClick={() => setIndex(i)} />)}
      </div>
      <button type="button" className="hero-arrow" aria-label="Sonraki görsel" onClick={() => go(1)}><span aria-hidden="true">›</span></button>
      <button type="button" className="hero-pause" aria-pressed={!playing} onClick={() => setPlaying((p) => !p)}>{playing ? 'Durdur' : 'Oynat'}</button>
    </div>
    <button type="button" className="hero-scroll" aria-label="Aşağı kaydırın: uygulamaya geç" onClick={() => onStart(null)}><span>Aşağı kaydırın</span><span className="hero-chevron" aria-hidden="true" /></button>
  </section>;
}
