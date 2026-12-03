import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Activity, ArrowLeft, ArrowUpRight, Check, ChevronRight, Clock3, FlaskConical, Hand, Link2, Radio, RotateCcw, Shield, Users } from 'lucide-react';
import { useConnection } from 'wagmi';
import { formatEther, isAddressEqual, type Hash } from 'viem';
import { Button } from '../../components/Button';
import { ChainPill } from '../../components/ChainMark';
import { actionAvailable } from '../../lib/pusaka/actions';
import { readPlanMonitoring, transactionError } from '../../lib/pusaka/adapter';
import { addressUrl, networks } from '../../lib/pusaka/chains';
import { changeDemo, resetExample } from '../../lib/pusaka/demo';
import { proofOfLifeNote } from '../../lib/pusaka/loops';
import { inactivityDeadline, reviewDeadline } from '../../lib/pusaka/math';
import type { Plan, PlanAction, ReactiveHealth, ReactiveHealthState, SatelliteWithdrawal, VaultNetwork } from '../../lib/pusaka/types';
import { pendingAction } from '../../lib/pusaka/useTransaction';
import { ActionSheet, type SavedAction } from './ActionSheet';
import { ActionResult, AddressLabel, Disclosure } from './bits';
import { CountdownRing } from './CountdownRing';
import { HeirList } from './HeirList';
import { PlanTimeline } from './LoopTimeline';
import { statusLabel } from './planLabels';
import { SettlementOverview } from './SettlementOverview';
import { SharePanel } from './SharePanel';
import { countdown, formatClock, formatDateTime } from './time';
import type { usePlan } from './usePlan';
import { VaultList } from './VaultList';

const healthLabels: Record<ReactiveHealthState, string> = {
  healthy: 'Healthy',
  underfunded: 'Below fee budget',
  debt: 'Fees due',
  inactive: 'Inactive',
  unknown: 'Read unavailable',
};

function reactAmount(value: bigint | null | undefined) {
  return value == null ? 'Unavailable' : formatEther(value) + ' lREACT';
}

function ReactiveStatus({ health, checking, refreshing, onRefresh }: {
  health?: ReactiveHealth; checking: boolean; refreshing: boolean; onRefresh: () => void;
}) {
  const state = health?.state ?? 'unknown';
  const label = state === 'healthy' ? 'Watched on Reactive Lasna' : 'Reactive Lasna';
  const vaultsToFund = (['base', 'unichain'] as const).filter((chain) => {
    const funds = health?.callbacks[chain];
    return funds && (funds.debt > 0n || health?.lowFunds.includes(chain));
  });
  const lastRead = health ? new Date(health.lastReadAt) : null;
  const lasnaDebt = (health?.funds?.debt ?? 0n) > 0n;
  const cron = health?.cron === 'inactive' ? 'Inactive'
    : health?.cron && lasnaDebt ? health.cron + ' · Paused by debt' : health?.cron ?? 'Unavailable';
  return (
    <section className="pn-monitor" aria-label="Reactive execution health" aria-busy={checking}>
      <div className="pn-monitor__head">
        <Radio size={15} aria-hidden />
        {health?.router
          ? <a className="pn-external" href={addressUrl('lasna', health.router)} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={14} aria-hidden /></a>
          : <span>{label}</span>}
        <span className="pn-status" data-status={state}>{checking ? 'Checking…' : healthLabels[state]}</span>
      </div>
      {!checking && (
        <>
          <dl className="pn-stats">
            <div><dt>Plan registration</dt><dd>{health?.registered == null ? 'Unavailable' : health.registered ? 'Registered' : 'Awaiting registration'}</dd></div>
            <div><dt>Owner transfer subscriptions</dt><dd>{health?.transferSubscriptions == null ? 'Unavailable'
              : health.transferSubscriptions ? 'All active' : 'Missing or inactive'}</dd></div>
            <div><dt>Cron subscription</dt><dd>{cron}</dd></div>
            <div><dt>Contract balance</dt><dd>{reactAmount(health?.balance)}</dd></div>
            <div><dt>Lasna fee reserve</dt><dd>{reactAmount(health?.funds?.reserve)}</dd></div>
            <div><dt>Lasna fee debt</dt><dd>{reactAmount(health?.funds?.debt)}</dd></div>
            <div><dt>Estimated budget for one Lasna reaction</dt><dd>{reactAmount(health?.feeBudgets.lasna)}</dd></div>
          </dl>
          {lasnaDebt && <p>Use <strong>cover debt</strong> on the linked Reactscan contract page to clear the Lasna debt.</p>}
          {health?.lowFunds.includes('lasna') && <p>Use <strong>deposit</strong> on the linked Reactscan contract page to add lREACT to the Lasna reserve.</p>}
          {vaultsToFund.length > 0 && <p>The plan owner can use <strong>Fund fees</strong> in Plan vaults on {vaultsToFund.map((chain) => networks[chain].label).join(' and ')}.</p>}
          {health?.registered === false && <p>Refresh after Lasna processes the Base registration. If it stays pending, ask the Reactive deployer to check the registry subscription.</p>}
          {health?.registered === true && (health.cron === 'inactive' || health.transferSubscriptions === false) &&
            <p>Ask the Reactive deployer to run <code>repairSubscriptions(planAddress)</code> on Lasna, then refresh health.</p>}
          {state === 'unknown' && <p>Refresh health to retry the network checks.</p>}
          <div className="pn-monitor__head">
            {lastRead && <span>Last checked <time dateTime={lastRead.toISOString()} title={formatDateTime(lastRead.getTime())}>{formatClock(lastRead.getTime())}</time></span>}
            {state !== 'healthy' && <Button type="button" variant="ghost" loading={refreshing} onClick={onRefresh}>Refresh health</Button>}
          </div>
        </>
      )}
    </section>
  );
}

