import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Activity, ArrowLeft, ArrowUpRight, Check, ChevronRight, Clock3, FlaskConical, Hand, Link2, Radio, RotateCcw, Shield, Users } from 'lucide-react';
import { useConnection } from 'wagmi';
import { isAddressEqual, type Hash } from 'viem';
import { Button } from '../../components/Button';
import { actionAvailable } from '../../lib/pusaka/actions';
import { readPlanMonitoring, transactionError } from '../../lib/pusaka/adapter';
import { addressUrl } from '../../lib/pusaka/chains';
import { changeDemo, resetExample } from '../../lib/pusaka/demo';
import { proofOfLifeNote } from '../../lib/pusaka/loops';
import { inactivityDeadline, reviewDeadline } from '../../lib/pusaka/math';
import type { Plan, PlanAction, SatelliteWithdrawal, VaultNetwork } from '../../lib/pusaka/types';
import { pendingAction } from '../../lib/pusaka/useTransaction';
import { ActionSheet, type SavedAction } from './ActionSheet';
import { ActionResult, AddressLabel, Disclosure } from './bits';
import { CountdownRing } from './CountdownRing';
import { HeirList } from './HeirList';
import { LoopTimeline } from './LoopTimeline';
import { statusLabel } from './planLabels';
import { SharePanel } from './SharePanel';
import { countdown, formatDateTime } from './time';
import { useTimeline, type usePlan } from './usePlan';
import { VaultList } from './VaultList';

function Clock({ plan, now, onCheckIn, onFinalize }: { plan: Plan; now: number; onCheckIn?: () => void; onFinalize?: () => void }) {
  const reviewing = plan.status === 'review';
  const running = plan.status === 'active' || reviewing;
  const deadline = reviewing ? reviewDeadline(plan) : inactivityDeadline(plan);
  const period = reviewing ? plan.reviewPeriod : plan.waitingPeriod;
  const left = deadline === null ? 0 : Math.max(0, deadline - now);
  const monitor = useQuery({
    queryKey: ['monitor', plan.id], queryFn: () => readPlanMonitoring(plan),
    enabled: !plan.demo && running, refetchInterval: 20_000, retry: false,
  });
  const detail = reviewing ? plan.claimReason === 'contacts' ? 'Two trusted contacts confirmed the claim.' : 'The plan opened a claim after the waiting time ended.'
    : plan.status === 'active' ? 'Your activity starts a new waiting period.'
      : plan.status === 'distributed' ? 'Base Sepolia finished allocating the estate.'
        : plan.status === 'closed' ? 'The owner closed this plan.' : 'Refresh the plan to check its status.';

  return (
    <section className="pn-card pn-clock" aria-labelledby="plan-state">
      <div className="pn-card-head">
        <h2 id="plan-state">{reviewing ? 'Review period' : plan.status === 'active' ? 'Waiting period' : 'Plan status'}</h2>
        <span className="pn-status" data-status={plan.status}>{statusLabel(plan)}</span>
      </div>
      <div className="pn-clock__body">
        <CountdownRing status={plan.status} secondsLeft={left} periodSeconds={period} settled={plan.vaults.every((vault) => vault.state === 'paid')} />
        <div className="pn-clock__detail">
          <p>{detail}</p>
          {running && deadline !== null && (
            <p className="pn-note">{left > 0 ? 'Ends ' + formatDateTime(deadline * 1000) : reviewing ? 'Reactive is awaiting a payout tick.' : 'Reactive is awaiting a claim tick.'}</p>
          )}
          {onCheckIn && <Button type="button" icon={reviewing ? <Shield /> : <Hand />} onClick={onCheckIn}>{reviewing ? 'Stop claim' : 'Check in'}</Button>}
          {onFinalize && <Button type="button" variant="secondary" onClick={onFinalize}>Finalize payout</Button>}
        </div>
      </div>
      {!plan.demo && running && (monitor.data || monitor.isError) && (
        <div className="pn-monitor">
          <Radio size={15} aria-hidden />
          {monitor.data ? <a className="pn-external" href={addressUrl('lasna', monitor.data.router)} target="_blank" rel="noreferrer">
            {monitor.data.watching ? 'Watched on Reactive Lasna' : 'Awaiting registration on Lasna'}<ArrowUpRight size={14} aria-hidden />
          </a> : <span>Reactive monitoring status unavailable</span>}
        </div>
      )}
      <Disclosure summary="Timing and proof of life">
        <dl className="pn-stats">
          <div><dt>Last proof of life</dt><dd>{plan.lastAlive ? formatDateTime(plan.lastAlive * 1000) : 'Unavailable'}</dd></div>
          <div><dt>Waiting time</dt><dd>{countdown(plan.waitingPeriod).phrase}</dd></div>
          <div><dt>Review period</dt><dd>{countdown(plan.reviewPeriod).phrase}</dd></div>
        </dl>
        <p className="pn-note">{proofOfLifeNote}</p>
      </Disclosure>
    </section>
  );
}

