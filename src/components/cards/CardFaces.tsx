/**
 * The ID card, drawn once and used twice: as the preview on screen and,
 * rendered to an image at print resolution (lib/cardExport), as the PDF.
 * What you see is exactly what prints. The same design as AfterBI's cards.
 *
 * The look borrows from real credentials: a fine line (guilloche) ground and
 * a line of micro text, which are hard to copy; a verified seal on the
 * photo; a small foil mark; a QR on the back that opens GetSchool Verify.
 * All in one colour (the issuer's), with the owner's Primary artwork (the six
 * petal daisy) coming out of the top corner, still, as print.
 *
 * Sizes are px at 4 px per mm: CR80 portrait (54 × 85.6 mm) is 216 × 342.
 * Used for GetSchool's staff cards and for every school's student cards.
 */
import { forwardRef, type ReactNode } from 'react';
import { BadgeCheck, Building2, Globe, Mail, MapPin, Phone } from 'lucide-react';

export const CARD_PX = { w: 216, h: 342 } as const;

export interface CardIssuer {
  name: string;
  short: string;
  rc?: string;
  /** A logo picture (data URL or same-site path). */
  logo?: string;
  /** Or a drawn logo, for GetSchool's own mark. */
  logoNode?: ReactNode;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  signature?: string;
  signatory?: string;
  signatoryTitle?: string;
  /** The paragraph on the back. */
  notice: string;
  /** The card colour, #rrggbb. */
  color: string;
  /** The small accent: the daisy's centre. */
  accent?: string;
  /** The line at the very foot of the back. */
  foot?: string;
}

export interface CardHolder {
  name: string;
  /** Position, or class. */
  role: string;
  /** Location, or the session. */
  sub?: string;
  photo?: string;
  /** Two short facts across the front (Staff no, Phone…). */
  facts: [string, string][];
  /** More facts on the back (date of birth, emergency contact…). */
  more?: [string, string][];
}

/* ------------------------------------------------------------- colour */

