/** Reusable linework in SVG user units. No raster images or filters in the print output. */
export function StreetPlanSymbols({ id }: { id: string }) {
  return <defs>
    <pattern id={id + 'property'} width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" fill="#eee7d8" />
      <path d="M0 8 8 0" stroke="#c7bda7" strokeWidth="1" />
    </pattern>
    <pattern id={id + 'walk'} width="96" height="48" patternUnits="userSpaceOnUse">
      <rect width="96" height="48" fill="#e8e6df" />
      <path d="M0 0h32v16H0zM48 16h32v16H48zM32 32h32v16H32z" fill="#dfded7" />
      <path d="M0 0H96M0 16H96M0 32H96M0 0V16M32 0V16M64 0V16M16 16V32M48 16V32M80 16V32M0 32V48M32 32V48M64 32V48" stroke="#b6b8af" strokeWidth=".9" />
      <path d="M0 1H96M0 17H96M0 33H96" stroke="#fff" opacity=".72" />
    </pattern>
    <pattern id={id + 'paving'} width="14" height="14" patternUnits="userSpaceOnUse">
      <rect width="14" height="14" fill="#8da88d" />
      <rect x="1" y="1" width="12" height="12" rx="2" fill="#d9e2d3" />
      <path d="M5 7h4M7 5v4" stroke="#769471" strokeWidth="1.7" />
    </pattern>
    <pattern id={id + 'garden'} width="68" height="44" patternUnits="userSpaceOnUse">
      <rect width="68" height="44" fill="#c8daa5" />
      <path d="M0 11Q17 2 34 11T68 11V32Q52 43 34 32T0 32Z" fill="#bbd197" />
      <path d="M6 16l4 4 3-7m-3 7-1-9m27 22 4 4 4-7m-4 7-1-10m13-14 4 3 4-6m-4 6V8M20 36l2 3 3-5" fill="none" stroke="#75955b" strokeWidth="1.1" />
      <path d="M21 17q4-6 8-3-3 5-8 3M51 27q4-6 8-3-3 5-8 3M34 7q-6-1-6-5 5 0 6 5M6 36q-4-5-1-7 4 3 1 7" fill="#94b871" />
      <path d="M15 6h1m12 22h1m21-25h1m10 31h1M4 25h1" stroke="#f4f6ca" strokeWidth="3" strokeLinecap="round" />
    </pattern>
    <pattern id={id + 'road'} width="39" height="29" patternUnits="userSpaceOnUse">
      <rect width="39" height="29" fill="#646c70" />
      <path d="M3 3h2m12 5h1m8 10h2m-18 6h1m22-20h2M3 16h1m14 1h1m17 6h1" stroke="#899194" strokeWidth="1.1" />
      <path d="M7 9h1m17-5h1m-14 10h2m14 10h2m4-12h1M3 27h2m12-3h2" stroke="#4e575c" />
    </pattern>
    <pattern id={id + 'bike'} width="40" height="40" patternUnits="userSpaceOnUse">
      <rect width="40" height="40" fill="#7d9fc0" />
      <path d="M6 9h1m19 14h1M14 31h1" stroke="#9db8d2" strokeWidth="1.2" />
    </pattern>
    <pattern id={id + 'bike_buffer'} width="12" height="12" patternUnits="userSpaceOnUse">
      <rect width="12" height="12" fill="#d8dad3" />
      <path d="M-1 13 13-1" stroke="#f7f7f2" strokeWidth="3" />
    </pattern>
    <g id={id + 'bicycle'} fill="none" stroke="#f7f7f2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="-9" cy="3" r="6" /><circle cx="9" cy="3" r="6" />
      <path d="M-9 3-3-7h10L9 3M-3-7 0 3h-9M0 3 7-7M-5-10h4M5-10h4" />
    </g>
    <pattern id={id + 'curb'} width="34" height="9" patternUnits="userSpaceOnUse">
      <rect width="34" height="9" fill="#d3d1c9" />
      <path d="M1 0V9" stroke="#858c84" />
    </pattern>
    <pattern id={id + 'obstacle'} width="9" height="9" patternUnits="userSpaceOnUse">
      <rect width="9" height="9" fill="#ffebd7" />
      <path d="M-1 1 1-1M0 9 9 0M8 10 10 8" stroke="#b64c25" strokeWidth="2.6" />
    </pattern>
    <radialGradient id={id + 'leaves'} cx=".33" cy=".26" r=".75">
      <stop stopColor="#c6df79" /><stop offset=".57" stopColor="#85b453" /><stop offset="1" stopColor="#438052" />
    </radialGradient>
    <g id={id + 'tree'}>
      <path d="M-4-28Q2-34 8-28Q16-29 18-22Q27-22 26-12Q33-7 28 0Q33 8 25 13Q26 21 17 22Q14 30 6 27Q0 33-7 28Q-16 31-19 22Q-28 21-26 12Q-33 6-28 0Q-33-8-25-13Q-26-22-17-22Q-12-31-4-28Z"
        fill={`url(#${id}leaves)`} stroke="#295c3b" strokeWidth="1.5" />
      {Array.from({ length: 8 }, (_, i) => <g key={i} transform={`rotate(${45 * i})`}>
        <path d="M-10-21Q-5-28 0-23Q8-26 9-18Q4-20 1-15Q-6-13-10-21" fill={i % 2 ? '#f5f8ad' : '#356e35'} opacity=".32" />
        <path d="M0 0-2-12 2-21M-2-12-7-16M0-16 5-17" stroke="#295d39" strokeWidth=".95" fill="none" opacity=".8" />
        <path d="M-8-23Q-6-27-2-25M4-13Q9-13 9-9" stroke="#f6fac7" strokeLinecap="round" strokeWidth="1.6" fill="none" opacity=".8" />
      </g>)}
      <circle r="3.5" fill="#284c33" stroke="#eff3c9" strokeWidth="1.2" />
    </g>
  </defs>;
}
