import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Activity, ArrowUpRight, Clock3, Hand, Link2, ShieldCheck, Wallet } from 'lucide-react';
import { useConnection } from 'wagmi';
import { isAddressEqual, type Address, type Hash } from 'viem';
import { Button, ButtonLink } from '../../components/Button';
import { CopyButton } from '../../components/CopyButton';
import { Logo } from '../../components/Logo';
import { QrCode } from '../../components/QrCode';
import { Sheet } from '../../components/Sheet';
import { StateMessage } from '../../components/StateMessage';
import { formatEth, shortAddress } from '../../lib/format';
import { transactionError } from '../../lib/pusaka/adapter';
import { addressUrl, networks, transactionUrl } from '../../lib/pusaka/chains';
import { changeDemo, resetExample } from '../../lib/pusaka/demo';
import { proofOfLifeNote } from '../../lib/pusaka/loops';
import { reviewDeadline } from '../../lib/pusaka/math';
import { planPath } from '../../lib/pusaka/paths';
import type { Plan, VaultNetwork } from '../../lib/pusaka/types';
import { ActionSheet, type Action } from './ActionSheet';
import { CountdownRing } from './CountdownRing';
import { HeirList } from './HeirList';
import { LoopTimeline } from './LoopTimeline';
import { STATUS_LABEL } from './planLabels';
import { countdown, formatDateTime } from './time';
import { usePlan, useTimeline } from './usePlan';
import './plan.css';

type View = ReturnType<typeof usePlan>;
type Toast = { label: string; network: VaultNetwork; hash?: Hash };

export function PlanScreen() {
  const { id = '' } = useParams();
  const view = usePlan(id);
  useEffect(() => { document.title = 'Your inheritance plan · Pusaka'; }, []);
  if (!view.plan) return <PlanUnavailable view={view} />;
  return <PlanDetail key={id} plan={view.plan} view={view} />;
}

export function PlanUnavailable({ view }: { view: View }) {
  if (view.loading) {
    return <StateMessage icon={<Logo size={36} bloom="loop" />} title="Loading your plan" text={<span role="status">Reading Base Sepolia…</span>} />;
  }
  return <StateMessage icon={<Clock3 />} title="Plan unavailable" text={view.issue ?? 'Check the plan link and try again.'}
    actions={<><ButtonLink to="/plan">Find a plan</ButtonLink><ButtonLink to="/plan/demo" variant="secondary">Open the demo</ButtonLink></>} />;
}

function Clock({ plan, now }: { plan: Plan; now: number }) {
  const underReview = plan.status === 'review';
  const deadline = underReview ? reviewDeadline(plan) : plan.lastAlive + plan.waitingPeriod;
  const period = underReview ? plan.reviewPeriod : plan.waitingPeriod;
  const inProgress = plan.status === 'active' || underReview;
  const left = deadline === null ? 0 : Math.max(0, deadline - now);
  return (
    <>
      <CountdownRing status={plan.status} secondsLeft={left} periodSeconds={period} />
      {inProgress && (
        <div className="pn-clock__detail">
          <strong>{underReview ? 'Review period' : 'Waiting time'}</strong>
          <p className="pn-note">
            {deadline === null ? 'Review deadline unavailable.' : left > 0 ? `Ends ${formatDateTime(deadline * 1000)}.`
              : underReview ? 'Waiting for a scheduled payout callback.' : 'Waiting for a scheduled claim callback.'}
          </p>
        </div>
      )}
    </>
  );
}

function AddressLabel({ address, chain, demo, label }: { address: Address; chain: VaultNetwork; demo: boolean; label: string }) {
  return (
    <div className="pn-address">
      {demo ? <span className="mono" title={address}>{shortAddress(address)}</span> : (
        <a className="pn-external mono" href={addressUrl(chain, address)} title={address} target="_blank" rel="noreferrer">
          {shortAddress(address)}<ArrowUpRight size={14} aria-hidden />
        </a>
      )}
      <CopyButton size="sm" value={address} label={label} />
    </div>
  );
}

