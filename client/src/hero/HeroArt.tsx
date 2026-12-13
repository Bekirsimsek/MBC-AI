/**
 * Opening-carousel illustrations, drawn for this project as inline SVG: no image files, no external requests,
 * so they work offline in the saved demo and carry no third-party licence. Ids are prefixed per slide so that
 * several illustrations can sit in one document.
 */
import type { HeroArt as HeroArtKind } from './heroSlides';

const VIEW = '0 0 1600 900';

function Tree({ x, y, s = 1, tone = 'a' }: { x: number; y: number; s?: number; tone?: 'a' | 'b' | 'c' }) {
  const fill = tone === 'a' ? ['#1f6e40', '#2f8a52', '#4fa86c'] : tone === 'b' ? ['#245f3a', '#3a8a55', '#66b47e'] : ['#2b7448', '#4c9d63', '#82c391'];
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-7 0 L-5 -95 Q0 -110 5 -95 L7 0 Z" fill="#6b4f33" />
    <path d="M0 -70 L-26 -108 M0 -82 L24 -116" stroke="#6b4f33" strokeWidth="6" strokeLinecap="round" />
    <circle cx="-42" cy="-128" r="52" fill={fill[0]} />
    <circle cx="40" cy="-132" r="56" fill={fill[0]} />
    <circle cx="0" cy="-170" r="62" fill={fill[1]} />
    <circle cx="-18" cy="-186" r="30" fill={fill[2]} opacity="0.55" />
    <circle cx="28" cy="-150" r="22" fill={fill[2]} opacity="0.4" />
  </g>;
}