export function mix(hex: string, other: string, share: number): string {
  const a = hex.replace('#', '');
  const b = other.replace('#', '');
  const c = [0, 2, 4].map((i) => {
    const x = parseInt(a.slice(i, i + 2), 16);
    const y = parseInt(b.slice(i, i + 2), 16);
    return Math.round(x * (1 - share) + y * share)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${c.join('')}`;
}

export function cardColour(hex?: string): string {
  return /^#[0-9a-f]{6}$/i.test(hex ?? '') ? hex! : '#26272b';
}

/* --------------------------------------------------------- security art */

/** Fine wavy lines across the whole card, like a banknote's ground. */
function Guilloche({ w, h, color, opacity }: { w: number; h: number; color: string; opacity: number }) {
  const lines: string[] = [];
  for (let i = -2; i < h / 7 + 2; i += 1) {
    let d = '';
    for (let x = 0; x <= w; x += 4) {
      const y = i * 7 + 3.2 * Math.sin(x / 15 + i * 0.55) + 1.6 * Math.sin(x / 6.5 + i);
      d += `${x === 0 ? 'M' : 'L'}${x} ${y.toFixed(2)}`;
    }
    lines.push(d);
  }
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <g fill="none" stroke={color} strokeWidth="0.45" opacity={opacity}>
        {lines.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** A rosette of loops, the classic guilloche centrepiece. */
function Rosette({ size, color, opacity, className }: { size: number; color: string; opacity: number; className?: string }) {
  const r = size / 2;
  const paths: string[] = [];
  for (let k = 0; k < 18; k += 1) {
    let d = '';
    for (let t = 0; t <= 360; t += 4) {
      const a = (t * Math.PI) / 180;
      const rr = r * (0.62 + 0.3 * Math.sin(6 * a + (k * Math.PI) / 9));
      d += `${t === 0 ? 'M' : 'L'}${(r + rr * Math.cos(a + k * 0.035)).toFixed(2)} ${(r + rr * Math.sin(a + k * 0.035)).toFixed(2)}`;
    }
    paths.push(`${d}Z`);
  }
  return (
    <svg aria-hidden className={className} width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <g fill="none" stroke={color} strokeWidth="0.4" opacity={opacity}>
        {paths.map((d, i) => (
          <path key={i} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** One line of tiny repeated text: readable under a loupe, a smudge to a copier. */
function Microtext({ text, color, className }: { text: string; color: string; className?: string }) {
  return (
    <div aria-hidden className={`overflow-hidden whitespace-nowrap font-bold uppercase ${className ?? ''}`} style={{ color, fontSize: 3.2, letterSpacing: 0.4, lineHeight: 1 }}>
      {Array.from({ length: 14 }, () => `${text} · `).join('')}
    </div>
  );
}

/** The owner's six petal daisy (Primary artwork), for the corner of a card. */
function Daisy({ size, petal, centre }: { size: number; petal: string; centre: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 100 100">
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <ellipse key={r} cx="50" cy="28" rx="13" ry="23" transform={`rotate(${r} 50 50)`} fill={petal} />
      ))}
      <circle cx="50" cy="50" r="10" fill={centre} />
    </svg>
  );
}

/** A scalloped seal with a tick: the issuer vouches for this person. */
function VerifiedSeal({ size, color }: { size: number; color: string }) {
  const n = 12;
  let d = '';
  for (let i = 0; i <= n * 2; i += 1) {
    const a = (i * Math.PI) / n - Math.PI / 2;
    const r = i % 2 === 0 ? 50 : 43;
    d += `${i === 0 ? 'M' : 'L'}${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  }
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 100 100">
      <path d={`${d}Z`} fill={color} stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
      <path d="M31 51l13 13 26-28" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A small iridescent square, standing in for a hologram foil. */
function Foil({ size }: { size: number }) {
  return (
    <span
      aria-hidden
      className="relative block overflow-hidden rounded-[3px] ring-1 ring-black/10"
      style={{ width: size, height: size, background: 'conic-gradient(from 210deg, #c9f0ff, #f8d1ff, #fff3c4, #c8ffe0, #c9d8ff, #c9f0ff)' }}
    >
      <Rosette size={size} color="#ffffff" opacity={0.9} className="absolute inset-0" />
    </span>
  );
}

function Logo({ issuer, size, radius, color }: { issuer: CardIssuer; size: number; radius: number; color: string }) {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden bg-white" style={{ width: size, height: size, borderRadius: radius, padding: size * 0.12, color: '#161618' }}>
      {issuer.logoNode ??
        (issuer.logo ? (
          <img src={issuer.logo} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <Building2 style={{ width: size * 0.5, height: size * 0.5, color }} />
        ))}
    </span>
  );
}

const FONT = "'Plus Jakarta Sans', Helvetica, Arial, sans-serif";

/* ------------------------------------------------------------- ID card */

export const IdCardFace = forwardRef<
  HTMLDivElement,
  { side: 'front' | 'back'; kind: string; holder: CardHolder; issuer: CardIssuer; qr?: string; qrLabel?: string }
>(function IdCardFace({ side, kind, holder, issuer, qr, qrLabel = 'Scan to verify' }, ref) {
  const c = cardColour(issuer.color);
  const deep = mix(c, '#05070d', 0.5);
  const accent = issuer.accent ?? '#ff0a22';
  const ink = '#10131c';
  const grey = '#69707f';
  const micro = `${issuer.short} authentic identity card`;

  return (
    <div ref={ref} translate="no" className="relative overflow-hidden bg-white" style={{ width: 216, height: 342, borderRadius: 12, fontFamily: FONT, color: ink }}>
      <Guilloche w={216} h={342} color={c} opacity={0.1} />

      {side === 'front' ? (
        <>
          {/* the colour band, with a soft curve under it */}
          <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: 128, background: `linear-gradient(150deg, ${c} 0%, ${deep} 100%)` }}>
            <Guilloche w={216} h={128} color="#ffffff" opacity={0.09} />
            <div className="absolute" style={{ right: -40, top: -38 }}>
              <Daisy size={126} petal="rgba(255,255,255,0.18)" centre={accent} />
            </div>
          </div>
          <svg aria-hidden className="absolute left-0" style={{ top: 110 }} width="216" height="24" viewBox="0 0 216 24">
            <path d="M0 18 C60 2 150 2 216 14 V24 H0Z" fill="#ffffff" />
          </svg>

          <div className="absolute flex items-center gap-2" style={{ left: 14, top: 14, right: 60 }}>
            <Logo issuer={issuer} size={34} radius={9} color={c} />
            <div className="min-w-0 text-white">
              <p className="truncate font-extrabold" style={{ fontSize: 10, lineHeight: 1.15 }}>{issuer.short}</p>
              <p className="font-bold uppercase" style={{ fontSize: 5.6, letterSpacing: 1.6, opacity: 0.75 }}>{kind}</p>
            </div>
          </div>

          {/* the photo, framed, with the seal */}
          <div className="absolute left-1/2 -translate-x-1/2" style={{ top: 56, width: 150, height: 150 }}>
            <div className="absolute overflow-hidden bg-[#eceef3]" style={{ left: 26, top: 15, width: 98, height: 120, borderRadius: 14, border: '3px solid #fff', boxShadow: '0 8px 18px -8px rgba(5,7,13,0.45)' }}>
              {holder.photo ? <img src={holder.photo} alt="" className="h-full w-full object-cover" /> : null}
            </div>
            <div className="absolute" style={{ left: 26 + 98 - 18, top: 15 + 120 - 18 }}>
              <VerifiedSeal size={26} color={c} />
            </div>
          </div>

          <div className="absolute inset-x-3 text-center" style={{ top: 214 }}>
            <p className="truncate font-extrabold uppercase" style={{ fontSize: 12.5, letterSpacing: 0.3 }}>{holder.name || 'Full name'}</p>
            <p className="mt-0.5 truncate font-bold uppercase" style={{ fontSize: 8, letterSpacing: 1.2, color: c }}>{holder.role || ' '}</p>
            {holder.sub && (
              <p className="mt-0.5 flex items-center justify-center gap-0.5 truncate" style={{ fontSize: 7.5, color: grey }}>
                <MapPin style={{ width: 7, height: 7 }} /> {holder.sub}
              </p>
            )}
          </div>

          <div className="absolute flex items-end gap-3" style={{ left: 16, right: 16, top: 262, borderTop: '1px solid #e3e6ee', paddingTop: 6 }}>
            {holder.facts.slice(0, 2).map(([label, value]) => (
              <div key={label} className="min-w-0 flex-1">
                <p className="font-bold uppercase" style={{ fontSize: 5.2, letterSpacing: 0.9, color: grey }}>{label}</p>
                <p className="truncate font-extrabold" style={{ fontSize: 9, letterSpacing: 0.2 }}>{value || ' '}</p>
              </div>
            ))}
            <div className="flex shrink-0 flex-col items-center gap-0.5">
              <Foil size={17} />
              <span className="font-bold uppercase" style={{ fontSize: 3.8, letterSpacing: 0.6, color: grey }}>Authentic</span>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0" style={{ height: 30, background: deep }}>
            <Microtext text={micro} color="rgba(255,255,255,0.45)" className="pt-[3px]" />
            <p className="truncate px-3 text-center font-extrabold text-white" style={{ fontSize: 9.5, marginTop: 4 }}>{issuer.name}</p>
          </div>
        </>
      ) : (
        <>
          <div className="absolute inset-x-0 top-0 flex flex-col items-center justify-center px-3 text-center text-white" style={{ height: 50, background: `linear-gradient(150deg, ${c}, ${deep})` }}>
            <p className="w-full truncate font-extrabold" style={{ fontSize: 9.5 }}>{issuer.name}</p>
            {issuer.rc && <p style={{ fontSize: 6.5, opacity: 0.75 }}>{issuer.rc}</p>}
          </div>

          <div className="absolute" style={{ left: 16, right: 16, top: 60 }}>
            {holder.more && holder.more.length > 0 && (
              <div className="mb-2 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-[8px] px-2.5 py-2" style={{ background: mix(c, '#ffffff', 0.92) }}>
                {holder.more.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <p className="font-bold uppercase" style={{ fontSize: 4.8, letterSpacing: 0.8, color: grey }}>{label}</p>
                    <p className="truncate font-extrabold" style={{ fontSize: 7.4 }}>{value || ' '}</p>
                  </div>
                ))}
              </div>
            )}
            <p style={{ fontSize: 6.6, lineHeight: 1.45, color: ink }}>{issuer.notice}</p>
            <div className="mt-2 space-y-[4px]">
              {(
                [
                  [MapPin, issuer.address],
                  [Phone, issuer.phone],
                  [Mail, issuer.email],
                  [Globe, issuer.website],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([Icon, v], i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <span className="flex shrink-0 items-center justify-center rounded-full" style={{ width: 12, height: 12, background: c }}>
                      <Icon style={{ width: 6.5, height: 6.5, color: '#fff' }} />
                    </span>
                    <span className="min-w-0 break-words font-semibold" style={{ fontSize: 6.8, lineHeight: '12px' }}>{v}</span>
                  </div>
                ))}
            </div>
          </div>

          <div className="absolute flex items-end gap-3" style={{ left: 16, right: 16, bottom: 40 }}>
            <div className="flex shrink-0 flex-col items-center">
              <div className="rounded-[6px] bg-white p-[3px]" style={{ border: `1px solid ${mix(c, '#ffffff', 0.7)}` }}>
                {qr ? <img src={qr} alt="" style={{ width: 56, height: 56 }} /> : <div style={{ width: 56, height: 56, background: '#eceef3' }} />}
              </div>
              <span className="mt-1 flex items-center gap-0.5 font-bold" style={{ fontSize: 5.5, color: c }}>
                <BadgeCheck style={{ width: 7, height: 7 }} /> {qrLabel}
              </span>
            </div>
            <div className="min-w-0 flex-1 text-center">
              {issuer.signature ? <img src={issuer.signature} alt="" className="mx-auto object-contain" style={{ height: 30 }} /> : <div style={{ height: 30 }} />}
              <div className="truncate font-bold" style={{ fontSize: 7.5, borderTop: `1px solid ${ink}`, paddingTop: 2 }}>{issuer.signatory || ' '}</div>
              <div className="truncate" style={{ fontSize: 6, color: grey }}>{issuer.signatoryTitle}</div>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0" style={{ height: 28, background: deep }}>
            <Microtext text={micro} color="rgba(255,255,255,0.45)" className="pt-[3px]" />
            <p className="truncate px-3 text-center text-white" style={{ fontSize: 6.5, marginTop: 4, opacity: 0.85 }}>{issuer.foot ?? issuer.name}</p>
          </div>
        </>
      )}
    </div>
  );
});

/** A card drawn at its print size, shown scaled to the room it has. */
export function ScaledCard({ width, height, scale, children }: { width: number; height: number; scale: number; children: ReactNode }) {
  return (
    <div style={{ width: width * scale, height: height * scale }} className="relative mx-auto">
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${scale})`, filter: 'drop-shadow(0 18px 30px rgba(5,7,13,0.28))' }}>
        {children}
      </div>
    </div>
  );
}
