/*
 * The animated picture on the white tile of the Wrap's first slide: a small looping scene for each subject, in the
 * spirit of the stickers in Spotify Wrapped. Nigerian History pours sand through an hourglass and flips it, Science
 * spins electrons round an atom, Chemistry bubbles in a flask, and so on. Drawn as SVG with CSS keyframes (classes in
 * app.css, all starting with wg-), so it stays sharp at any size; people who ask their device for less motion get
 * the still picture. A subject without its own scene shows its symbol with a gentle bounce.
 */

const INK = '#111';

// gear outline with n teeth, centred on (cx, cy)
function gearPath(cx, cy, r, teeth, depth = 9) {
  const pts = [];
  const step = (Math.PI * 2) / (teeth * 4);
  for (let i = 0; i < teeth * 4; i += 1) {
    const rr = i % 4 < 2 ? r + depth : r;
    pts.push(`${(cx + rr * Math.cos(i * step)).toFixed(1)},${(cy + rr * Math.sin(i * step)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

const s = (o) => ({ transformBox: 'fill-box', transformOrigin: 'center', ...o });

function Hourglass({ c }) {
  return (
    <g className="wg-flip" style={s({ transformOrigin: '100px 100px', transformBox: 'view-box' })}>
      <defs>
        <clipPath id="wg-hg-top"><path d="M62 42 H138 C138 78 110 90 103 100 H97 C90 90 62 78 62 42 Z" /></clipPath>
        <clipPath id="wg-hg-bot"><path d="M97 100 H103 C110 110 138 122 138 158 H62 C62 122 90 110 97 100 Z" /></clipPath>
      </defs>
      <path d="M60 40 H140 C140 80 110 90 104 100 C110 110 140 120 140 160 H60 C60 120 90 110 96 100 C90 90 60 80 60 40 Z" fill="#e9f5ff" />
      <g clipPath="url(#wg-hg-top)"><rect x="55" y="62" width="90" height="40" fill="#f3b23f" className="wg-drain" style={s({ transformOrigin: 'center bottom' })} /></g>
      <line x1="100" y1="100" x2="100" y2="158" stroke="#f3b23f" strokeWidth="4" strokeDasharray="5 6" className="wg-pour" />
      <g clipPath="url(#wg-hg-bot)"><path d="M58 160 Q100 106 142 160 Z" fill="#f3b23f" className="wg-pile" style={s({ transformOrigin: 'center bottom' })} /></g>
      <path d="M60 40 H140 C140 80 110 90 104 100 C110 110 140 120 140 160 H60 C60 120 90 110 96 100 C90 90 60 80 60 40 Z" fill="none" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <path d="M76 52 C78 70 88 80 94 86" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".8" />
      <rect x="46" y="28" width="108" height="14" rx="7" fill={c} />
      <rect x="46" y="158" width="108" height="14" rx="7" fill={c} />
    </g>
  );
}

function Atom({ c }) {
  const orbit = 'M30,100 a70,26 0 1,0 140,0 a70,26 0 1,0 -140,0';
  return (
    <g>
      {[0, 60, 120].map((a, k) => (
        <g key={a} transform={`rotate(${a} 100 100)`}>
          <path d={orbit} fill="none" stroke={INK} strokeWidth="5" />
          <circle r="9" fill={c}><animateMotion dur={`${1.6 + k * 0.35}s`} repeatCount="indefinite" path={orbit} /></circle>
        </g>
      ))}
      <circle cx="100" cy="100" r="16" fill={INK} className="wg-pulse" style={s()} />
    </g>
  );
}

function Gears({ c }) {
  return (
    <g>
      <path d={gearPath(82, 112, 40, 10)} fill={INK} className="wg-spin" style={s({ transformOrigin: '82px 112px', transformBox: 'view-box' })} />
      <circle cx="82" cy="112" r="13" fill="#fff" />
      <path d={gearPath(140, 64, 24, 7, 8)} fill={c} className="wg-spin-rev" style={s({ transformOrigin: '140px 64px', transformBox: 'view-box' })} />
      <circle cx="140" cy="64" r="8" fill="#fff" />
    </g>
  );
}

function People({ c }) {
  const person = (x, col, d) => (
    <g key={x} className="wg-bob" style={{ animationDelay: `${d}s` }}>
      <circle cx={x} cy="82" r="17" fill={col} />
      <path d={`M${x - 26} 150 C${x - 26} 112 ${x + 26} 112 ${x + 26} 150 Z`} fill={col} />
    </g>
  );
  return (
    <g>
      <path d="M48 66 Q100 18 152 66" fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" pathLength="1" className="wg-draw" />
      {person(50, INK, 0)}{person(150, INK, 0.3)}{person(100, c, 0.15)}
      <path d="M100 40 c-6-10-22-4-14 8 l14 12 14-12 c8-12-8-18-14-8z" fill="#ff4f79" className="wg-pop" style={s()} />
    </g>
  );
}

function Scales({ c }) {
  return (
    <g>
      <rect x="95" y="50" width="10" height="104" rx="5" fill={INK} />
      <rect x="64" y="150" width="72" height="12" rx="6" fill={INK} />
      <g className="wg-swing" style={s({ transformOrigin: '100px 56px', transformBox: 'view-box' })}>
        <rect x="36" y="52" width="128" height="8" rx="4" fill={INK} />
        <g className="wg-hang-l" style={s({ transformOrigin: '42px 56px', transformBox: 'view-box' })}>
          <path d="M42 56 L26 104 M42 56 L58 104" stroke={INK} strokeWidth="3" />
          <path d="M20 104 H64 Q42 128 20 104 Z" fill={c} />
        </g>
        <g className="wg-hang-r" style={s({ transformOrigin: '158px 56px', transformBox: 'view-box' })}>
          <path d="M158 56 L142 104 M158 56 L174 104" stroke={INK} strokeWidth="3" />
          <path d="M136 104 H180 Q158 128 136 104 Z" fill={c} />
        </g>
      </g>
      <circle cx="100" cy="46" r="9" fill={c} />
    </g>
  );
}

function Coins({ c, mark = '₦' }) {
  return (
    <g>
      {[0, 1, 2, 3].map((k) => (
        <g key={k}>
          <ellipse cx="100" cy={160 - k * 16} rx="46" ry="14" fill={k % 2 ? '#e7a91f' : '#f5c84a'} stroke={INK} strokeWidth="4" />
        </g>
      ))}
      <g className="wg-drop">
        <circle cx="100" cy="62" r="34" fill="#f5c84a" stroke={INK} strokeWidth="5" />
        <text x="100" y="76" textAnchor="middle" fontSize="40" fontWeight="900" fill={INK}>{mark}</text>
      </g>
      <path d="M150 40 l6 -14 l6 14 l14 6 l-14 6 l-6 14 l-6 -14 l-14 -6z" fill={c} className="wg-twinkle" style={s()} />
    </g>
  );
}

function Swap({ c }) {
  return (
    <g>
      <g className="wg-slide-r">
        <path d="M40 76 H140" stroke={INK} strokeWidth="12" strokeLinecap="round" />
        <path d="M128 56 L156 76 L128 96 Z" fill={INK} />
      </g>
      <g className="wg-slide-l">
        <path d="M160 128 H60" stroke={c} strokeWidth="12" strokeLinecap="round" />
        <path d="M72 108 L44 128 L72 148 Z" fill={c} />
      </g>
    </g>
  );
}

function Sprout({ c }) {
  return (
    <g>
      <g className="wg-spin-slow" style={s({ transformOrigin: '154px 48px', transformBox: 'view-box' })}>
        <circle cx="154" cy="48" r="16" fill="#ffc531" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <rect key={a} x="152" y="18" width="4" height="9" rx="2" fill="#ffc531" transform={`rotate(${a} 154 48)`} />)}
      </g>
      <path d="M100 150 C100 120 98 100 100 78" fill="none" stroke={c} strokeWidth="8" strokeLinecap="round" pathLength="1" className="wg-grow-stem" />
      <path d="M100 112 C76 110 64 94 66 80 C84 80 98 94 100 112 Z" fill={c} className="wg-leaf" style={s({ transformOrigin: 'right bottom' })} />
      <path d="M100 96 C124 94 136 78 134 64 C116 64 102 78 100 96 Z" fill={c} className="wg-leaf b" style={s({ transformOrigin: 'left bottom' })} />
      <path d="M64 146 H136 L128 176 H72 Z" fill={INK} />
      <rect x="58" y="138" width="84" height="14" rx="5" fill={INK} />
    </g>
  );
}

function Code({ c }) {
  return (
    <g>
      <rect x="28" y="40" width="144" height="120" rx="16" fill={INK} />
      <circle cx="46" cy="56" r="5" fill="#ff5f57" /><circle cx="62" cy="56" r="5" fill="#febc2e" /><circle cx="78" cy="56" r="5" fill="#28c840" />
      {[[48, 82, 64, c], [60, 102, 80, '#fff'], [60, 122, 50, '#c8f531'], [48, 142, 36, c]].map(([x, y, w, col], k) => (
        <rect key={y} x={x} y={y - 5} width={w} height="10" rx="5" fill={col} className="wg-type" style={{ ...s({ transformOrigin: 'left center' }), animationDelay: `${k * 0.45}s` }} />
      ))}
      <rect x="92" y="135" width="5" height="14" fill="#fff" className="wg-blink" />
    </g>
  );
}

function Music({ c }) {
  const note = (x, d, col) => (
    <g key={x} className="wg-rise" style={{ animationDelay: `${d}s` }}>
      <ellipse cx={x} cy="120" rx="13" ry="10" fill={col} transform={`rotate(-20 ${x} 120)`} />
      <rect x={x + 9} y="66" width="6" height="54" rx="3" fill={col} />
      <path d={`M${x + 15} 66 q18 6 14 28 q-4 -14 -14 -14z`} fill={col} />
    </g>
  );
  return (
    <g>
      {[40, 62, 84, 106, 128, 150].map((x, k) => (
        <rect key={x} x={x - 7} y="132" width="14" height="40" rx="5" fill={k % 2 ? c : INK} className="wg-eq" style={{ ...s({ transformOrigin: 'center bottom' }), animationDelay: `${k * 0.12}s` }} />
      ))}
      {note(64, 0, INK)}{note(118, 0.7, c)}
    </g>
  );
}

function Heart({ c }) {
  return (
    <g>
      <path d="M100 160 C40 118 34 82 54 62 C72 44 94 52 100 70 C106 52 128 44 146 62 C166 82 160 118 100 160 Z" fill={c} className="wg-beat" style={s()} />
      <polyline points="22,104 62,104 74,84 88,128 102,72 114,112 124,104 178,104" fill="none" stroke="#fff" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" pathLength="1" className="wg-ecg" />
    </g>
  );
}

function Pot({ c }) {
  return (
    <g>
      {[78, 100, 122].map((x, k) => (
        <path key={x} d={`M${x} 70 c-10 -12 10 -18 0 -30`} fill="none" stroke="#9aa3ad" strokeWidth="6" strokeLinecap="round" className="wg-steam" style={{ animationDelay: `${k * 0.4}s` }} />
      ))}
      <g className="wg-lid" style={s({ transformOrigin: 'center bottom' })}>
        <rect x="56" y="76" width="88" height="12" rx="6" fill={INK} />
        <rect x="92" y="66" width="16" height="12" rx="5" fill={INK} />
      </g>
      <path d="M50 92 H150 V140 C150 156 140 164 124 164 H76 C60 164 50 156 50 140 Z" fill={c} />
      <rect x="34" y="100" width="18" height="10" rx="5" fill={INK} /><rect x="148" y="100" width="18" height="10" rx="5" fill={INK} />
      <path d="M62 176 H138" stroke="#ff8a00" strokeWidth="7" strokeLinecap="round" className="wg-flicker" />
    </g>
  );
}

function Cross({ c }) {
  return (
    <g>
      <g className="wg-spin-slow" style={s({ transformOrigin: '100px 100px', transformBox: 'view-box' })} opacity=".35">
        {Array.from({ length: 12 }, (_, k) => <rect key={k} x="98" y="14" width="4" height="26" rx="2" fill={c} transform={`rotate(${k * 30} 100 100)`} />)}
      </g>
      <circle cx="100" cy="100" r="54" fill={c} opacity=".16" className="wg-pulse" style={s()} />
      <rect x="90" y="46" width="20" height="112" rx="5" fill={INK} />
      <rect x="62" y="76" width="76" height="20" rx="5" fill={INK} />
    </g>
  );
}

function Crescent({ c }) {
  return (
    <g>
      <circle cx="96" cy="100" r="58" fill={c} opacity=".14" className="wg-pulse" style={s()} />
      <path d="M118 44 A58 58 0 1 0 118 156 A46 46 0 1 1 118 44 Z" fill={INK} />
      <path d="M140 74 l6 14 15 1 -12 10 4 15 -13 -8 -13 8 4 -15 -12 -10 15 -1z" fill={c} className="wg-twinkle" style={s()} />
    </g>
  );
}

function Speech({ c, text }) {
  const small = String(text).length > 2;
  return (
    <g>
      <g className="wg-bob">
        <path d="M30 46 Q30 30 46 30 H136 Q152 30 152 46 V112 Q152 128 136 128 H76 L50 152 L54 128 H46 Q30 128 30 112 Z" fill={INK} />
        <text x="91" y={small ? 92 : 98} textAnchor="middle" fontSize={small ? 40 : 54} fontWeight="900" fill="#fff" fontFamily="'Plus Jakarta Sans', system-ui, sans-serif">{text}</text>
      </g>
      <g className="wg-bob" style={{ animationDelay: '.5s' }}>
        <path d="M110 140 Q110 130 120 130 H168 Q178 130 178 140 V164 Q178 174 168 174 H160 L164 186 L148 174 H120 Q110 174 110 164 Z" fill={c} />
        {[128, 144, 160].map((x, k) => <circle key={x} cx={x} cy="152" r="5" fill="#fff" className="wg-dot" style={{ animationDelay: `${k * 0.15}s` }} />)}
      </g>
    </g>
  );
}

function Book({ c }) {
  return (
    <g>
      <path d="M100 58 C80 46 52 44 30 50 V150 C52 144 80 146 100 158 Z" fill={INK} />
      <path d="M100 58 C120 46 148 44 170 50 V150 C148 144 120 146 100 158 Z" fill={INK} />
      <path d="M100 64 C82 54 58 52 40 56 V142 C58 138 82 140 100 150 Z" fill="#fff" />
      <path d="M100 64 C118 54 142 52 160 56 V142 C142 138 118 140 100 150 Z" fill="#fff" />
      <path d="M100 64 C118 54 142 52 160 56 V142 C142 138 118 140 100 150 Z" fill={c} className="wg-page" style={s({ transformOrigin: 'left center' })} />
      {[78, 92, 106].map((y) => <rect key={y} x="50" y={y} width="38" height="5" rx="2.5" fill="#cfd4da" />)}
    </g>
  );
}

function Wave({ c }) {
  const d = 'M-100 100 q25 -46 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0';
  return (
    <g>
      <defs><clipPath id="wg-wave"><rect x="20" y="40" width="160" height="120" rx="18" /></clipPath></defs>
      <rect x="20" y="40" width="160" height="120" rx="18" fill={INK} />
      <g clipPath="url(#wg-wave)">
        <path d={d} fill="none" stroke={c} strokeWidth="8" strokeLinecap="round" className="wg-wave" />
        <path d="M-100 128 q25 -22 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0" fill="none" stroke="#c8f531" strokeWidth="5" strokeLinecap="round" opacity=".7" className="wg-wave slow" />
      </g>
      <text x="150" y="70" textAnchor="middle" fontSize="28" fontWeight="900" fill="#fff">λ</text>
    </g>
  );
}

function Flask({ c }) {
  return (
    <g>
      <defs><clipPath id="wg-flask"><path d="M84 40 V86 L44 156 Q38 168 52 168 H148 Q162 168 156 156 L116 86 V40 Z" /></clipPath></defs>
      <path d="M84 40 V86 L44 156 Q38 168 52 168 H148 Q162 168 156 156 L116 86 V40 Z" fill="#eef6ff" />
      <g clipPath="url(#wg-flask)">
        <path d="M0 122 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 V200 H0 Z" fill={c} className="wg-liquid" />
        {[[80, 0], [104, 0.6], [124, 1.1], [94, 1.6]].map(([x, d]) => <circle key={x} cx={x} cy="160" r={x % 3 ? 6 : 4} fill="#fff" opacity=".85" className="wg-bubble" style={{ animationDelay: `${d}s` }} />)}
      </g>
      <path d="M84 40 V86 L44 156 Q38 168 52 168 H148 Q162 168 156 156 L116 86 V40" fill="none" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <rect x="74" y="30" width="52" height="12" rx="6" fill={INK} />
    </g>
  );
}

function Helix({ c }) {
  return (
    <g>
      {Array.from({ length: 8 }, (_, k) => (
        <g key={k} className="wg-twist" style={{ ...s({ transformOrigin: `100px ${34 + k * 19}px`, transformBox: 'view-box' }), animationDelay: `${-k * 0.22}s` }}>
          <line x1="62" y1={34 + k * 19} x2="138" y2={34 + k * 19} stroke="#c9ced6" strokeWidth="5" strokeLinecap="round" />
          <circle cx="62" cy={34 + k * 19} r="9" fill={INK} />
          <circle cx="138" cy={34 + k * 19} r="9" fill={c} />
        </g>
      ))}
    </g>
  );
}

function Bars({ c, trend }) {
  return (
    <g>
      <path d="M30 166 H170" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      {trend ? null : [44, 78, 112, 146].map((x, k) => (
        <rect key={x} x={x} y={150 - k * 26 - 24} width="24" height={k * 26 + 32} rx="6" fill={k === 3 ? c : INK} className="wg-bar" style={{ ...s({ transformOrigin: 'center bottom' }), animationDelay: `${k * 0.15}s` }} />
      ))}
      <path d={trend ? 'M34 146 L74 112 L104 128 L160 58' : 'M40 124 L80 96 L112 104 L160 44'} fill="none" stroke={trend ? INK : c} strokeWidth={trend ? 10 : 7} strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="wg-draw" />
      <path d={trend ? 'M140 52 L166 52 L166 78' : 'M142 42 L164 42 L162 64'} fill="none" stroke={trend ? INK : c} strokeWidth={trend ? 10 : 7} strokeLinecap="round" strokeLinejoin="round" className="wg-pop late" style={s()} />
      {trend && <circle cx="160" cy="58" r="10" fill={c} className="wg-pulse" style={s()} />}
    </g>
  );
}

function Flag({ c }) {
  return (
    <g>
      <rect x="46" y="30" width="8" height="144" rx="4" fill={INK} />
      <rect x="34" y="166" width="32" height="10" rx="5" fill={INK} />
      <path fill={c}>
        <animate attributeName="d" dur="1.8s" repeatCount="indefinite" values="M54 38 C90 28 120 52 160 40 V104 C120 116 90 92 54 102 Z;M54 38 C90 50 120 28 160 44 V108 C120 92 90 116 54 102 Z;M54 38 C90 28 120 52 160 40 V104 C120 116 90 92 54 102 Z" />
      </path>
      <path fill="#fff" opacity=".9">
        <animate attributeName="d" dur="1.8s" repeatCount="indefinite" values="M90 36 C100 36 112 44 124 44 V108 C112 108 100 100 90 98 Z;M90 46 C100 44 112 36 124 38 V102 C112 100 100 106 90 108 Z;M90 36 C100 36 112 44 124 44 V108 C112 108 100 100 90 98 Z" />
      </path>
    </g>
  );
}

function Globe({ c }) {
  return (
    <g>
      <defs><clipPath id="wg-globe"><circle cx="100" cy="100" r="58" /></clipPath></defs>
      <ellipse cx="100" cy="100" rx="84" ry="20" fill="none" stroke={INK} strokeWidth="5" transform="rotate(-18 100 100)" opacity=".3" />
      <circle cx="100" cy="100" r="58" fill="#4aa8ff" />
      <g clipPath="url(#wg-globe)">
        <g className="wg-land">
          {[0, 160].map((o) => (
            <g key={o} transform={`translate(${o} 0)`}>
              <path d="M30 70 q20 -20 40 -6 q10 18 -8 26 q-6 22 -22 12 q-18 -12 -10 -32z" fill={c} />
              <path d="M96 60 q26 -10 40 6 q4 22 -14 30 q-8 26 -24 20 q-10 -30 -2 -56z" fill={c} />
              <path d="M58 122 q16 -6 24 8 q-2 22 -18 26 q-14 -16 -6 -34z" fill={c} />
            </g>
          ))}
        </g>
      </g>
      <circle cx="100" cy="100" r="58" fill="none" stroke={INK} strokeWidth="6" />
      <circle r="8" fill={INK}><animateMotion dur="3s" repeatCount="indefinite" path="M20,113 a84,20 -18 1,0 160,-26 a84,20 -18 1,0 -160,26" /></circle>
    </g>
  );
}

function Drawing({ c }) {
  return (
    <g>
      <path d="M36 164 L36 60 L132 164 Z" fill="none" stroke={INK} strokeWidth="8" strokeLinejoin="round" />
      <path d="M52 148 L52 100 L96 148 Z" fill="none" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M110 70 A56 56 0 0 1 166 126" fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" pathLength="1" className="wg-draw" />
      <g className="wg-compass" style={s({ transformOrigin: '110px 126px', transformBox: 'view-box' })}>
        <path d="M110 126 L110 70" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        <circle cx="110" cy="70" r="7" fill={c} />
      </g>
      <circle cx="110" cy="126" r="7" fill={INK} />
    </g>
  );
}

function Brush() {
  return (
    <g>
      {[['#ff4f79', 'M34 140 C60 90 100 160 128 112 C144 86 160 96 170 80', 0], ['#2d7dff', 'M30 104 C58 64 92 112 120 74', 0.35], ['#ffc531', 'M50 170 C86 140 120 176 166 146', 0.7]].map(([col, d, dl]) => (
        <path key={col} d={d} fill="none" stroke={col} strokeWidth="14" strokeLinecap="round" pathLength="1" className="wg-draw" style={{ animationDelay: `${dl}s` }} />
      ))}
      <g className="wg-bob">
        <rect x="132" y="22" width="14" height="58" rx="7" fill={INK} transform="rotate(32 139 51)" />
        <path d="M118 74 q-8 14 0 22 q12 -2 14 -16z" fill="#ff4f79" />
      </g>
    </g>
  );
}

function Sun({ c }) {
  return (
    <g>
      <g className="wg-spin-slow" style={s({ transformOrigin: '100px 100px', transformBox: 'view-box' })}>
        {Array.from({ length: 12 }, (_, k) => <rect key={k} x="95" y="18" width="10" height="26" rx="5" fill={k % 2 ? c : '#ffc531'} transform={`rotate(${k * 30} 100 100)`} />)}
      </g>
      <circle cx="100" cy="100" r="40" fill="#ffc531" className="wg-pulse" style={s()} />
      <path d="M84 104 q16 16 32 0" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <circle cx="86" cy="92" r="5" fill={INK} /><circle cx="114" cy="92" r="5" fill={INK} />
    </g>
  );
}

function Mind({ c }) {
  return (
    <g>
      {[0, 0.8, 1.6].map((d) => <circle key={d} cx="100" cy="100" r="40" fill="none" stroke={c} strokeWidth="5" className="wg-ring" style={{ ...s(), animationDelay: `${d}s` }} />)}
      <text x="100" y="124" textAnchor="middle" fontSize="72" fontWeight="900" fill={INK}>Ψ</text>
    </g>
  );
}

function Graph({ c, area }) {
  return (
    <g>
      {[50, 80, 110, 140].map((v) => <g key={v}><line x1={v} y1="30" x2={v} y2="170" stroke="#e3e6ea" strokeWidth="2" /><line x1="30" y1={v} x2="170" y2={v} stroke="#e3e6ea" strokeWidth="2" /></g>)}
      <path d="M30 150 H170 M50 170 V30" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      {area && <path d="M60 150 C80 140 96 70 120 66 C140 64 150 110 160 150 Z" fill={c} opacity=".3" className="wg-area" style={s({ transformOrigin: 'center bottom' })} />}
      <path d={area ? 'M40 150 C60 150 80 140 96 96 C104 74 112 66 120 66 C140 64 150 110 168 150' : 'M44 48 C74 168 126 168 160 48'} fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" pathLength="1" className="wg-draw" />
      <text x="150" y={area ? 52 : 132} textAnchor="middle" fontSize="34" fontWeight="900" fill={INK}>{area ? '∫' : 'Σ'}</text>
    </g>
  );
}

const SCENES = {
  hist: Hourglass,
  bsc: Atom, csci: Atom,
  btech: Gears,
  sst: People, soc: People,
  civ: Scales,
  bus: Coins, acct: (p) => <Coins {...p} mark="±" />,
  comm: Swap,
  agric: Sprout, env: Sprout,
  comp: Code,
  cca: Music, mus: Music,
  phe: Heart,
  home: Pot,
  crs: Cross,
  irs: Crescent,
  eng: (p) => <Speech {...p} text="Aa" />, fre: (p) => <Speech {...p} text="Fr" />, spa: (p) => <Speech {...p} text="Es" />,
  ger: (p) => <Speech {...p} text="De" />, arab: (p) => <Speech {...p} text="ع" />, chi: (p) => <Speech {...p} text="中" />,
  lit: Book,
  phy: Wave,
  chem: Flask,
  bio: Helix,
  econ: (p) => <Bars {...p} />, mkt: (p) => <Bars {...p} trend />,
  gov: Flag,
  geo: Globe,
  td: Drawing,
  art: Brush,
  well: Sun,
  psy: Mind,
  math: Graph, fmath: (p) => <Graph {...p} area />,
};

/** The animated scene for a subject, or its symbol with a bounce when there is none. */
export default function WrapGlyph({ subjectId, color = '#1e6fd9', glyph = '∑' }) {
  const Scene = SCENES[subjectId];
  if (!Scene) return <span className="wg-fallback">{glyph}</span>;
  return (
    <svg className="wg" viewBox="0 0 200 200" role="img" aria-hidden="true">
      <Scene c={color} />
    </svg>
  );
}