const withdrawalKey = (plan: Plan) => 'pusaka-withdrawal:' + plan.id.toLowerCase();

function storedWithdrawal(plan: Plan): SatelliteWithdrawal | null {
  try {
    const value = sessionStorage.getItem(withdrawalKey(plan));
    const [nonce, hash] = value?.split(':') ?? [];
    return nonce && /^\d+$/.test(nonce) && /^0x[\da-f]{64}$/i.test(hash) ? { nonce: BigInt(nonce), hash: hash as Hash } : null;
  } catch { return null; }
}

interface Submitted {
  action: PlanAction;
  network: VaultNetwork;
  label: string;
}

function submittedActions(plan: Plan) {
  if (plan.demo) return [];
  const actions: Submitted[] = [
    { action: 'checkIn', network: 'base', label: 'Check-in' },
    { action: 'confirmClaim', network: 'base', label: 'Contact confirmation' },
    { action: 'cancelPlan', network: 'base', label: 'Plan closure' },
    { action: 'finalizePayout', network: 'base', label: 'Base payout' },
  ];
  for (const { chain } of plan.vaults) {
    const label = chain === 'base' ? 'Base' : 'Unichain';
    actions.push(
      { action: { chain, kind: 'deposit' }, network: chain, label: label + ' deposit' },
      { action: { chain, kind: 'fees' }, network: chain, label: label + ' fee funding' },
      { action: { chain, kind: 'withdraw' }, network: chain, label: label + ' withdrawal' },
    );
    if (chain === 'unichain') actions.push({ action: { chain, kind: 'withdraw' }, network: 'base', label: 'Unichain withdrawal authorization' });
  }
  return actions.filter(({ action, network }) => pendingAction(plan, action, network));
}

