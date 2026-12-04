import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { Family } from './familyPlans';
import { POT } from './payoutHeirs';
import { sharePercent } from '../../lib/format';
import { BASE } from '../../lib/asset';


/** The open face of a family plan: its blooms, heirs and shares, and the link that starts it. */
export function FamilyFace({ f, className, style }: { f: Family; className: string; style?: CSSProperties }) {
  const total = f.shares.reduce((a, b) => a + b, 0n);
  return (
    <article className={className} style={style}>
      <div className="fc-panel">
        <div className="fc-panel__text">
          <h3 className="fc-title">{f.title}</h3>
          <p className="fc-role">{f.role}</p>
        </div>
        <img className="fc-art" src={`${BASE}landing/bloom-${f.mode}.webp`} alt="" decoding="async" />
        <ul className="fc-chips" aria-label={`Example heirs for ${f.title}`}>
          {f.names.map((name, i) => (
            <li key={name} className="fc-chip" style={{ '--c': `var(--heir-${(i % 5) + 1})` } as CSSProperties}>
              <span className="fc-chip__dot" aria-hidden />
              {name}
              {f.relations && <span className="fc-chip__rel">{f.relations[i]}</span>}
              <span className="num">{sharePercent(f.shares[i], total)}%</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="fc-foot">
        <div className="fc-who">
          <span className="fc-avatars" aria-hidden>
            {f.names.slice(0, 3).map((n, i) => (
              <span key={n} style={{ '--c': `var(--heir-${(i % 5) + 1})` } as CSSProperties}>{n[0]}</span>
            ))}
            {f.names.length > 3 && <span className="fc-avatars__more">+{f.names.length - 3}</span>}
          </span>
          <span className="fc-who__text">
            <b>{f.names.length} heirs</b>
            <span>Example, {POT}</span>
          </span>
        </div>
        <Link to={`/new?split=${f.mode}`} className="fc-cta" aria-label={`Start a plan with ${f.title.toLowerCase()}`}>
          Start <ArrowRight aria-hidden />
        </Link>
      </div>
    </article>
  );
}
