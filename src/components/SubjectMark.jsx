/*
 * The flat mark drawn on each subject cover: one white vector per subject, in the same style as the cross on
 * Christian Religious Studies. Drawn as SVG (never a text symbol), so no phone or computer swaps it for a coloured
 * emoji. Letter marks (Aa, Fr, 中, ...) are drawn as text in the app's own font, which is just as consistent.
 */

const T = ({ children, size = 62, y = 72 }) => (
  <text x="50" y={y} textAnchor="middle" fontSize={size} fontWeight="900" fill="currentColor"
    fontFamily="'Plus Jakarta Sans', system-ui, sans-serif" letterSpacing="-2">{children}</text>
);
const stroke = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' };

function gear(cx, cy, r, teeth, depth) {
  const pts = [];
  const step = (Math.PI * 2) / (teeth * 4);
  for (let i = 0; i < teeth * 4; i += 1) {
    const rr = i % 4 < 2 ? r + depth : r;
    pts.push(`${(cx + rr * Math.cos(i * step)).toFixed(1)},${(cy + rr * Math.sin(i * step)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

const MARKS = {
  math: <T size={74} y={76}>Σ</T>,
  fmath: <T size={80} y={78}>∫</T>,
  eng: <T size={56}>Aa</T>,
  fre: <T size={56}>Fr</T>,
  spa: <T size={56}>Es</T>,
  ger: <T size={56}>De</T>,
  arab: <T size={70} y={70}>ع</T>,
  chi: <T size={62}>中</T>,
  phy: <T size={74} y={76}>λ</T>,
  psy: <T size={70} y={76}>Ψ</T>,
  acct: <T size={72} y={76}>±</T>,
  bus: <T size={70} y={75}>₦</T>,
  econ: <T size={66} y={74}>%</T>,
  comp: <T size={44} y={64}>{'</>'}</T>,
  hist: (
    <g>
      <rect x="24" y="12" width="52" height="9" rx="4.5" fill="currentColor" />
      <rect x="24" y="79" width="52" height="9" rx="4.5" fill="currentColor" />
      <path d="M30 21 H70 C70 40 56 45 53 50 C56 55 70 60 70 79 H30 C30 60 44 55 47 50 C44 45 30 40 30 21 Z" {...stroke} strokeWidth="6" />
      <path d="M38 30 H62 C60 38 54 42 50 46 C46 42 40 38 38 30 Z M50 56 C56 62 64 66 66 74 H34 C36 66 44 62 50 56 Z" fill="currentColor" />
    </g>
  ),
  bsc: (
    <g {...stroke} strokeWidth="5">
      {[0, 60, 120].map((a) => <ellipse key={a} cx="50" cy="50" rx="38" ry="14" transform={`rotate(${a} 50 50)`} />)}
      <circle cx="50" cy="50" r="7" fill="currentColor" stroke="none" />
    </g>
  ),
  btech: (
    <g fill="currentColor" fillRule="evenodd">
      <path d={`${gear(40, 58, 22, 9, 7)} M40 50 a8 8 0 1 0 0.01 0z`} />
      <path d={`${gear(72, 28, 12, 7, 5)} M72 24 a4 4 0 1 0 0.01 0z`} />
    </g>
  ),
  sst: (
    <g fill="currentColor">
      <circle cx="26" cy="40" r="9" /><path d="M12 80 C12 60 40 60 40 80 Z" />
      <circle cx="74" cy="40" r="9" /><path d="M60 80 C60 60 88 60 88 80 Z" />
      <circle cx="50" cy="32" r="11" /><path d="M32 82 C32 56 68 56 68 82 Z" />
    </g>
  ),
  civ: (
    <g>
      <rect x="47" y="18" width="6" height="64" rx="3" fill="currentColor" />
      <rect x="30" y="80" width="40" height="7" rx="3.5" fill="currentColor" />
      <rect x="14" y="20" width="72" height="6" rx="3" fill="currentColor" />
      <path d="M20 26 L10 52 M20 26 L30 52 M80 26 L70 52 M80 26 L90 52" {...stroke} strokeWidth="3" />
      <path d="M6 52 H34 Q20 66 6 52 Z M66 52 H94 Q80 66 66 52 Z" fill="currentColor" />
    </g>
  ),
  agric: (
    <g>
      <path d="M50 88 C50 66 50 52 50 40" {...stroke} strokeWidth="6" />
      <path d="M50 62 C30 62 18 48 18 30 C36 30 50 42 50 62 Z M50 50 C66 50 80 38 82 20 C64 20 50 32 50 50 Z" fill="currentColor" />
    </g>
  ),
  cca: (
    <g fill="currentColor">
      <ellipse cx="30" cy="74" rx="12" ry="9" transform="rotate(-20 30 74)" />
      <ellipse cx="72" cy="66" rx="12" ry="9" transform="rotate(-20 72 66)" />
      <path d="M38 72 V22 L82 12 V64 H76 V24 L44 31 V72 Z" />
    </g>
  ),
  mus: (
    <g fill="currentColor">
      <ellipse cx="40" cy="74" rx="14" ry="10" transform="rotate(-20 40 74)" />
      <path d="M50 72 V14 H57 C60 26 76 28 76 44 C70 36 62 34 57 34 V72 Z" />
    </g>
  ),
  phe: <path d="M50 86 C18 64 10 44 20 30 C30 16 46 20 50 32 C54 20 70 16 80 30 C90 44 82 64 50 86 Z" fill="currentColor" />,
  home: (
    <g fill="currentColor">
      <path d="M38 16 c-5 -6 5 -9 0 -15 M50 16 c-5 -6 5 -9 0 -15 M62 16 c-5 -6 5 -9 0 -15" {...stroke} strokeWidth="4" transform="translate(0 10)" />
      <rect x="22" y="36" width="56" height="8" rx="4" />
      <rect x="45" y="29" width="10" height="9" rx="3" />
      <path d="M20 48 H80 V70 C80 80 74 86 64 86 H36 C26 86 20 80 20 70 Z" />
      <rect x="8" y="52" width="14" height="7" rx="3.5" /><rect x="78" y="52" width="14" height="7" rx="3.5" />
    </g>
  ),
  crs: (
    <g fill="currentColor">
      <rect x="43" y="8" width="14" height="84" rx="2" />
      <rect x="22" y="28" width="56" height="14" rx="2" />
    </g>
  ),
  irs: (
    <g fill="currentColor">
      <path d="M58 14 A36 36 0 1 0 58 86 A40 40 0 0 1 58 14 Z" />
      <path d="M72 36 l4 9 10 1 -8 7 3 10 -9 -5 -9 5 3 -10 -8 -7 10 -1z" />
    </g>
  ),
  chem: (
    <g>
      <path d="M40 12 V38 L18 78 Q14 88 24 88 H76 Q86 88 82 78 L60 38 V12" {...stroke} strokeWidth="6" />
      <path d="M28 66 H72 L80 80 Q82 84 76 84 H24 Q18 84 20 80 Z" fill="currentColor" />
      <rect x="34" y="8" width="32" height="7" rx="3.5" fill="currentColor" />
    </g>
  ),
  bio: (
    <g {...stroke} strokeWidth="5">
      <path d="M32 8 C32 30 68 38 68 50 C68 62 32 70 32 92" />
      <path d="M68 8 C68 30 32 38 32 50 C32 62 68 70 68 92" />
      <path d="M38 20 H62 M42 32 H58 M42 68 H58 M38 80 H62" strokeWidth="4" />
    </g>
  ),
  gov: (
    <g fill="currentColor">
      <rect x="18" y="10" width="7" height="82" rx="3.5" />
      <path d="M25 14 C42 8 56 22 82 14 V52 C56 60 42 46 25 52 Z" />
    </g>
  ),
  geo: (
    <g {...stroke} strokeWidth="5">
      <circle cx="50" cy="50" r="38" />
      <ellipse cx="50" cy="50" rx="16" ry="38" />
      <path d="M12 50 H88 M18 30 H82 M18 70 H82" strokeWidth="4" />
    </g>
  ),
  lit: (
    <g fill="currentColor">
      <path d="M50 26 C38 18 22 17 8 20 V82 C22 79 38 80 50 88 Z" />
      <path d="M50 26 C62 18 78 17 92 20 V82 C78 79 62 80 50 88 Z" opacity=".7" />
    </g>
  ),
  comm: (
    <g {...stroke} strokeWidth="7">
      <path d="M14 36 H80 M66 22 L82 36 L66 50" />
      <path d="M86 66 H20 M34 52 L18 66 L34 80" />
    </g>
  ),
  mkt: (
    <g {...stroke} strokeWidth="8">
      <path d="M12 76 L38 50 L54 62 L86 28" />
      <path d="M64 26 H88 V50" />
    </g>
  ),
  td: (
    <g {...stroke} strokeWidth="6">
      <path d="M14 88 V18 L84 88 Z" />
      <path d="M26 76 V48 L54 76 Z" strokeWidth="4" />
    </g>
  ),
  art: (
    <g>
      <path d="M50 10 C26 10 8 28 8 50 C8 72 26 90 48 90 C56 90 58 84 54 78 C50 72 54 66 62 66 H74 C84 66 92 58 92 48 C92 26 72 10 50 10 Z" fill="currentColor" />
      <circle cx="30" cy="42" r="6" fill="#000" opacity=".25" /><circle cx="44" cy="26" r="6" fill="#000" opacity=".25" /><circle cx="64" cy="28" r="6" fill="#000" opacity=".25" /><circle cx="28" cy="64" r="6" fill="#000" opacity=".25" />
    </g>
  ),
  well: (
    <g fill="currentColor">
      <circle cx="50" cy="50" r="20" />
      {Array.from({ length: 8 }, (_, k) => <rect key={k} x="47" y="6" width="6" height="16" rx="3" transform={`rotate(${k * 45} 50 50)`} />)}
    </g>
  ),
};
MARKS.csci = MARKS.bsc;
MARKS.env = MARKS.agric;
MARKS.soc = MARKS.sst;

export default function SubjectMark({ subjectId, fallback = '?', className = '', style }) {
  const m = MARKS[subjectId];
  return (
    <svg className={`subject-mark ${className}`} style={style} viewBox="0 0 100 100" aria-hidden="true">
      {m || <T>{fallback}</T>}
    </svg>
  );
}