export function PlanView({ plan, view }: { plan: Plan; view: ReturnType<typeof usePlan> }) {
  const { address } = useConnection();
  const [dialog, setDialog] = useState<{ action: PlanAction; resumeOn?: VaultNetwork; open: boolean; version: number } | null>(null);
  const [share, setShare] = useState(false);
  const [message, setMessage] = useState<SavedAction | null>(null);
  const [withdrawal, setWithdrawal] = useState(() => storedWithdrawal(plan));
  const [demoIssue, setDemoIssue] = useState<string | null>(null);
  const timeline = useTimeline(plan);
  const owner = plan.demo || (!!address && isAddressEqual(address, plan.owner));
  const witness = !!address && plan.witnesses.some((contact) => isAddressEqual(address, contact.address) && contact.confirmed !== true);
  const canManage = owner || !address;
  const canCheckIn = canManage && actionAvailable(plan, 'checkIn', view.now);
  const canFinalize = actionAvailable(plan, 'finalizePayout', view.now);
  const canConfirm = (plan.demo || witness || !address) && plan.status === 'active';
  const pending = submittedActions(plan);

  function closeDialog() { setDialog((previous) => previous && { ...previous, open: false }); }
  function openAction(action: PlanAction, resumeOn?: VaultNetwork) {
    setMessage(null);
    setDialog((previous) => ({ action, resumeOn, open: true, version: (previous?.version ?? 0) + 1 }));
  }
  function refresh() {
    view.refresh();
    if (!plan.demo) void timeline.refetch();
  }
  function showSaved(result: SavedAction) {
    if (result.withdrawal) {
      setWithdrawal(result.withdrawal);
      try { sessionStorage.setItem(withdrawalKey(plan), result.withdrawal.nonce + ':' + result.withdrawal.hash); }
      catch { /* The request remains visible while this plan is open. */ }
    }
    setMessage(result);
    closeDialog();
    refresh();
  }
  function runDemo(operation: 'advance' | 'transfer' | 'reset') {
    setDemoIssue(null);
    setMessage(null);
    try {
      if (operation === 'reset') resetExample();
      else changeDemo(plan.id, operation);
    } catch (error) { setDemoIssue(transactionError(error)); }
    refresh();
  }

  return (
    <div className="pn enter">
      <Link to={plan.demo ? '/demo' : '/plan'} className="pn-back"><ArrowLeft size={16} aria-hidden /> {plan.demo ? 'Guided demo' : 'Find a plan'}</Link>
      <header className="pn-title">
        <div>
          <h1>{plan.demo ? 'Example plan' : owner ? 'Your inheritance plan' : 'Inheritance plan'}</h1>
          <p className="pn-note">Base Sepolia{plan.vaults.length > 1 && ' · Unichain Sepolia'}</p>
        </div>
        <Button type="button" variant="secondary" icon={<Link2 />} onClick={() => setShare(true)}>Share plan</Button>
      </header>
      {plan.demo && (
        <aside className="pn-demo" aria-label="Demo controls">
          <p><FlaskConical size={19} aria-hidden /><span><strong>Interactive demo</strong><span>Balance and events are simulated.</span></span></p>
          <div className="pn-actions">
            {view.simulated?.next != null && <Button type="button" icon={<ChevronRight />} onClick={() => runDemo('advance')}>Advance to next event</Button>}
            {canCheckIn && <Button type="button" variant="secondary" icon={<Activity />} onClick={() => runDemo('transfer')}>Simulate token transfer</Button>}
            {plan.id === 'demo' && <Button type="button" variant="ghost" icon={<RotateCcw />} onClick={() => runDemo('reset')}>Reset demo</Button>}
          </div>
          {demoIssue && <p className="pn-error" role="alert">{demoIssue}</p>}
        </aside>
      )}
      {view.issue && <p className="pn-error" role="status">Couldn’t refresh the plan. Showing the last available status.</p>}
      {message && <ActionResult message={message} />}
      {pending.length > 0 && <div className="pn-submitted" aria-label="Submitted transactions">
        {pending.map(({ action, network, label }) => <Button key={label} type="button" variant="secondary" icon={<Clock3 />}
          onClick={() => openAction(action, network)}>Check confirmation for {label.toLowerCase()}</Button>)}
      </div>}
      <div className="pn-columns">
        <Clock plan={plan} now={view.now} onCheckIn={canCheckIn ? () => openAction('checkIn') : undefined}
          onFinalize={canFinalize ? () => openAction('finalizePayout') : undefined} />
        <HeirList plan={plan} />
      </div>
      <div className="pn-columns">
        <VaultList plan={plan} now={view.now} canManage={canManage} withdrawal={withdrawal} onAction={openAction} />
        <section className="pn-card pn-contacts" aria-labelledby="contacts-title">
          <div className="pn-card-head"><h2 id="contacts-title">Trusted contacts</h2><Users size={20} aria-hidden /></div>
          <p className="pn-note">{plan.witnessCount} of 2 confirmations needed to open a claim.</p>
          <ul className="pn-rows">
            {plan.witnesses.map((contact, index) => (
              <li key={contact.address} className="pn-contact">
                <div><strong>Contact {index + 1}</strong><AddressLabel address={contact.address} chain="base" demo={plan.demo} label={'Copy contact ' + (index + 1) + ' address'} /></div>
                <span className={contact.confirmed ? 'pn-confirmed' : 'muted'}>
                  {contact.confirmed ? <><Check size={14} aria-hidden /> Confirmed</> : contact.confirmed === null ? 'History unavailable' : 'Awaiting confirmation'}
                </span>
              </li>
            ))}
          </ul>
          {canConfirm && <Button type="button" variant="secondary" onClick={() => openAction('confirmClaim')}>{plan.demo ? 'Simulate contact confirmation' : 'Confirm as a contact'}</Button>}
        </section>
      </div>
      <LoopTimeline traces={view.simulated?.traces ?? timeline.data?.traces ?? []} demo={plan.demo}
        loading={!plan.demo && timeline.isPending} incomplete={!!timeline.data?.incomplete || timeline.isError} retry={() => { void timeline.refetch(); }} />
      <footer className="pn-footer">
        <div><p className="pn-note">Plan owner</p><AddressLabel address={plan.owner} chain="base" demo={plan.demo} label="Copy owner address" /></div>
        {canManage && plan.status === 'active' && <Button type="button" variant="ghost" className="pn-close-plan" onClick={() => openAction('cancelPlan')}>Close plan</Button>}
      </footer>
      {dialog && <ActionSheet key={dialog.version} open={dialog.open} plan={plan} now={view.now} action={dialog.action} resumeOn={dialog.resumeOn}
        onClose={closeDialog} onSaved={showSaved} />}
      <SharePanel open={share} onClose={() => setShare(false)} plan={plan} now={view.now} owner={owner} />
    </div>
  );
}
