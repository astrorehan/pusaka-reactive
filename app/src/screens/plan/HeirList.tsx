import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { formatEther } from 'viem';
import { ChainGlyph } from '../../components/ChainMark';
import { CopyButton } from '../../components/CopyButton';
import { formatEth, heirColor, sharePercent, shortAddress } from '../../lib/format';
import { networks } from '../../lib/pusaka/chains';
import { MAX_BEQUEST_SHARE, WAD } from '../../lib/pusaka/math';
import { absolutePlanLink, heirPath } from '../../lib/pusaka/paths';
import type { Heir, Plan } from '../../lib/pusaka/types';
import { HeirBloom } from './HeirBloom';
import { knownHeirName } from './planLabels';
import { heirChainPayments, vaultBequestPayment } from './payoutMath';

function PaymentChips({ plan, heir, index }: { plan: Plan; heir: Heir; index: number }) {
  return (
    <>
      {heirChainPayments(plan, heir, index).map((entry) => (
        <span
          key={entry.chain}
          className={`pn-heir-chip${entry.settled ? '' : ' pn-heir-chip--pending'}`}
          title={entry.amount !== null ? `${networks[entry.chain].label}: ${formatEther(entry.amount)} ETH` : `${networks[entry.chain].label}: ${entry.settled ? 'Allocated' : 'Pending'}`}
        >
          <ChainGlyph chain={entry.chain} size={13} />
          <span className="num">
            {entry.settled
              ? (entry.amount !== null ? formatEth(entry.amount) : 'Paid')
              : 'Pending'}
          </span>
          {entry.deferred && <span className="pn-heir-chip__tag">Deferred</span>}
        </span>
      ))}
    </>
  );
}

/** Pass `active` and `onActive` to share the highlighted heir with the rest of the page, such as the vaults. */
export function HeirList({ plan, active: shared, onActive }: { plan: Plan; active?: number | null; onActive?(index: number | null): void }) {
  const total = plan.heirs.reduce((sum, heir) => sum + heir.share, 0n);
  const [own, setOwn] = useState<number | null>(null);
  const active = shared === undefined ? own : shared;
  const setActive = onActive ?? setOwn;
  const navigate = useNavigate();
  const distributed = plan.status === 'distributed';
  const names = plan.heirs.map((heir) => knownHeirName(plan, heir) ?? shortAddress(heir.address));
  const hot = active !== null ? plan.heirs[active] : undefined;
  const caption = hot && active !== null ? (
    <>
      <p className="hb-cap-title">
        <span className="hb-cap-dot" style={{ background: heirColor(active), color: heirColor(active) }} aria-hidden />
        {names[active]}
        <span className="num">{sharePercent(hot.share, total)}%</span>
      </p>
      {distributed
        ? <span className="hb-cap-chips"><PaymentChips plan={plan} heir={hot} index={active} /></span>
        : <p className="hb-cap-note">{plan.bequest ? 'of what remains after the bequest' : 'of the estate'}, on every chain · click to open</p>}
    </>
  ) : (
    <>
      <p className="hb-cap-title">{distributed ? 'Paid to every heir, in these shares' : `${plan.heirs.length} ${plan.heirs.length === 1 ? 'heir shares' : 'heirs share'} this plan`}</p>
      <p className="hb-cap-note">Point at a petal or a name to see a share.</p>
    </>
  );

  return (
    <section className="pn-card pn-heirs" aria-labelledby="heirs-title">
      <div className="pn-card-head">
        <h2 id="heirs-title">{distributed ? 'Heir allocations' : 'Heirs and shares'}</h2>
        <span className="muted">{plan.heirs.length} {plan.heirs.length === 1 ? 'heir' : 'heirs'}</span>
      </div>
      <HeirBloom
        heirs={plan.heirs.map((heir, index) => ({ name: names[index], share: Number(heir.share), percent: `${sharePercent(heir.share, total)}%` }))}
        active={active}
        settled={distributed}
        onActive={setActive}
        onSelect={(index) => navigate(heirPath(plan.id, plan.heirs[index].address))}
        caption={caption}
      />

      {total > 0n && (
        <div className="pn-split-bar" role="img" aria-label="Proportional estate split across heirs">
          {plan.heirs.map((heir, index) => {
            const pct = Number((heir.share * 10_000n) / total) / 100;
            const isActive = active === index;
            const isDimmed = active !== null && !isActive;
            return (
              <span
                key={heir.address}
                className={`pn-split-bar__seg${isActive ? ' is-active' : ''}${isDimmed ? ' is-dim' : ''}`}
                style={{ flexGrow: Math.max(1, pct), background: heirColor(index) }}
                onPointerEnter={() => setActive(index)}
                onPointerLeave={() => setActive(null)}
              />
            );
          })}
        </div>
      )}

      {plan.bequest && (
        <div className="pn-bequest">
          <p><strong>Bequest</strong> <span className="num">{plan.bequest.share === MAX_BEQUEST_SHARE ? '⅓' : `${sharePercent(plan.bequest.share, WAD)}%`}</span></p>
          <p className="pn-note">Paid before the heirs split the rest.</p>
          <Link to={heirPath(plan.id, plan.bequest.recipient)} className="pn-external mono"
            title={plan.bequest.recipient} aria-label="Open bequest recipient view">
            {shortAddress(plan.bequest.recipient)} <ChevronRight size={16} aria-hidden />
          </Link>
          {distributed && (
            <div className="pn-heir__chips">
              {plan.vaults.map((vault) => {
                const paid = vaultBequestPayment(plan, vault);
                if (!vault.state || vault.state !== 'paid') return null;
                return (
                  <span
                    key={vault.chain}
                    className="pn-heir-chip"
                    title={paid.amount !== null ? `${networks[vault.chain].label}: ${formatEther(paid.amount)} ETH` : networks[vault.chain].label}
                  >
                    <ChainGlyph chain={vault.chain} size={13} />
                    <span className="num">{paid.amount !== null ? formatEth(paid.amount) : 'Allocated'}</span>
                    {paid.deferred && <span className="pn-heir-chip__tag">Deferred</span>}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ul className="pn-rows">
        {plan.heirs.map((heir, index) => {
          const known = knownHeirName(plan, heir);
          const name = known ?? shortAddress(heir.address);
          const path = heirPath(plan.id, heir.address);
          return (
            <li key={heir.address} className={`pn-heir${distributed ? ' pn-heir--settled' : ''}`}>
              <Link
                to={path}
                className={`pn-heir__link${active === index ? ' is-active' : ''}`}
                aria-label={`Open heir view for ${name}`}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                onMouseEnter={() => setActive(index)}
                onMouseLeave={() => setActive(null)}
              >
                <span className="pn-dot" style={{ background: heirColor(index) }} aria-hidden />
                <span className="pn-heir__who">
                  <strong className={known ? undefined : 'mono'} title={known ? undefined : heir.address}>{name}</strong>
                  {known && <span className="mono muted" title={heir.address}>{shortAddress(heir.address)}</span>}
                  {distributed && plan.vaults.length > 0 && (
                    <span className="pn-heir__chips"><PaymentChips plan={plan} heir={heir} index={index} /></span>
                  )}
                </span>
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
