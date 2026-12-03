import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Gift, Link2 } from 'lucide-react';
import { isAddressEqual, type Address } from 'viem';
import { Button, ButtonLink } from '../../components/Button';
import { ChainBadge } from '../../components/ChainMark';
import { CopyButton } from '../../components/CopyButton';
import { StateMessage } from '../../components/StateMessage';
import { formatEth, heirColor, sharePercent } from '../../lib/format';
import { addressFrom, addressUrl, networks } from '../../lib/pusaka/chains';
import { availableShares, bequestAmount, MAX_BEQUEST_SHARE, WAD } from '../../lib/pusaka/math';
import { planPath } from '../../lib/pusaka/paths';
import type { Plan, VaultNetwork } from '../../lib/pusaka/types';
import { pendingAction } from '../../lib/pusaka/useTransaction';
import { Logo } from '../../components/Logo';
import { ActionSheet, type SavedAction } from './ActionSheet';
import { ActionResult, TxLink } from './bits';
import { knownHeirName, payoutTiming, statusLabel } from './planLabels';
import { PlanMessage } from './PlanMessage';
import { SharePanel } from './SharePanel';
import { usePlan } from './usePlan';
import './plan.css';

export function HeirScreen() {
  const { id = '', recipient } = useParams();
  const view = usePlan(id);
  const { plan } = view;
  if (!plan) return <PlanMessage view={view} />;
  const address = addressFrom(recipient);
  const index = address ? plan.heirs.findIndex((heir) => isAddressEqual(heir.address, address)) : -1;
  const bequest = address && plan.bequest && isAddressEqual(address, plan.bequest.recipient) ? plan.bequest : undefined;
  if (!address || (!bequest && index < 0)) {
    return <StateMessage icon={<Gift />} title="Heir not found" text="This receiving address does not appear in the plan. Check the link you received."
      actions={<ButtonLink to={planPath(plan.id)}>Open the plan</ButtonLink>} />;
  }
  return <HeirDetail key={plan.id + ':' + address} plan={plan} recipient={address} index={index} bequest={bequest?.share}
    now={view.now} refresh={view.refresh} />;
}

function HeirDetail({ plan, recipient, index, bequest, now, refresh }: {
  plan: Plan; recipient: Address; index: number; bequest?: bigint; now: number; refresh(): void;
}) {
  const [recovery, setRecovery] = useState<{ chain: VaultNetwork; open: boolean; revision: number } | null>(null);
  const [message, setMessage] = useState<SavedAction | null>(null);
  const [share, setShare] = useState(false);
  const heir = plan.heirs[index];
  const name = heir ? knownHeirName(plan, heir) : undefined;
  const shareLabel = bequest === MAX_BEQUEST_SHARE ? '⅓' : `${bequest !== undefined ? sharePercent(bequest, WAD)
    : sharePercent(heir.share, plan.heirs.reduce((sum, item) => sum + item.share, 0n))}%`;
  function estimate(balance: bigint) {
    return bequest !== undefined ? bequestAmount(balance, bequest) : availableShares(balance, plan.heirs, plan.bequest?.share)[index];
  }

  function onClose() { setRecovery((previous) => previous && { ...previous, open: false }); }
  function onSaved(result: SavedAction) { setMessage(result); onClose(); refresh(); }
  function openRecovery(chain: VaultNetwork) {
    setMessage(null);
    setRecovery((previous) => ({ chain, open: true, revision: (previous?.revision ?? 0) + 1 }));
  }

  return (
    <div className="pn pn--heir enter">
      <Link to={planPath(plan.id)} className="pn-back"><ArrowLeft size={16} aria-hidden /> View full plan</Link>
      <section className="pn-card pn-heir-summary" aria-labelledby="heir-title">
        <div className="pn-card-head">
          <span className="pn-heir-hero-icon"><Logo size={38} petalColors={bequest !== undefined ? ['var(--gold)'] : [heirColor(index)]} bloom="once" /></span>
          <span className="pn-status" data-status={plan.status}>{statusLabel(plan)}</span>
        </div>
        <div className="pn-heir-summary__main">
          <h1 id="heir-title">{bequest !== undefined ? 'Your bequest' : name ? name + '’s inheritance' : 'Your inheritance'}</h1>
          <p className="pn-share-value num">{shareLabel}</p>
          <p className="pn-note">{bequest !== undefined ? 'Your bequest is allocated before the heirs receive their shares.'
            : plan.bequest ? 'Your share of the estate remaining after the bequest.' : 'Your share on each funded chain.'}
            {' '}Payouts go directly to your receiving address.</p>
        </div>
        <div className="pn-recipient">
          <div><span className="pn-note">Receiving address</span><span className="mono">{recipient}</span></div>
          <CopyButton size="sm" value={recipient} label="Copy receiving address" />
        </div>
      </section>
      {plan.demo && <p className="pn-note">Demo mode. Balances and payouts are simulated.</p>}
      {message && <ActionResult message={message} />}
      <section className="pn-card" aria-labelledby="payout-title">
        <div className="pn-card-head"><h2 id="payout-title">Your payout by chain</h2></div>
        <ul className="pn-rows pn-heir-chains">
          {plan.vaults.map((vault) => {
            const payment = vault.payments?.[recipient.toLowerCase()];
            const amount = plan.status === 'closed' || vault.state === 'unknown' ? null : vault.state === 'paid'
              ? plan.demo && vault.paid !== null ? estimate(vault.paid) : vault.payments ? payment?.amount ?? 0n : null
              : vault.balance === null ? null : estimate(vault.balance);
            const timing = payment?.deferred ? 'Automatic transfer deferred' : payoutTiming(plan, vault, now);
            const hasPending = pendingAction(plan, { kind: 'recover', chain: vault.chain }, vault.chain, recipient);
            return (
              <li key={vault.chain}>
                <div className="pn-heir-chain-head">
                  <ChainBadge chain={vault.chain} size="md" />
                  <div>
                    <strong>{networks[vault.chain].label}</strong>
                    <p className="pn-note">{timing}</p>
                    {vault.payoutHash ? <TxLink network={vault.chain} hash={vault.payoutHash}>View payout</TxLink>
                      : !plan.demo && <a className="pn-external" href={addressUrl(vault.chain, vault.address)} target="_blank" rel="noreferrer">View vault <ArrowUpRight size={14} aria-hidden /></a>}
                  </div>
                </div>
                <div className="pn-heir-chain-amount">
                  <strong className="num">{amount == null ? '—' : formatEth(amount)}</strong>
                  <span className="pn-note">{amount == null ? 'Amount unavailable' : payment?.deferred ? 'Reserved for you' : vault.state === 'paid' ? 'Received' : 'Estimated share'}</span>
                </div>
                {(payment?.deferred || hasPending) && (
                  <div className="pn-deferred">
                    {!hasPending && <p className="pn-note">Connect the receiving wallet to withdraw the reserved ETH to an address that can accept it.</p>}
                    <Button type="button" variant="secondary" onClick={() => openRecovery(vault.chain)}>{hasPending ? 'Check withdrawal confirmation' : 'Withdraw deferred ETH'}</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <Button type="button" variant="secondary" icon={<Link2 />} className="pn-fit" onClick={() => setShare(true)}>Share this link</Button>
      <SharePanel open={share} onClose={() => setShare(false)} plan={plan} now={now} selectedRecipient={recipient} />
      {recovery && <ActionSheet key={recovery.revision} open={recovery.open} plan={plan} now={now} action={{ kind: 'recover', chain: recovery.chain }}
        payoutRecipient={recipient} onClose={onClose} onSaved={onSaved} />}
    </div>
  );
}
