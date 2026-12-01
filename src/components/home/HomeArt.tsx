/**
 * The scenery behind every coloured panel: one of the owner's petal shapes,
 * huge and nearly transparent, turning very slowly (the Contoric panels).
 * It replaced the four squares; the name stays so every panel that drew the
 * squares now draws petals without being touched.
 */

import type { CSSProperties } from 'react';

const PETAL_SHAPES = ['fourfold', 'daisy', 'scallop', 'bloom'] as const;

function pickShape(seed: string): (typeof PETAL_SHAPES)[number] {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PETAL_SHAPES[h % PETAL_SHAPES.length];
}

export function PetalShape({ shape }: { shape: (typeof PETAL_SHAPES)[number] }) {
  switch (shape) {
    case 'fourfold':
      return (
        <>
          {[0, 90, 180, 270].map((r) => (
            <path key={r} d="M50 50 Q22 18 50 4 Q78 18 50 50 Z" transform={`rotate(${r} 50 50)`} />
          ))}
        </>
      );
    case 'daisy':
      return (
        <>
          {[0, 60, 120, 180, 240, 300].map((r) => (
            <ellipse key={r} cx="50" cy="26" rx="14" ry="24" transform={`rotate(${r} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="22" />
        </>
      );
    case 'scallop':
      return (
        <>
          <circle cx="50" cy="50" r="36" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return <circle key={i} cx={50 + 33 * Math.cos(a)} cy={50 + 33 * Math.sin(a)} r="15" />;
          })}
        </>
      );
    default:
      return (
        <>
          {[0, 90, 180, 270].map((r) => (
            <ellipse key={r} cx="50" cy="27" rx="18" ry="25" transform={`rotate(${r} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="22" />
        </>
      );
  }
}

export function Squares({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} fill="currentColor" aria-hidden focusable="false">
      <g className="petal-turn">
        <PetalShape shape={pickShape(className ?? '')} />
      </g>
    </svg>
  );
}
