import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Gift, Link2, ListChecks } from 'lucide-react';
import { formatEther, isAddressEqual, type Address } from 'viem';
import { Button, ButtonLink } from '../../components/Button';
import { ChainBadge } from '../../components/ChainMark';
import { CopyButton } from '../../components/CopyButton';
import { HelpLink } from '../../components/HelpLink';
import { StateMessage } from '../../components/StateMessage';
import { formatEth, formatEthShort, heirColor, sharePercent } from '../../lib/format';
import { addressFrom, addressUrl, networks } from '../../lib/pusaka/chains';
import { availableShares, bequestAmount, MAX_BEQUEST_SHARE, WAD } from '../../lib/pusaka/math';
import { planPath } from '../../lib/pusaka/paths';
import type { Plan, VaultNetwork } from '../../lib/pusaka/types';
import { pendingAction } from '../../lib/pusaka/useTransaction';
import { Logo } from '../../components/Logo';
import { ActionSheet, type SavedAction } from './ActionSheet';
import { ActionResult, TxLink } from './bits';
import { sumKnownAmounts } from './payoutMath';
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

/** One sentence on where the payout stands, for someone who has never used the app. */
function heirStatus(plan: Plan, paidAll: boolean, deferred: boolean) {
  if (deferred) return 'Part of your share couldn’t be sent automatically. It is kept for you: withdraw it below.';
  switch (plan.status) {
    case 'active':
      return 'Nothing is paid while the owner is active. If they show no sign of life for the whole waiting time, a last review period starts, and then the plan pays you by itself.';
    case 'review':
      return 'The owner has gone quiet, so the payout countdown has started. Unless the owner stops it, you are paid automatically when it ends.';
    case 'distributed':
      return paidAll ? 'Paid. Your share went straight to your wallet.' : 'The first payout is done. The rest follows automatically within minutes.';
    case 'closed':
      return 'The owner closed this plan, so nothing will be paid from it.';
    default:
      return 'The plan’s status can’t be read right now. Try again in a moment.';
  }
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
  const rows = plan.vaults.map((vault) => {
    const payment = vault.payments?.[recipient.toLowerCase()];
    const amount = plan.status === 'closed' || vault.state === 'unknown' ? null : vault.state === 'paid'
      ? plan.demo && vault.paid !== null ? estimate(vault.paid) : vault.payments ? payment?.amount ?? 0n : null
      : vault.balance === null ? null : estimate(vault.balance);
    return { vault, payment, amount: amount ?? null };
  });
  const paidAll = rows.length > 0 && rows.every(({ vault }) => vault.state === 'paid');
  const deferred = rows.some(({ payment }) => payment?.deferred);
  const total = plan.status === 'closed' ? null : sumKnownAmounts(rows.map(({ amount }) => amount));
  const whole = bequest !== undefined ? 'of each vault, as a bequest: a gift paid before the heirs’ shares'
    : plan.bequest ? 'of the plan, after the bequest (a gift paid first)' : 'of the plan';
  const funded = rows.filter(({ amount }) => amount !== null && amount > 0n).map(({ vault }) => networks[vault.chain].label);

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
          {total !== null ? (
            <>
              <p className="pn-heir-amount-label">{paidAll ? 'You received' : 'Your share today'}</p>
              <p className="pn-share-value pn-share-value--eth num" title={`${formatEther(total)} ETH`}>
                {formatEthShort(total).replace(/ ETH$/, '')}<span className="pn-share-unit">ETH</span>
              </p>
              <p className="pn-note">
                {shareLabel} {whole}.{' '}
                {plan.demo ? 'Simulated ETH.' : 'Test ETH with no real value.'}
                {!paidAll && total > 0n && ' The amount follows what the plan holds, so it can still change.'}
                {!paidAll && total === 0n && ' The plan holds no ETH yet.'}
              </p>
            </>
          ) : (
            <>
              <p className="pn-share-value num">{shareLabel}</p>
              <p className="pn-note">Your share {whole}.</p>
            </>
          )}
          <p className="pn-heir-status">{heirStatus(plan, paidAll, deferred)}</p>
        </div>
        <div className="pn-recipient">
          <div>
            <span className="pn-note">Your wallet</span>
            <span className="mono">{recipient}</span>
            <span className="pn-note">Payouts go straight here. Check that this is your address.</span>
          </div>
          <CopyButton size="sm" value={recipient} label="Copy your wallet address" />
        </div>
      </section>
      {plan.demo && <p className="pn-note">Demo: balances and payouts are simulated. No real money moves.</p>}
      {message && <ActionResult message={message} />}
      <section className="pn-card" aria-labelledby="payout-title">
        <div className="pn-card-head">
          <div>
            <h2 id="payout-title">Your share on each network</h2>
            {rows.length > 1 && <p className="pn-note">The plan keeps ETH on two networks and pays your share from each, to the same wallet.</p>}
          </div>
        </div>
        <ul className="pn-rows pn-heir-chains">
          {rows.map(({ vault, payment, amount }) => {
            const timing = payment?.deferred ? 'Automatic transfer deferred' : payoutTiming(plan, vault, now);
            const hasPending = pendingAction(plan, { kind: 'recover', chain: vault.chain }, vault.chain, recipient);
            const empty = vault.state === 'paid' && amount === 0n;
            return (
              <li key={vault.chain}>
                <div className="pn-heir-chain-head">
                  <ChainBadge chain={vault.chain} size="md" />
                  <div>
                    <strong>{networks[vault.chain].label}</strong>
                    <p className="pn-note">{empty ? 'This vault was empty, so there was nothing to pay from it.' : timing}</p>
                    {vault.payoutHash ? <TxLink network={vault.chain} hash={vault.payoutHash}>View payout</TxLink>
                      : !plan.demo && <a className="pn-external" href={addressUrl(vault.chain, vault.address)} target="_blank" rel="noreferrer">View vault <ArrowUpRight size={14} aria-hidden /></a>}
                  </div>
                </div>
                <div className="pn-heir-chain-amount">
                  <strong className="num" title={amount === null ? undefined : `${formatEther(amount)} ETH`}>{amount === null ? '—' : formatEth(amount)}</strong>
                  <span className="pn-note">{amount === null ? 'Amount unavailable' : payment?.deferred ? 'Reserved for you' : empty ? 'Nothing to pay' : vault.state === 'paid' ? 'Received' : 'Estimated share'}</span>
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
      <section className="pn-card pn-heir-next" aria-labelledby="next-title">
        <div className="pn-card-head"><h2 id="next-title">What happens next</h2><ListChecks size={20} aria-hidden /></div>
        <ul className="pn-heir-next__list">
          {paidAll
            ? <li>Your share is in your wallet. Open your wallet app, such as MetaMask or Rabby, on {funded.length ? funded.join(' and ') : 'the network above'} to see it.</li>
            : <li>You don’t need to do anything: no app, no fees, no sign-up. When the time comes, the plan sends your share to the wallet above by itself.</li>}
          {!paidAll && plan.status !== 'closed' && <li>Keep this link. It always shows your share and when it will be paid.</li>}
          {!plan.demo && <li>Pusaka runs on test networks for now, so this ETH is test money with no real value.</li>}
        </ul>
        <p className="pn-note">Technically: each vault contract sends the payout itself when Reactive Network triggers it with a callback, so heirs pay no gas.</p>
        <div className="pn-actions">
          <HelpLink topic="wallet">What is a wallet?</HelpLink>
          <HelpLink topic="claim">How the payout works</HelpLink>
        </div>
      </section>
      <Button type="button" variant="secondary" icon={<Link2 />} className="pn-fit" onClick={() => setShare(true)}>Share this link</Button>
      <SharePanel open={share} onClose={() => setShare(false)} plan={plan} now={now} selectedRecipient={recipient} />
      {recovery && <ActionSheet key={recovery.revision} open={recovery.open} plan={plan} now={now} action={{ kind: 'recover', chain: recovery.chain }}
        payoutRecipient={recipient} onClose={onClose} onSaved={onSaved} />}
    </div>
  );
}