function PlanDetail({ plan, view }: { plan: Plan; view: View }) {
  const { address } = useConnection();
  const [dialog, setDialog] = useState<{ action: Action; open: boolean; version: number } | null>(null);
  const [share, setShare] = useState(false);
  const [message, setMessage] = useState<Toast | null>(null);
  const [demoIssue, setDemoIssue] = useState<string | null>(null);
  const timeline = useTimeline(plan);
  const owner = plan.demo || (!!address && isAddressEqual(address, plan.owner));
  const witness = !!address && plan.witnesses.some((contact) => isAddressEqual(address, contact.address) && !contact.confirmed);
  const reviewEnd = reviewDeadline(plan);
  const canCheckIn = (plan.status === 'active' || (plan.status === 'review' && reviewEnd !== null && reviewEnd > view.now)) && (owner || !address);
  const canFund = plan.status === 'active' && (owner || !address);
  const confirmed = plan.witnessCount;
  const planLink = new URL(planPath(plan.id), window.location.origin).href;

  function closeDialog() { setDialog((current) => current && { ...current, open: false }); }
  function openAction(action: Action) {
    setMessage(null);
    setDialog((current) => ({ action, open: true, version: (current?.version ?? 0) + 1 }));
  }
  function refresh() {
    view.refresh();
    if (!plan.demo) void timeline.refetch();
  }
  function showSaved(label: string, network: VaultNetwork, hash?: Hash) {
    setMessage({ label, network, hash });
    closeDialog();
    refresh();
  }
  function runDemo(operation: 'advance' | 'transfer' | 'reset') {
    setDemoIssue(null);
    try {
      if (operation === 'reset') {
        setMessage(null);
        resetExample();
      } else changeDemo(plan.id, operation);
    } catch (error) {
      setDemoIssue(transactionError(error));
    }
    refresh();
  }

  return (
    <div className="pn enter">
      <header className="pn-title">
        <div>
          <h1>{plan.demo ? 'Demo inheritance plan' : 'Inheritance plan'}</h1>
          <p className="pn-note">Home vault on Base Sepolia{plan.vaults.length > 1 && ' · Linked vault on Unichain Sepolia'}</p>
        </div>
        <Button type="button" variant="secondary" icon={<Link2 />} onClick={() => setShare(true)}>Share plan</Button>
      </header>
      {plan.demo && (
        <aside className="pn-demo" aria-label="Demo controls">
          <p><strong>Demo mode</strong> <span>Events and balances are simulated.</span></p>
          <div className="pn-actions">
            {canCheckIn && (
              <Button type="button" variant="secondary" icon={<Activity />} onClick={() => runDemo('transfer')}>Simulate token transfer</Button>
            )}
            {view.simulated?.next != null && <Button type="button" onClick={() => runDemo('advance')}>Advance to next event</Button>}
            {plan.id === 'demo' && <Button type="button" variant="ghost" onClick={() => runDemo('reset')}>Reset demo</Button>}
          </div>
          {demoIssue && <p className="pn-error" role="alert">{demoIssue}</p>}
        </aside>
      )}
      {view.issue && <p className="pn-error" role="status">Couldn’t refresh the plan. {view.issue}</p>}
      {message && (
        <p className="pn-success" role="status">{message.label}
          {message.hash && <a className="pn-external" href={transactionUrl(message.network, message.hash)} target="_blank" rel="noreferrer">View transaction <ArrowUpRight size={14} /></a>}
        </p>
      )}
      <div className="pn-columns">
        <section className="pn-card pn-clock" aria-labelledby="plan-state">
          <div className="pn-card-head">
            <h2 id="plan-state">Plan status</h2>
            <span className="pn-status" data-status={plan.status}>{STATUS_LABEL[plan.status]}</span>
          </div>
          <Clock plan={plan} now={view.now} />
          <dl className="pn-stats">
            <div><dt>Last proof of life</dt><dd>{plan.lastAlive ? formatDateTime(plan.lastAlive * 1000) : 'Unavailable'}</dd></div>
            <div><dt>Waiting time</dt><dd>{countdown(plan.waitingPeriod).phrase}</dd></div>
            <div><dt>Review period</dt><dd>{countdown(plan.reviewPeriod).phrase}</dd></div>
            <div><dt>Owner</dt><dd><AddressLabel address={plan.owner} chain="base" demo={plan.demo} label="Copy owner address" /></dd></div>
          </dl>
          {canCheckIn && (
            <div className="pn-actions">
              <Button type="button" icon={<Hand />} onClick={() => openAction('checkIn')}>Check in</Button>
              {plan.status === 'review' && <Button type="button" variant="secondary" icon={<ShieldCheck />} onClick={() => openAction('cancelClaim')}>Stop claim</Button>}
            </div>
          )}
          <p className="pn-note">{proofOfLifeNote}</p>
        </section>
        <div className="pn-stack">
          <section className="pn-card" aria-labelledby="vaults-title">
            <div className="pn-card-head"><h2 id="vaults-title">Plan vaults</h2><Wallet size={18} aria-hidden /></div>
            <ul className="pn-rows">
              {plan.vaults.map((vault) => (
                <li key={vault.chain} className="pn-vault">
                  <div>
                    <strong>{networks[vault.chain].label}</strong>
                    <p className="pn-note">{vault.paidOut ? vault.paid === null ? 'Payout processed' : `${formatEth(vault.paid)} allocated`
                      : vault.balance === null ? 'Balance unavailable' : formatEth(vault.balance)}</p>
                    <AddressLabel address={vault.address} chain={vault.chain} demo={plan.demo} label={`Copy ${networks[vault.chain].label} vault address`} />
                  </div>
                  <div className="pn-actions">
                    {canFund && <Button type="button" variant="secondary" onClick={() => openAction({ fund: vault.chain })}>Fund vault</Button>}
                    {!plan.demo && (owner || !address) && !vault.paidOut
                      && (plan.status === 'active' || plan.status === 'review' || (plan.status === 'distributed' && vault.chain === 'unichain'))
                      && <Button type="button" variant="ghost" onClick={() => openAction({ fund: vault.chain, fees: true })}>Fund callback fees</Button>}
                  </div>
                </li>
              ))}
            </ul>
            {!plan.demo && <p className="pn-note">Reactive callbacks use a separate ETH reserve for each vault.</p>}
          </section>
          <section className="pn-card" aria-labelledby="contacts-title">
            <div className="pn-card-head"><h2 id="contacts-title">Trusted contacts</h2><span className="muted">{confirmed} of 2 needed</span></div>
            <ul className="pn-rows">
              {plan.witnesses.map((contact, index) => (
                <li key={contact.address} className="pn-contact">
                  <div><strong>Contact {index + 1}</strong><AddressLabel address={contact.address} chain="base" demo={plan.demo}
                    label={`Copy contact ${index + 1} address`} /></div>
                  <span className={contact.confirmed ? 'pn-confirmed' : 'muted'}>
                    {contact.confirmed ? 'Confirmed' : contact.confirmed === null ? 'Confirmation unavailable' : 'Awaiting confirmation'}
                  </span>
                </li>
              ))}
            </ul>
            {plan.status === 'active' && (plan.demo || witness || !address) && (
              <Button type="button" variant="secondary" onClick={() => openAction('confirmClaim')}>{plan.demo ? 'Simulate contact confirmation' : 'Confirm as a contact'}</Button>
            )}
          </section>
        </div>
      </div>
      <HeirList plan={plan} />
      <LoopTimeline traces={view.simulated?.traces ?? timeline.data?.traces ?? []} demo={plan.demo}
        loading={!plan.demo && timeline.isPending} incomplete={!!timeline.data?.incomplete || timeline.isError}
        retry={() => { void timeline.refetch(); }} />
      {dialog && <ActionSheet key={dialog.version} open={dialog.open} plan={plan} now={view.now} action={dialog.action} onClose={closeDialog} onSaved={showSaved} />}
      <Sheet open={share} onClose={() => setShare(false)} title="Share this plan" size="sm">
        <div className="pn-share">
          <QrCode value={planLink} label="QR code for the plan link" copyValue={planLink} />
          <div className="pn-share__link"><span className="mono">{planLink}</span><CopyButton value={planLink} label="Copy plan link" /></div>
          <p className="pn-note">{plan.demo && plan.id !== 'demo' ? 'This custom demo lives in this browser.' : 'Use the heir list to copy an individual recipient’s link.'}</p>
        </div>
      </Sheet>
    </div>
  );
}
