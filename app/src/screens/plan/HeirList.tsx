import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { CopyButton } from '../../components/CopyButton';
import { heirColor, sharePercent, shortAddress } from '../../lib/format';
import { heirPath } from '../../lib/pusaka/paths';
import type { Plan } from '../../lib/pusaka/types';

export function HeirList({ plan }: { plan: Plan }) {
  const total = plan.heirs.reduce((sum, heir) => sum + heir.share, 0n);
  return (
    <section className="pn-card" aria-labelledby="heirs-title">
      <div className="pn-card-head"><h2 id="heirs-title">Heirs and shares</h2><span className="muted">{plan.heirs.length} {plan.heirs.length === 1 ? 'heir' : 'heirs'}</span></div>
      <div className="pn-sharebar" aria-hidden>
        {plan.heirs.map((heir, index) => <span key={heir.address} style={{ width: `${Number((heir.share * 100_000n) / total) / 1000}%`, background: heirColor(index) }} />)}
      </div>
      <ul className="pn-rows">
        {plan.heirs.map((heir, index) => {
          const name = heir.name ?? `Heir ${index + 1}`;
          const path = heirPath(plan.id, heir.address);
          return (
            <li key={heir.address} className="pn-heir">
              <Link to={path} className="pn-heir__link" aria-label={`Open heir view for ${name}`}>
                <span className="pn-dot" style={{ background: heirColor(index) }} aria-hidden />
                <span className="pn-heir__who"><strong>{name}</strong><span className="mono muted" title={heir.address}>{shortAddress(heir.address)}</span></span>
                <strong className="num">{sharePercent(heir.share, total)}%</strong>
                <ChevronRight size={18} aria-hidden />
              </Link>
              <CopyButton size="sm" value={new URL(path, window.location.origin).href} label={`Copy heir link for ${name}`} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
