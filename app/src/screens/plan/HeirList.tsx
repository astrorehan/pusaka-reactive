import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { CopyButton } from '../../components/CopyButton';
import { heirColor, sharePercent, shortAddress } from '../../lib/format';
import { MAX_BEQUEST_SHARE, WAD } from '../../lib/pusaka/math';
import { absolutePlanLink, heirPath } from '../../lib/pusaka/paths';
import type { Plan } from '../../lib/pusaka/types';
import { ShareFlower } from '../home/ShareFlower';

export function HeirList({ plan }: { plan: Plan }) {
  const total = plan.heirs.reduce((sum, heir) => sum + heir.share, 0n);
  const [active, setActive] = useState<number | null>(null);
  return (
    <section className="pn-card pn-heirs" aria-labelledby="heirs-title">
      <div className="pn-card-head"><h2 id="heirs-title">Heirs and shares</h2><span className="muted">{plan.heirs.length} {plan.heirs.length === 1 ? 'heir' : 'heirs'}</span></div>
      <div className="pn-heirs__graphic" aria-hidden>
        <ShareFlower heirs={plan.heirs.map(({ share, name }) => ({ share: Number(share), name: name ?? '' }))} size={100} activeIndex={active} bloom />
      </div>
      {plan.bequest && (
        <div className="pn-bequest">
          <p><strong>Bequest</strong> <span className="num">{plan.bequest.share === MAX_BEQUEST_SHARE ? '⅓' : `${sharePercent(plan.bequest.share, WAD)}%`}</span></p>
          <p className="pn-note">Paid before the heirs split the rest.</p>
          <Link to={heirPath(plan.id, plan.bequest.recipient)} className="pn-external mono"
            title={plan.bequest.recipient} aria-label="Open bequest recipient view">
            {shortAddress(plan.bequest.recipient)} <ChevronRight size={16} aria-hidden />
          </Link>
        </div>
      )}
      <ul className="pn-rows">
        {plan.heirs.map((heir, index) => {
          const name = heir.name ?? `Heir ${index + 1}`;
          const path = heirPath(plan.id, heir.address);
          return (
            <li key={heir.address} className="pn-heir">
              <Link to={path} className="pn-heir__link" aria-label={`Open heir view for ${name}`} onFocus={() => setActive(index)} onBlur={() => setActive(null)}
                onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)}>
                <span className="pn-dot" style={{ background: heirColor(index) }} aria-hidden />
                <span className="pn-heir__who"><strong>{name}</strong><span className="mono muted" title={heir.address}>{shortAddress(heir.address)}</span></span>
                <strong className="num">{sharePercent(heir.share, total)}%</strong>
                <ChevronRight size={18} aria-hidden />
              </Link>
              <CopyButton size="sm" value={absolutePlanLink(path)} label={`Copy heir link for ${name}`} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
