import { Globe2 } from 'lucide-react';

// Bandeiras desenhadas em SVG (emojis de bandeira não aparecem no Windows).
const star = (cx, cy, r, rot = -90) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = ((rot + i * 36) * Math.PI) / 180;
    const rr = i % 2 ? r * 0.4 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
};

const H = (colors) => colors.map((c, i) => <rect key={i} y={(20 / colors.length) * i} width="30" height={20 / colors.length + 0.05} fill={c} />);
const V = (colors) => colors.map((c, i) => <rect key={i} x={(30 / colors.length) * i} width={30 / colors.length + 0.05} height="20" fill={c} />);

const FLAGS = {
  us: (
    <>
      <rect width="30" height="20" fill="#fff" />
      {Array.from({ length: 7 }, (_, i) => <rect key={i} y={i * (20 / 6.5)} width="30" height={20 / 13} fill="#b22234" />)}
      <rect width="13" height="10.8" fill="#3c3b6e" />
      {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={1.8 + (i % 4) * 3.1} cy={1.9 + Math.floor(i / 4) * 3.4} r=".7" fill="#fff" />)}
    </>
  ),
  jp: (<><rect width="30" height="20" fill="#fff" /><circle cx="15" cy="10" r="6" fill="#bc002d" /></>),
  kr: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <g transform="rotate(33.7 15 10)">
        <path d="M10 10a5 5 0 0 1 10 0z" fill="#cd2e3a" />
        <path d="M10 10a5 5 0 0 0 10 0z" fill="#0047a0" />
        <circle cx="12.5" cy="10" r="2.5" fill="#cd2e3a" />
        <circle cx="17.5" cy="10" r="2.5" fill="#0047a0" />
      </g>
      {[[5, 4, 33.7], [25, 16, 33.7], [25, 4, -33.7], [5, 16, -33.7]].map(([x, y, r], i) => (
        <g key={i} transform={`rotate(${r} ${x} ${y})`} fill="#000">
          <rect x={x - 2} y={y - 2.2} width="4" height=".9" />
          <rect x={x - 2} y={y - 0.45} width="4" height=".9" />
          <rect x={x - 2} y={y + 1.3} width="4" height=".9" />
        </g>
      ))}
    </>
  ),
  cn: (
    <>
      <rect width="30" height="20" fill="#de2910" />
      <polygon points={star(5, 5, 3)} fill="#ffde00" />
      {[[10, 2, 0], [12, 4, 20], [12, 7, 0], [10, 9, 20]].map(([x, y, r], i) => <polygon key={i} points={star(x, y, 1, r)} fill="#ffde00" />)}
    </>
  ),
  de: H(['#000', '#dd0000', '#ffce00']),
  gb: (
    <>
      <rect width="30" height="20" fill="#012169" />
      <path d="M0 0L30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
      <path d="M0 0L30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.4" />
      <path d="M15 0V20M0 10H30" stroke="#fff" strokeWidth="6" />
      <path d="M15 0V20M0 10H30" stroke="#c8102e" strokeWidth="3.4" />
    </>
  ),
  es: (<><rect width="30" height="20" fill="#aa151b" /><rect y="5" width="30" height="10" fill="#f1bf00" /></>),
  be: V(['#000', '#fdda24', '#ef3340']),
  fr: V(['#0055a4', '#fff', '#ef4135']),
  at: H(['#ed2939', '#fff', '#ed2939']),
  ie: V(['#169b62', '#fff', '#ff883e']),
  pl: H(['#fff', '#dc143c']),
  za: (
    <>
      <rect width="30" height="10" fill="#e03c31" />
      <rect y="10" width="30" height="10" fill="#001489" />
      <path d="M0 0L13 10L0 20" fill="none" stroke="#fff" strokeWidth="7" />
      <path d="M13 10H30" stroke="#fff" strokeWidth="7" />
      <path d="M0 0L13 10L0 20" fill="none" stroke="#007749" strokeWidth="4.2" />
      <path d="M13 10H30" stroke="#007749" strokeWidth="4.2" />
      <path d="M0 3.5L8.5 10L0 16.5z" fill="#ffb81c" />
      <path d="M0 5L6.6 10L0 15z" fill="#000" />
    </>
  ),
};

export default function Flag({ code, size = 28, className = '' }) {
  const svg = FLAGS[code];
  if (!svg) {
    return (
      <span className={`flag flag-fallback ${className}`} style={{ width: size * 1.5, height: size }}>
        <Globe2 size={size * 0.7} />
      </span>
    );
  }
  return (
    <svg className={`flag ${className}`} viewBox="0 0 30 20" width={size * 1.5} height={size} aria-hidden="true">
      {svg}
    </svg>
  );
}

export const FLAG_CODES = Object.keys(FLAGS);
