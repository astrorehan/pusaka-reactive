// The plan's share flower: one petal per heir, its area following the share. Petals respond to the heir list,
// the split bar and the pointer, and a tap opens that heir's page.
import { useId, type CSSProperties, type ReactNode } from 'react';
import { heirColor } from '../../lib/format';
import { petalAngle } from '../home/flowerMath';
import './heir-bloom.css';

export interface BloomHeir { name: string; share: number; percent: string }

interface Props {
  heirs: BloomHeir[];
  active: number | null;
  settled?: boolean;
  onActive: (index: number | null) => void;
  onSelect: (index: number) => void;
  caption: ReactNode;
}

const LENGTH = 82;
const WIDTH = 32;
const GAP = 9;

function petalPath(length: number, width: number) {
  // Narrow at the seed, widest past the middle, with a broad rounded tip like the landing flower.
  const y = -GAP;
  const p = (x: number, f: number) => `${(x * width).toFixed(2)} ${(y - f * length).toFixed(2)}`;
  return `M0 ${y} C ${p(0.32, 0.02)}, ${p(1, 0.28)}, ${p(0.97, 0.6)} `
    + `C ${p(0.94, 0.9)}, ${p(0.4, 1.02)}, ${p(0, 1)} `
    + `C ${p(-0.4, 1.02)}, ${p(-0.94, 0.9)}, ${p(-0.97, 0.6)} `
    + `C ${p(-1, 0.28)}, ${p(-0.32, 0.02)}, 0 ${y} Z`;
}

function veins(length: number, width: number) {
  const y = -GAP;
  return [
    `M0 ${y - 3} Q ${width * 0.06} ${y - length * 0.5}, 0 ${y - length * 0.88}`,
    `M0 ${y - length * 0.22} Q ${width * 0.36} ${y - length * 0.42}, ${width * 0.44} ${y - length * 0.72}`,
    `M0 ${y - length * 0.22} Q ${-width * 0.36} ${y - length * 0.42}, ${-width * 0.44} ${y - length * 0.72}`,
  ];
}

function polar(angle: number, radius: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: Math.sin(rad) * radius, y: -Math.cos(rad) * radius };
}

export function HeirBloom({ heirs, active, settled = false, onActive, onSelect, caption }: Props) {
  const uid = useId().replace(/:/g, '');
  const n = heirs.length;
  const max = Math.max(...heirs.map((heir) => heir.share), 1);
  const widthFactor = n <= 2 ? 1.2 : n === 3 ? 1.12 : n === 4 ? 1 : Math.min(1, 4.4 / n);
  const hot = active !== null && active >= 0 && active < n ? active : null;
  const glow = hot === null ? 'var(--gold)' : heirColor(hot);
  const label = heirs.map((heir) => `${heir.name} ${heir.percent}`).join(', ');

  function choose(index: number, pointerType: string) {
    // Touch has no hover, so the first tap picks the petal and the second opens the heir.
    if (pointerType !== 'mouse' && hot !== index) onActive(index);
    else onSelect(index);
  }

  return (
    <div className={`hb${hot !== null ? ' hb--focus' : ''}${settled ? ' hb--settled' : ''}`}>
      <svg className="hb-svg" viewBox="-110 -110 220 220" role="img" aria-label={`Share flower: ${label}`}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') onActive(null); }}>
        <defs>
          <radialGradient id={`${uid}-halo`}>
            <stop offset="0%" stopColor={glow} stopOpacity="0.32" />
            <stop offset="70%" stopColor={glow} stopOpacity="0.06" />
            <stop offset="100%" stopColor={glow} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-seed`} cx="38%" cy="34%" r="70%">
            <stop offset="0%" stopColor="#fff6d6" />
            <stop offset="45%" stopColor="#f3cf7c" />
            <stop offset="100%" stopColor="#b9822f" />
          </radialGradient>
          <radialGradient id={`${uid}-warm`} cx="50%" cy="100%" r="62%">
            <stop offset="0%" stopColor="#ffd98a" stopOpacity="0.85" />
            <stop offset="55%" stopColor="#ffd98a" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#ffd98a" stopOpacity="0" />
          </radialGradient>
          <filter id={`${uid}-lift`} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="3" floodColor="#0b1222" floodOpacity="0.28" />
          </filter>
          {heirs.map((_, index) => (
            <linearGradient key={index} id={`${uid}-p${index}`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" style={{ stopColor: `color-mix(in srgb, ${heirColor(index)} 62%, #1b1233)` }} />
              <stop offset="48%" style={{ stopColor: heirColor(index) }} />
              <stop offset="100%" style={{ stopColor: `color-mix(in srgb, ${heirColor(index)} 52%, #ffffff)` }} />
            </linearGradient>
          ))}
        </defs>

        <circle className="hb-halo" r="106" fill={`url(#${uid}-halo)`} />
        <circle className="hb-orbit" r="101" />

        {heirs.map((heir, index) => {
          const k = Math.max(0.45, Math.sqrt(heir.share / max));
          const length = LENGTH * k;
          const width = WIDTH * k * widthFactor;
          const shape = petalPath(length, width);
          return (
            <g key={index} transform={`rotate(${petalAngle(index, n)})`}>
              <g className="hb-bloom" style={{ '--i': index } as CSSProperties}>
                <g className="hb-sway" style={{ '--i': index } as CSSProperties}>
                  <g className={`hb-petal${hot === index ? ' is-hot' : ''}`}
                    onPointerEnter={(event) => { if (event.pointerType === 'mouse') onActive(index); }}
                    onClick={(event) => choose(index, (event.nativeEvent as PointerEvent).pointerType || 'mouse')}>
                    <path d={shape} fill={`url(#${uid}-p${index})`} filter={`url(#${uid}-lift)`} />
                    <path d={shape} fill={`url(#${uid}-warm)`} className="hb-warm" />
                    {veins(length, width).map((vein, v) => <path key={v} d={vein} className={v ? 'hb-vein hb-vein--side' : 'hb-vein'} />)}
                    <path d={shape} className="hb-edge" />
                  </g>
                </g>
              </g>
            </g>
          );
        })}

        <g className="hb-stamens" aria-hidden>
          {Array.from({ length: 14 }, (_, s) => {
            const angle = s * (360 / 14) + 6;
            const from = polar(angle, 6);
            const to = polar(angle, s % 2 ? 15 : 13);
            return (
              <g key={s}>
                <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
                <circle cx={to.x} cy={to.y} r={s % 2 ? 1.9 : 1.5} />
              </g>
            );
          })}
        </g>
        <circle className="hb-seed" r="8.5" fill={`url(#${uid}-seed)`} />

        {heirs.map((heir, index) => {
          const k = Math.max(0.45, Math.sqrt(heir.share / max));
          if (LENGTH * k < 46 || n > 6) return null;
          const at = polar(petalAngle(index, n), GAP + LENGTH * k * 0.56);
          return (
            <text key={index} className={`hb-pct num${hot === index ? ' is-hot' : ''}`} x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central">
              {heir.percent.includes('.') ? `${Math.round(parseFloat(heir.percent))}%` : heir.percent}
            </text>
          );
        })}
      </svg>
      <div className="hb-caption" aria-live="polite">{caption}</div>
    </div>
  );
}