function Clock({ plan, now, onCheckIn, onFinalize, children }: { plan: Plan; now: number; onCheckIn?: () => void; onFinalize?: () => void; children?: ReactNode }) {
  const reviewing = plan.status === 'review';
  const running = plan.status === 'active' || reviewing;
  const deadline = reviewing ? reviewDeadline(plan) : inactivityDeadline(plan);
  const period = reviewing ? plan.reviewPeriod : plan.waitingPeriod;
  const left = deadline === null ? 0 : Math.max(0, deadline - now);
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
            <p className="pn-note">{left > 0 ? 'Ends ' + formatDateTime(deadline * 1000) : reviewing ? 'Review period ended.' : 'Waiting period ended.'}</p>
          )}
          {onCheckIn && <Button type="button" icon={reviewing ? <Shield /> : <Hand />} onClick={onCheckIn}>{reviewing ? 'Stop claim' : 'Check in'}</Button>}
          {onFinalize && <Button type="button" variant="secondary" onClick={onFinalize}>Finalize payout</Button>}
        </div>
      </div>
      {children}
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

function TrustedContacts({ plan, canConfirm, onConfirm }: { plan: Plan; canConfirm: boolean; onConfirm: () => void }) {
  const settled = plan.status === 'distributed';
  const closed = plan.status === 'closed';
  const finished = settled || closed;
  const byContacts = plan.claimReason === 'contacts';

  const summary = closed
    ? 'Plan closed — no contact claim was opened.'
    : settled
      ? byContacts
        ? `${plan.witnessCount} of 3 contacts confirmed and opened the claim early.`
        : 'Not used — the claim opened automatically after inactivity.'
      : `${plan.witnessCount} of 2 confirmations needed to open a claim.`;

  function contactStateLabel(confirmed: boolean | null) {
    if (confirmed) return <><Check size={14} aria-hidden /> Confirmed</>;
    if (closed) return 'Inactive';
    if (settled) return byContacts ? 'Not needed' : 'Standby';
    return confirmed === null ? 'History unavailable' : 'Awaiting confirmation';
  }

  return (
    <section className="pn-card pn-contacts" aria-labelledby="contacts-title">
      <div className="pn-card-head">
        <h2 id="contacts-title">Trusted contacts</h2>
        <div className="pn-quorum" aria-label={`${plan.witnessCount} of 3 contacts confirmed`}>
          {plan.witnesses.map((contact, idx) => (
            <span
              key={contact.address}
              className={`pn-quorum__dot${contact.confirmed ? ' is-confirmed' : finished ? ' is-idle' : ''}`}
              title={`Contact ${idx + 1}: ${contact.confirmed ? 'Confirmed' : finished ? 'Standby' : 'Awaiting'}`}
            />
          ))}
          <Users size={18} aria-hidden />
        </div>
      </div>
      <p className="pn-note">{summary}</p>
      <ul className="pn-rows">
        {plan.witnesses.map((contact, index) => (
          <li key={contact.address} className="pn-contact">
            <div>
              <strong>Contact {index + 1}</strong>
              <AddressLabel address={contact.address} chain="base" demo={plan.demo} label={'Copy contact ' + (index + 1) + ' address'} />
            </div>
            <span className={contact.confirmed ? 'pn-confirmed' : finished ? 'pn-standby-pill' : 'muted'}>
              {contactStateLabel(contact.confirmed)}
            </span>
          </li>
        ))}
      </ul>
      {canConfirm && <Button type="button" variant="secondary" onClick={onConfirm}>{plan.demo ? 'Simulate contact confirmation' : 'Confirm as a contact'}</Button>}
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
  const owner = plan.demo || (!!address && isAddressEqual(address, plan.owner));
  const witness = !!address && plan.witnesses.some((contact) => isAddressEqual(address, contact.address) && contact.confirmed !== true);
  const canManage = owner || !address;
  const canCheckIn = canManage && actionAvailable(plan, 'checkIn', view.now);
  const canFinalize = actionAvailable(plan, 'finalizePayout', view.now);
  const canConfirm = (plan.demo || witness || !address) && plan.status === 'active';
  const pending = submittedActions(plan);
  const distributed = plan.status === 'distributed';
  const showHealth = !plan.demo && (plan.status === 'active' || plan.status === 'review');
  const monitor = useQuery({
    queryKey: ['monitor', plan.id], queryFn: () => readPlanMonitoring(plan),
    enabled: showHealth, refetchInterval: 20_000, retry: false, networkMode: 'always',
  });
  const health = monitor.isError ? undefined : monitor.data;

  function closeDialog() { setDialog((previous) => previous && { ...previous, open: false }); }
  function openAction(action: PlanAction, resumeOn?: VaultNetwork) {
    setMessage(null);
    setDialog((previous) => ({ action, resumeOn, open: true, version: (previous?.version ?? 0) + 1 }));
  }
  function showSaved(result: SavedAction) {
    if (result.withdrawal) {
      setWithdrawal(result.withdrawal);
      try { sessionStorage.setItem(withdrawalKey(plan), result.withdrawal.nonce + ':' + result.withdrawal.hash); }
      catch { /* The request remains visible while this plan is open. */ }
    }
    setMessage(result);
    closeDialog();
    view.refresh();
    if (showHealth) void monitor.refetch();
  }
  function runDemo(operation: 'advance' | 'transfer' | 'reset') {
    setDemoIssue(null);
    setMessage(null);
    try {
      if (operation === 'reset') resetExample();
      else changeDemo(plan.id, operation);
    } catch (error) { setDemoIssue(transactionError(error)); }
    view.refresh();
  }

  return (
    <div className="pn enter">
      <Link to={plan.demo ? '/demo' : '/plan'} className="pn-back"><ArrowLeft size={16} aria-hidden /> {plan.demo ? 'Guided demo' : 'Find a plan'}</Link>
      <header className="pn-title">
        <div>
          <h1>{plan.demo ? 'Example plan' : owner ? 'Your inheritance plan' : 'Inheritance plan'}</h1>
          <div className="pn-title__chains" aria-label="Plan networks">
            <ChainPill chain="base" />
            {plan.vaults.length > 1 && <ChainPill chain="unichain" />}
            <ChainPill chain="lasna" />
          </div>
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

      {distributed ? (
        <>
          <SettlementOverview plan={plan} simulatedTraces={view.simulated?.traces} />
          <div className="pn-columns pn-columns--settled">
            <HeirList plan={plan} />
            <div className="pn-stack">
              <VaultList plan={plan} now={view.now} canManage={canManage} withdrawal={withdrawal} onAction={openAction} />
              <TrustedContacts plan={plan} canConfirm={canConfirm} onConfirm={() => openAction('confirmClaim')} />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="pn-columns">
            <Clock plan={plan} now={view.now} onCheckIn={canCheckIn ? () => openAction('checkIn') : undefined}
              onFinalize={canFinalize ? () => openAction('finalizePayout') : undefined}>
              {showHealth && <ReactiveStatus health={health} checking={monitor.isPending} refreshing={monitor.isFetching}
                onRefresh={() => { void monitor.refetch(); }} />}
            </Clock>
            <HeirList plan={plan} />
          </div>
          <div className="pn-columns">
            <VaultList plan={plan} now={view.now} canManage={canManage} withdrawal={withdrawal} onAction={openAction}
              health={showHealth ? health : undefined} checkingHealth={showHealth && monitor.isPending} />
            <TrustedContacts plan={plan} canConfirm={canConfirm} onConfirm={() => openAction('confirmClaim')} />
          </div>
        </>
      )}

      <PlanTimeline plan={plan} simulatedTraces={view.simulated?.traces} />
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
