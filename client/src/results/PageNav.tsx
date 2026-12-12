import { useEffect, useRef, useState } from 'react';

/** "Bu sayfada" jump links, built from the result cards actually on the page, so a long result can be skimmed. */
export function PageNav() {
  const ref = useRef<HTMLElement>(null);
  const [links, setLinks] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    const root = ref.current?.parentElement;
    if (!root) return;
    const read = () => setLinks([...root.querySelectorAll<HTMLHeadingElement>(':scope > section h3[id]')]
      .map((h) => ({ id: h.id, label: h.textContent?.trim() ?? '' })).filter((l) => l.label));
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { childList: true });
    return () => observer.disconnect();
  }, []);
  return <nav ref={ref} className="page-nav" aria-label="Bu sayfada">
    {links.length > 2 && <><span>Bu sayfada:</span><ul>{links.map((l) => <li key={l.id}><a href={`#${l.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(l.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{l.label}</a></li>)}</ul></>}
  </nav>;
}
