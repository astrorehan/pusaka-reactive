import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Gift } from 'lucide-react';
import { isAddressEqual } from 'viem';
import { ButtonLink } from '../../components/Button';
import { CopyButton } from '../../components/CopyButton';
import { StateMessage } from '../../components/StateMessage';
import { formatEth, sharePercent } from '../../lib/format';
import { addressFrom, addressUrl, networks } from '../../lib/pusaka/chains';
import { availableShares } from '../../lib/pusaka/math';
import { planPath } from '../../lib/pusaka/paths';
import { payoutTiming, STATUS_LABEL } from './planLabels';
import { PlanUnavailable } from './PlanScreen';
import { usePlan } from './usePlan';
import './plan.css';

export function HeirScreen() {
  const { id = '', recipient } = useParams();
  const view = usePlan(id);
  useEffect(() => { document.title = 'Your inheritance share · Pusaka'; }, []);
  const { plan } = view;
  if (!plan) return <PlanUnavailable view={view} />;
  const address = addressFrom(recipient);
  const index = address ? plan.heirs.findIndex((heir) => isAddressEqual(heir.address, address)) : -1;
  if (!address || index < 0) {
    return <StateMessage icon={<Gift />} title="Heir not found" text="This receiving address does not appear in the plan. Check the link you received."
      actions={<ButtonLink to={planPath(plan.id)}>Open the plan</ButtonLink>} />;
  }
  const heir = plan.heirs[index];
  const percent = sharePercent(heir.share, plan.heirs.reduce((sum, item) => sum + item.share, 0n));
  return (
    <div className="pn pn--heir enter">
      <Link to={planPath(plan.id)} className="pn-back"><ArrowLeft size={18} aria-hidden /> Back to plan</Link>
      <section className="pn-card pn-heir-summary" aria-labelledby="heir-title">
        <div className="pn-card-head">
          <span className="pn-gift" aria-hidden><Gift size={23} /></span>
          <span className="pn-status" data-status={plan.status}>{STATUS_LABEL[plan.status]}</span>
        </div>
        <h1 id="heir-title">{heir.name ? `${heir.name}’s inheritance` : 'Your inheritance'}</h1>
        <p className="pn-share-value num">{percent}%</p>
        <p className="pn-note">Your share on every funded chain. Payouts arrive automatically at the address below. You need no gas or wallet connection to receive them.</p>
        <div className="pn-recipient">
          <span className="pn-note">Receiving address</span>
          <div><span className="mono">{heir.address}</span><CopyButton size="sm" value={heir.address} label="Copy receiving address" /></div>
        </div>
      </section>
      {plan.demo && <p className="pn-note">Demo mode. All amounts and payouts are simulated.</p>}
      <section className="pn-card" aria-labelledby="payout-title">
        <div className="pn-card-head"><h2 id="payout-title">Your payout by chain</h2></div>
        <ul className="pn-rows pn-heir-chains">
          {plan.vaults.map((vault) => {
            const payment = vault.payments?.[heir.address.toLowerCase()];
            const amount = plan.status === 'closed' ? null : vault.paidOut
              ? plan.demo && vault.paid !== null ? availableShares(vault.paid, plan.heirs)[index] : vault.payments ? payment?.amount ?? 0n : null
              : vault.balance === null ? null : availableShares(vault.balance, plan.heirs, plan.bequestShare)[index];
            const timing = payment?.deferred ? 'Automatic transfer deferred' : payoutTiming(plan, vault, view.now);
            return (
              <li key={vault.chain}>
                <div>
                  <strong>{networks[vault.chain].label}</strong>
                  <p className="pn-note">{timing}</p>
                  {!plan.demo && <a className="pn-external pn-note" href={addressUrl(vault.chain, vault.address)} target="_blank" rel="noreferrer">View vault <ArrowUpRight size={14} aria-hidden /></a>}
                </div>
                <div className="pn-heir-chain-amount">
                  <strong className="num">{amount == null ? '—' : formatEth(amount)}</strong>
                  <span className="pn-note">{amount == null ? 'Amount unavailable' : payment?.deferred ? 'Reserved for you' : vault.paidOut ? 'Received' : 'Estimated share'}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