function Sapling({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M10 0 V-70" stroke="#a88a5c" strokeWidth="4" />
    <path d="M0 0 V-46" stroke="#6b4f33" strokeWidth="5" />
    <circle cx="0" cy="-56" r="20" fill="#5fae76" />
    <circle cx="-8" cy="-64" r="10" fill="#8ccf9c" opacity="0.7" />
    <ellipse cx="0" cy="2" rx="22" ry="6" fill="#8d7652" opacity="0.5" />
  </g>;
}

function Person({ x, y, color = '#1c2a20', s = 1 }: { x: number; y: number; color?: string; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`} fill={color}>
    <circle cx="0" cy="-62" r="9" />
    <rect x="-9" y="-50" width="18" height="30" rx="8" />
    <rect x="-8" y="-24" width="6" height="24" rx="3" />
    <rect x="2" y="-24" width="6" height="24" rx="3" />
  </g>;
}

function Cyclist({ x, y, color = '#0f3d24' }: { x: number; y: number; color?: string }) {
  return <g transform={`translate(${x} ${y})`} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round">
    <circle cx="-22" cy="-16" r="16" />
    <circle cx="26" cy="-16" r="16" />
    <path d="M-22 -16 L-4 -40 L18 -40 L26 -16 M-4 -40 L2 -16 L18 -40" />
    <path d="M2 -16 L-6 -58 L12 -52" />
    <circle cx="-4" cy="-74" r="8" fill={color} stroke="none" />
  </g>;
}

function Building({ x, w, h, base, fill, windows = true }: { x: number; w: number; h: number; base: number; fill: string; windows?: boolean }) {
  const rows = windows ? Math.floor((h - 30) / 46) : 0;
  const cols = windows ? Math.floor((w - 20) / 38) : 0;
  return <g>
    <rect x={x} y={base - h} width={w} height={h} fill={fill} />
    {Array.from({ length: rows * cols }, (_, i) => {
      const r = Math.floor(i / cols); const c = i % cols;
      return <rect key={i} x={x + 18 + c * 38} y={base - h + 24 + r * 46} width="18" height="24" rx="2" fill="#f7f3ea" opacity={((r + c) % 3 === 0) ? 0.85 : 0.45} />;
    })}
  </g>;
}

/** Slide 1: a street cross-section — wide sidewalks, a planted median, bike lanes and green strips. */
function StreetArt() {
  const ground = 640;
  return <>
    <defs>
      <linearGradient id="st-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#cfe9d9" /><stop offset="1" stopColor="#f7f3ea" /></linearGradient>
      <linearGradient id="st-soil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9c9a5" /><stop offset="1" stopColor="#b9a17a" /></linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#st-sky)" />
    <circle cx="1270" cy="170" r="72" fill="#fff3d1" />
    {([[40, 140, 300], [200, 120, 360], [330, 160, 260], [500, 110, 330], [640, 150, 280], [800, 120, 380], [930, 150, 300], [1090, 120, 340], [1220, 160, 260], [1390, 140, 330]] as [number, number, number][]).map(([x, w, h]) => <rect key={x} x={x} y={ground - h} width={w} height={h} fill="#bcd7c6" opacity="0.6" />)}
    <Building x={0} w={250} h={420} base={ground} fill="#8fb59d" />
    <Building x={1350} w={250} h={460} base={ground} fill="#8fb59d" />
    <g fill="#284f3a" opacity="0.9"><rect x="20" y="206" width="90" height="12" transform="skewX(-20)" /><rect x="130" y="206" width="90" height="12" transform="skewX(-20)" /><rect x="1400" y="166" width="80" height="12" transform="skewX(-20)" /><rect x="1500" y="166" width="80" height="12" transform="skewX(-20)" /></g>
    <rect x="0" y={ground} width="1600" height={900 - ground} fill="url(#st-soil)" />
    {/* surface bands */}
    <rect x="250" y={ground - 8} width="170" height="20" fill="#e9dfc8" />
    <rect x="420" y={ground - 4} width="80" height="16" fill="#5d9f5c" />
    <rect x="500" y={ground} width="100" height="12" fill="#3f9a5f" />
    <rect x="600" y={ground} width="160" height="12" fill="#4a5550" />
    <rect x="760" y={ground - 8} width="80" height="20" fill="#5d9f5c" />
    <rect x="840" y={ground} width="160" height="12" fill="#4a5550" />
    <rect x="1000" y={ground} width="100" height="12" fill="#3f9a5f" />
    <rect x="1100" y={ground - 4} width="80" height="16" fill="#5d9f5c" />
    <rect x="1180" y={ground - 8} width="170" height="20" fill="#e9dfc8" />
    <rect x="0" y={ground - 8} width="250" height="20" fill="#d8ccb1" />
    <rect x="1350" y={ground - 8} width="250" height="20" fill="#d8ccb1" />
    {/* rain falling into green strips, then into the soil */}
    <g fill="#5aa1c6" opacity="0.8">{[440, 470, 1120, 1150, 785, 815].map((x, i) => <path key={x} d={`M${x} ${ground + 40 + (i % 2) * 30} q6 10 0 16 q-6 -6 0 -16Z`} />)}</g>
    <g stroke="#5aa1c6" strokeWidth="3" strokeDasharray="6 8" opacity="0.6" fill="none"><path d={`M460 ${ground + 20} v120`} /><path d={`M1140 ${ground + 20} v120`} /><path d={`M800 ${ground + 20} v120`} /></g>
    {/* roots */}
    <g stroke="#8a6b45" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.7">
      {[460, 800, 1140].map((x) => <path key={x} d={`M${x} ${ground + 10} q-30 40 -80 60 M${x} ${ground + 10} q30 50 70 70 M${x} ${ground + 10} v90`} />)}
    </g>
    {/* bus on the road, a cyclist on each bike lane */}
    <g transform={`translate(612 ${ground})`}><rect x="0" y="-96" width="136" height="88" rx="14" fill="#f2b84b" /><rect x="12" y="-82" width="112" height="30" rx="6" fill="#fdf6e3" opacity="0.9" /><rect x="0" y="-40" width="136" height="8" fill="#d9952a" /><circle cx="30" cy="-6" r="12" fill="#1c2a20" /><circle cx="106" cy="-6" r="12" fill="#1c2a20" /></g>
    <g transform={`translate(852 ${ground})`}><rect x="0" y="-60" width="110" height="52" rx="14" fill="#7cc39a" /><rect x="14" y="-80" width="70" height="28" rx="10" fill="#7cc39a" /><rect x="22" y="-74" width="54" height="18" rx="5" fill="#e3f2e8" /><circle cx="24" cy="-6" r="11" fill="#1c2a20" /><circle cx="88" cy="-6" r="11" fill="#1c2a20" /></g>
    <Cyclist x={550} y={ground} />
    <Cyclist x={1050} y={ground} color="#176b3a" />
    {/* trees on the strips and the median */}
    <Tree x={460} y={ground - 4} s={1.05} />
    <Tree x={800} y={ground - 8} s={1.25} tone="b" />
    <Tree x={1140} y={ground - 4} s={1.05} tone="c" />
    {/* shrubs */}
    <g fill="#3f8a55">{[430, 490, 770, 830, 1110, 1170].map((x) => <circle key={x} cx={x} cy={ground - 10} r="14" />)}</g>
    {/* people, bench, lamp */}
    <Person x={300} y={ground - 8} color="#0f3d24" />
    <Person x={1240} y={ground - 8} color="#6b4b00" />
    <Person x={1290} y={ground - 8} color="#176b3a" s={0.8} />
    <g transform={`translate(340 ${ground - 8})`} fill="#6b4f33"><rect x="0" y="-26" width="60" height="7" rx="3" /><rect x="0" y="-40" width="60" height="6" rx="3" /><rect x="4" y="-20" width="5" height="20" /><rect x="51" y="-20" width="5" height="20" /></g>
    <g transform={`translate(1210 ${ground - 8})`}><rect x="-3" y="-170" width="6" height="170" fill="#284f3a" /><path d="M0 -170 q30 -10 40 6" stroke="#284f3a" strokeWidth="6" fill="none" /><rect x="28" y="-166" width="24" height="10" rx="4" fill="#fff3d1" /></g>
    {/* measured sidewalk width: a dimension line without a number */}
    <g stroke="#0f3d24" strokeWidth="3" opacity="0.8"><path d={`M254 ${ground + 46} H416`} strokeDasharray="8 6" /><path d={`M254 ${ground + 34} v24 M416 ${ground + 34} v24`} /></g>
    <g stroke="#0f3d24" strokeWidth="3" opacity="0.8"><path d={`M1184 ${ground + 46} H1346`} strokeDasharray="8 6" /><path d={`M1184 ${ground + 34} v24 M1346 ${ground + 34} v24`} /></g>
  </>;
}

/** Slide 2: an empty lot drawn on the map and planted in rows. */
function LotArt() {
  const rows: { y: number; s: number; xs: number[] }[] = [];
  const top = 560; const bottom = 860;
  [0, 1, 2, 3].forEach((r) => {
    const t = r / 3; const y = top + 30 + t * (bottom - top - 80);
    const half = 300 + t * 520; const s = 0.3 + t * 0.4; const n = 5 + r;
    rows.push({ y, s, xs: Array.from({ length: n }, (_, i) => 800 - half + 60 * s + (i * (2 * half - 120 * s)) / (n - 1)) });
  });
  return <>
    <defs>
      <linearGradient id="lt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d6ecdf" /><stop offset="1" stopColor="#f7f3ea" /></linearGradient>
      <linearGradient id="lt-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d4e3c3" /><stop offset="1" stopColor="#bcd3a3" /></linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#lt-sky)" />
    <circle cx="1180" cy="190" r="64" fill="#fff3d1" />
    {([[60, 120, 260], [190, 100, 340], [300, 140, 220], [450, 90, 300], [1060, 110, 280], [1180, 150, 360], [1340, 100, 250], [1450, 140, 310]] as [number, number, number][]).map(([x, w, h]) => <Building key={x} x={x} w={w} h={h} base={540} fill="#a9c8b4" windows={false} />)}
    <rect x="0" y="520" width="1600" height="380" fill="#cfd8d1" />
    <path d="M0 540 H1600 V580 H0 Z" fill="#b9c4bc" />
    <path d={`M500 560 L1100 560 L1520 880 L80 880 Z`} fill="url(#lt-ground)" />
    <path d={`M500 560 L1100 560 L1520 880 L80 880 Z`} fill="none" stroke="#176b3a" strokeWidth="5" strokeDasharray="18 12" />
    {[[500, 560], [1100, 560], [1520, 880], [80, 880]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="11" fill="#fff" stroke="#176b3a" strokeWidth="5" />)}
    {/* planting rows: mostly mature trees with young saplings in between */}
    {rows.map((row, r) => row.xs.map((x, i) => (r + i) % 3 === 1
      ? <Sapling key={`${r}-${i}`} x={x} y={row.y} s={row.s * 1.6} />
      : <Tree key={`${r}-${i}`} x={x} y={row.y} s={row.s} tone={(['a', 'b', 'c'] as const)[(r + i) % 3]} />))}
  </>;
}

/** Slide 3: a top-down scan of a region, split into suitable, partly suitable and unsuitable cells. */
function ScanArt() {
  const x0 = 540; const y0 = 130; const size = 74; const cols = 12; const rows = 9;
  const river = (y: number) => 560 + Math.sin(y / 120) * 120 + (y - 130) * 0.55;
  const fill = { good: '#3f9a5f', mid: '#e8c25a', bad: '#c7cfc9', water: 'transparent' } as const;
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols; const r = Math.floor(i / cols);
    const cx = x0 + c * size + size / 2; const cy = y0 + r * size + size / 2;
    const d = Math.abs(cx - river(cy));
    const slope = (c * 7 + r * 13) % 11;
    const kind: keyof typeof fill = d < 40 ? 'water' : d < 260 && slope > 2 ? 'good' : slope > 6 || d > 420 ? 'bad' : 'mid';
    return { c, r, kind };
  });
  return <>
    <rect width="1600" height="900" fill="#eef3ea" />
    <g fill="none" stroke="#d3dccd" strokeWidth="3">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <path key={k} d={`M-20 ${120 + k * 100} C 300 ${60 + k * 100}, 600 ${200 + k * 90}, 900 ${110 + k * 100} S 1400 ${180 + k * 100}, 1640 ${100 + k * 100}`} />)}
    </g>
    <path d={Array.from({ length: 50 }, (_, k) => { const y = -20 + k * 20; return `${k === 0 ? 'M' : 'L'}${river(y).toFixed(1)} ${y}`; }).join(' ')} fill="none" stroke="#7fb6d6" strokeWidth="26" strokeLinecap="round" />
    <g>{cells.map(({ c, r, kind }) => <rect key={`${c}-${r}`} x={x0 + c * size + 3} y={y0 + r * size + 3} width={size - 6} height={size - 6} rx="8" fill={fill[kind]} opacity={kind === 'bad' ? 0.55 : 0.78} />)}</g>
    <g>{cells.filter((cell) => cell.kind === 'good' && (cell.c + cell.r) % 2 === 0).map(({ c, r }) => <g key={`t${c}-${r}`} transform={`translate(${x0 + c * size + size / 2} ${y0 + r * size + size / 2})`}><circle r="20" fill="#1f6e40" /><circle r="11" cx="-5" cy="-5" fill="#66b47e" /></g>)}</g>
    <rect x={x0 - 10} y={y0 - 10} width={cols * size + 20} height={rows * size + 20} rx="14" fill="none" stroke="#0f3d24" strokeWidth="5" strokeDasharray="20 12" />
    {[[x0 - 10, y0 - 10], [x0 + cols * size + 10, y0 - 10], [x0 - 10, y0 + rows * size + 10], [x0 + cols * size + 10, y0 + rows * size + 10]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="12" fill="#fff" stroke="#0f3d24" strokeWidth="5" />)}
    <g transform="translate(1250 200)"><circle r="70" fill="rgb(255 255 255 / 35%)" stroke="#0f3d24" strokeWidth="10" /><path d="M50 50 L110 110" stroke="#0f3d24" strokeWidth="18" strokeLinecap="round" /></g>
  </>;
}

/** Slide 4: an avenue shaded by two dense rows of trees, receding to the horizon. */
function AvenueArt() {
  const vp = { x: 800, y: 470 };
  const steps = [0, 1, 2, 3, 4, 5, 6];
  const at = (t: number) => ({ y: vp.y + (900 - vp.y) * t, s: t });
  return <>
    <defs>
      <linearGradient id="av-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#cfe9d9" /><stop offset="1" stopColor="#fbf1d6" /></linearGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#av-sky)" />
    <circle cx="800" cy="380" r="90" fill="#fff3d1" />
    <rect x="0" y={vp.y} width="1600" height={900 - vp.y} fill="#bcd3a3" />
    <path d={`M${vp.x - 6} ${vp.y} L${vp.x + 6} ${vp.y} L1300 900 L300 900 Z`} fill="#e9dfc8" />
    <path d={`M${vp.x - 3} ${vp.y} L${vp.x + 3} ${vp.y} L1080 900 L520 900 Z`} fill="#5a6560" />
    <path d={`M${vp.x} ${vp.y} L800 900`} stroke="#f7f3ea" strokeWidth="6" strokeDasharray="30 30" />
    {/* dappled shade */}
    <g fill="#0f3d24" opacity="0.18">{[0.35, 0.55, 0.78].map((t) => { const p = at(t); return <g key={t}><ellipse cx={800 - 260 * t} cy={p.y} rx={160 * t} ry={22 * t} /><ellipse cx={800 + 260 * t} cy={p.y} rx={160 * t} ry={22 * t} /></g>; })}</g>
    {steps.slice().reverse().map((k) => {
      const t = 0.12 + (k / 6) * 0.95; const p = at(Math.min(t, 1));
      const spread = 40 + 760 * t;
      return <g key={k}><Tree x={800 - spread} y={p.y} s={0.2 + t * 1.3} tone={k % 2 ? 'a' : 'b'} /><Tree x={800 + spread} y={p.y} s={0.2 + t * 1.3} tone={k % 2 ? 'c' : 'a'} /></g>;
    })}
    <Person x={560} y={820} color="#0f3d24" s={1.2} />
    <Person x={600} y={826} color="#6b4b00" s={1} />
    <Person x={1050} y={760} color="#176b3a" s={0.9} />
    <Cyclist x={900} y={720} />
  </>;
}

export function HeroArt({ art }: { art: HeroArtKind }) {
  return <svg className="hero-art" viewBox={VIEW} preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    {art === 'street' ? <StreetArt /> : art === 'lot' ? <LotArt /> : art === 'scan' ? <ScanArt /> : <AvenueArt />}
  </svg>;
}
