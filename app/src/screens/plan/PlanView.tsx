import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Activity, ArrowLeft, ArrowUpRight, Check, ChevronRight, Clock3, FlaskConical, Hand, Link2, Radio, RotateCcw, Shield, Users } from 'lucide-react';
import { useConnection } from 'wagmi';
import { formatEther, isAddressEqual, type Hash } from 'viem';
import { Button } from '../../components/Button';
import { ChainPill } from '../../components/ChainMark';
import { HelpLink } from '../../components/HelpLink';
import { PROOF_TECH, ProofOfLife } from '../../components/ProofOfLife';
import { actionAvailable } from '../../lib/pusaka/actions';
import { readPlanMonitoring, transactionError } from '../../lib/pusaka/adapter';
import { addressUrl, networks } from '../../lib/pusaka/chains';
import { changeDemo, resetExample } from '../../lib/pusaka/demo';
import { latestTrace } from '../../lib/pusaka/loops';
import { inactivityDeadline, reviewDeadline } from '../../lib/pusaka/math';
import type { Plan, PlanAction, ReactiveHealth, ReactiveHealthState, SatelliteWithdrawal, VaultNetwork } from '../../lib/pusaka/types';
import { pendingAction } from '../../lib/pusaka/useTransaction';
import { ActionSheet, type SavedAction } from './ActionSheet';
import { ActionResult, AddressLabel, Disclosure } from './bits';
import { CountdownRing } from './CountdownRing';
import { HeirList } from './HeirList';
import { PlanTimeline } from './LoopTimeline';
import { statusLabel } from './planLabels';
import { ReactivePulse } from './ReactivePulse';
import { SettlementOverview } from './SettlementOverview';
import { SharePanel } from './SharePanel';
import { countdown, formatClock, formatDateTime } from './time';
import { useTimeline, type usePlan } from './usePlan';
import { VaultList } from './VaultList';
import { canAccessSubmittedAction, resolvePlanPermissions, type PlanPermissions } from './planPermissions';

const healthLabels: Record<ReactiveHealthState, string> = {
  healthy: 'Working',
  underfunded: 'Fees running low',
  debt: 'Paused: fees due',
  inactive: 'Not watching',
  unknown: 'Status unavailable',
};

const healthSummary: Record<ReactiveHealthState, string> = {
  healthy: 'Reactive is watching this plan and will open the claim and pay out on its own when the time comes.',
  underfunded: 'Reactive is watching this plan, but its fee balance is low. Automatic steps can stop once it runs out.',
  debt: 'Reactive has unpaid fees for this plan, so its automatic steps are paused until they are covered.',
  inactive: 'Reactive is not watching this plan right now, so nothing will happen on its own.',
  unknown: 'The automation status could not be read just now.',
};

const cronLabels: Record<NonNullable<ReactiveHealth['cron']>, string> = {
  Cron100: 'About every 2 minutes (deadline is close)',
  Cron1000: 'About every 18 minutes (deadline within 8 hours)',
  Cron10000: 'About every 3 hours (deadline is far away)',
  inactive: 'Stopped',
};

function reactAmount(value: bigint | null | undefined) {
  return value == null ? 'Unavailable' : formatEther(value) + ' lREACT';
}

function yesNo(value: boolean | null | undefined, yes: string, no: string) {
  return value == null ? 'Unavailable' : value ? yes : no;
}

function ReactiveStatus({ health, checking, refreshing, onRefresh }: {
  health?: ReactiveHealth; checking: boolean; refreshing: boolean; onRefresh: () => void;
}) {
  const state = health?.state ?? 'unknown';
  const vaultsToFund = (['base', 'unichain'] as const).filter((chain) => {
    const funds = health?.callbacks[chain];
    return funds && (funds.debt > 0n || health?.lowFunds.includes(chain));
  });
  const lastRead = health ? new Date(health.lastReadAt) : null;
  const lasnaDebt = (health?.funds?.debt ?? 0n) > 0n;
  const cron = health?.cron ? cronLabels[health.cron] + (lasnaDebt && health.cron !== 'inactive' ? ', paused by unpaid fees' : '') : 'Unavailable';
  const watchStopped = health?.registered === true && (health.cron === 'inactive' || health.transferSubscriptions === false);
  const problems = [
    health?.registered === false && 'Reactive has not picked up this plan yet. This usually takes a few minutes after the Base registration. Refresh to check again.',
    health?.registered === true && health.cron === 'inactive' && 'The deadline check has stopped, so the claim will not open on its own.',
    health?.registered === true && health.transferSubscriptions === false && 'Token transfers are not being watched, so they may not count as check-ins. Use Check in instead.',
    watchStopped && <>Anyone can restore the watch by calling <code>repairSubscriptions</code> with this plan’s address on the Reactscan page linked above.</>,
    lasnaDebt && <>Clear the unpaid Lasna fees with <strong>cover debt</strong> on the Reactscan page linked above.</>,
    health?.lowFunds.includes('lasna') && <>Top up the Lasna fee balance with <strong>deposit</strong> on the Reactscan page linked above.</>,
    vaultsToFund.length > 0 && <>The owner can use <strong>Fund fees</strong> in Plan vaults on {vaultsToFund.map((chain) => networks[chain].label).join(' and ')}.</>,
  ].filter(Boolean);
  return (
    <section className="pn-monitor" aria-label="Reactive automation status" aria-busy={checking}>
      <div className="pn-monitor__head">
        <Radio size={15} aria-hidden />
        {health?.router
          ? <a className="pn-external" href={addressUrl('lasna', health.router)} target="_blank" rel="noreferrer">Automation on Reactive Lasna<ArrowUpRight size={14} aria-hidden /></a>
          : <span>Automation on Reactive Lasna</span>}
        <span className="pn-status" data-status={state}>{checking ? 'Checking…' : healthLabels[state]}</span>
      </div>
      {!checking && (
        <>
          <p>{healthSummary[state]}</p>
          <dl className="pn-stats">
            <div><dt>Plan picked up</dt><dd>{yesNo(health?.registered, 'Yes', 'Not yet')}</dd></div>
            <div><dt>Transfers count as check-ins</dt><dd>{yesNo(health?.transferSubscriptions, 'Yes', 'Not right now')}</dd></div>
            <div><dt>Deadline checks</dt><dd>{cron}</dd></div>
          </dl>
          {problems.length > 0 && <ul className="pn-monitor__issues">{problems.map((problem, index) => <li key={index}>{problem}</li>)}</ul>}
          {state !== 'healthy' && (
            <p>If automation is late, the plan still works. Once the waiting period ends, anyone can open the claim from this page.
              After the review period, anyone can finalize the payout.</p>
          )}
          <Disclosure summary="Fee details">
            <dl className="pn-stats">
              <div><dt>Contract balance</dt><dd>{reactAmount(health?.balance)}</dd></div>
              <div><dt>Lasna fee reserve</dt><dd>{reactAmount(health?.funds?.reserve)}</dd></div>
              <div><dt>Lasna fees owed</dt><dd>{reactAmount(health?.funds?.debt)}</dd></div>
              <div><dt>Estimated cost of one reaction</dt><dd>{reactAmount(health?.feeBudgets.lasna)}</dd></div>
            </dl>
          </Disclosure>
          <div className="pn-monitor__head">
            {lastRead && <span>Last checked <time dateTime={lastRead.toISOString()} title={formatDateTime(lastRead.getTime())}>{formatClock(lastRead.getTime())}</time></span>}
            {state !== 'healthy' && <Button type="button" variant="ghost" loading={refreshing} onClick={onRefresh}>Refresh</Button>}
          </div>
        </>
      )}
    </section>
  );
}

function clockDetail(plan: Plan, owner: boolean) {
  const who = owner ? 'you' : 'the owner';
  if (plan.status === 'review') {
    const why = plan.claimReason === 'contacts' ? 'Two trusted contacts confirmed, so the payout countdown has started'
      : `${owner ? 'You' : 'The owner'} showed no sign of life for ${countdown(plan.waitingPeriod).phrase}, so the payout countdown has started`;
    return `${why} (the claim is open). If ${owner ? 'you don’t stop it' : 'nobody stops it'}, the heirs are paid when it ends.`;
  }
  if (plan.status === 'active') return `Any sign of life from ${who} starts this countdown again.`;
  if (plan.status === 'distributed') return 'Base Sepolia finished allocating the estate.';
  if (plan.status === 'closed') return 'The owner closed this plan.';
  return 'Refresh the plan to check its status.';
}

function Clock({ plan, now, owner, onCheckIn, onFinalize, onOpenClaim, children }: {
  plan: Plan; now: number; owner: boolean; onCheckIn?: () => void; onFinalize?: () => void; onOpenClaim?: () => void; children?: ReactNode;
}) {
  const reviewing = plan.status === 'review';
  const running = plan.status === 'active' || reviewing;
  const deadline = reviewing ? reviewDeadline(plan) : inactivityDeadline(plan);
  const period = reviewing ? plan.reviewPeriod : plan.waitingPeriod;
  const left = deadline === null ? 0 : Math.max(0, deadline - now);
  const detail = clockDetail(plan, owner);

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
          {onCheckIn && reviewing && <p className="pn-note">Stopping proves you’re still here. The plan goes back to waiting, and nothing is lost.</p>}
          {onOpenClaim && <p className="pn-note">The waiting time is over. Reactive normally starts the payout countdown within minutes; if it is late, anyone can start it here.</p>}
          {onOpenClaim && <Button type="button" variant="secondary" onClick={onOpenClaim}>Open the claim</Button>}
          {onFinalize && <p className="pn-note">The review period is over. Anyone can now send the heirs their shares.</p>}
          {onFinalize && <Button type="button" variant="secondary" onClick={onFinalize}>Finalize payout</Button>}
        </div>
      </div>
      {running && (
        <div className="pn-clock__proof">
          <ProofOfLife owner={owner} />
          <HelpLink topic="proof-of-life">More about signs of life</HelpLink>
        </div>
      )}
      {children}
      <Disclosure summary="Timing details">
        <dl className="pn-stats">
          <div><dt>Last proof of life</dt><dd>{plan.lastAlive ? formatDateTime(plan.lastAlive * 1000) : 'Unavailable'}</dd></div>
          <div><dt>Waiting time</dt><dd>{countdown(plan.waitingPeriod).phrase}</dd></div>
          <div><dt>Review period</dt><dd>{countdown(plan.reviewPeriod).phrase}</dd></div>
        </dl>
        <p className="pn-note">{PROOF_TECH}</p>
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
      : `${plan.witnessCount} of 2 confirmations. If two contacts confirm, the payout countdown starts early, and the owner can still cancel it.`;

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
      {canConfirm && <Button type="button" variant="secondary" onClick={onConfirm}>{plan.demo ? 'Pretend a contact confirmed' : 'Confirm as a contact'}</Button>}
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

function submittedActions(plan: Plan, permissions: PlanPermissions) {
  if (plan.demo) return [];
  const actions: Submitted[] = [
    { action: 'checkIn', network: 'base', label: 'Check-in' },
    { action: 'confirmClaim', network: 'base', label: 'Contact confirmation' },
    { action: 'cancelPlan', network: 'base', label: 'Plan closure' },
    { action: 'finalizePayout', network: 'base', label: 'Base payout' },
    { action: 'openClaim', network: 'base', label: 'Claim opening' },
  ];
  for (const { chain, tokens } of plan.vaults) {
    const label = chain === 'base' ? 'Base' : 'Unichain';
    actions.push(
      { action: { chain, kind: 'deposit' }, network: chain, label: label + ' deposit' },
      { action: { chain, kind: 'fees' }, network: chain, label: label + ' fee funding' },
      { action: { chain, kind: 'withdraw' }, network: chain, label: label + ' withdrawal' },
    );
    if (chain === 'unichain') {
      actions.push(
        { action: { chain, kind: 'withdraw' }, network: 'base', label: 'Unichain withdrawal authorization' },
        { action: { chain, kind: 'checkIn' }, network: chain, label: 'Unichain check-in' },
      );
    }
    for (const token of tokens ?? []) {
      actions.push(
        { action: { chain, kind: 'pledge', token: token.address }, network: chain, label: label + ' ' + token.symbol + ' pledge' },
        { action: { chain, kind: 'revoke', token: token.address }, network: chain, label: label + ' ' + token.symbol + ' revoke' },
      );
    }
  }
  return actions.filter(({ action, network }) => canAccessSubmittedAction(permissions, action) && pendingAction(plan, action, network));
}

export function PlanView({ plan, view }: { plan: Plan; view: ReturnType<typeof usePlan> }) {
  const { address } = useConnection();
  const [dialog, setDialog] = useState<{ action: PlanAction; resumeOn?: VaultNetwork; open: boolean; version: number } | null>(null);
  const [share, setShare] = useState(false);
  const [message, setMessage] = useState<SavedAction | null>(null);
  const [withdrawal, setWithdrawal] = useState(() => storedWithdrawal(plan));
  const [demoIssue, setDemoIssue] = useState<string | null>(null);
  /** The heir pointed at in the share flower, the heir list or a vault; the others light the same heir. */
  const [heirFocus, setHeirFocus] = useState<number | null>(null);
  /** The guided example everyone shares, as opposed to a demo plan made with Create a plan. */
  const example = plan.id === 'demo';
  const witness = !!address && plan.witnesses.some((contact) => isAddressEqual(address, contact.address) && contact.confirmed !== true);
  const permissions = resolvePlanPermissions({
    demo: plan.demo, address, owner: plan.owner, witness, status: plan.status, now: view.now,
    deadline: plan.deadline, reviewDeadline: reviewDeadline(plan),
  });
  const owner = permissions.isOwner;
  const canManage = permissions.canManage;
  const canCheckIn = permissions.canCheckIn && actionAvailable(plan, 'checkIn', view.now);
  const canFinalize = permissions.canFinalize && actionAvailable(plan, 'finalizePayout', view.now);
  const canOpenClaim = permissions.canOpenClaim && actionAvailable(plan, 'openClaim', view.now);
  const canConfirm = permissions.canConfirm;
  const pending = submittedActions(plan, permissions);
  const distributed = plan.status === 'distributed';
  const showHealth = !plan.demo && (plan.status === 'active' || plan.status === 'review');
  const monitor = useQuery({
    queryKey: ['monitor', plan.id], queryFn: () => readPlanMonitoring(plan),
    enabled: showHealth, refetchInterval: 20_000, retry: false, networkMode: 'always',
  });
  const health = monitor.isError ? undefined : monitor.data;
  // Shares its cache with the loop timeline below, so the strip and the timeline never disagree.
  const timeline = useTimeline(plan);
  const traces = view.simulated?.traces ?? timeline.data?.traces ?? [];
  const latest = latestTrace(traces);
  const vaultTrace = traces.find((trace) => trace.kind === 'vault');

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
      <Link to={!plan.demo ? '/plan' : example ? '/demo' : '/my-plan'} className="pn-back">
        <ArrowLeft size={16} aria-hidden /> {!plan.demo ? 'Find a plan' : example ? 'Guided demo' : 'My plan'}
      </Link>
      <header className="pn-title">
        <div>
          <h1>{example ? 'Example plan' : plan.demo ? 'Your demo plan' : owner ? 'Your inheritance plan' : 'Inheritance plan'}</h1>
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
          <p><FlaskConical size={19} aria-hidden /><span><strong>Interactive demo</strong><span>No real money: balances and events are simulated. Skip ahead, or act as the owner.</span></span></p>
          <div className="pn-actions">
            {view.simulated?.next != null && <Button type="button" icon={<ChevronRight />} onClick={() => runDemo('advance')}
              title="Jump the clock to the plan’s next automatic step">Skip to the next step</Button>}
            {canCheckIn && <Button type="button" variant="secondary" icon={<Activity />} onClick={() => runDemo('transfer')}
              title="Simulates an outgoing USDC transfer on Unichain, which counts as a sign of life">Pretend I sent USDC</Button>}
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
            <HeirList plan={plan} active={heirFocus} onActive={setHeirFocus} />
            <div className="pn-stack">
              <VaultList plan={plan} now={view.now} canManage={canManage} withdrawal={withdrawal} vaultTrace={vaultTrace} onAction={openAction}
                activeHeir={heirFocus} onActiveHeir={setHeirFocus} />
              <TrustedContacts plan={plan} canConfirm={canConfirm} onConfirm={() => openAction('confirmClaim')} />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="pn-columns">
            <Clock plan={plan} now={view.now} owner={permissions.isOwner} onCheckIn={canCheckIn ? () => openAction('checkIn') : undefined}
              onFinalize={canFinalize ? () => openAction('finalizePayout') : undefined}
              onOpenClaim={canOpenClaim ? () => openAction('openClaim') : undefined}>
              {latest && <ReactivePulse key={latest.id} trace={latest} demo={plan.demo} owner={permissions.isOwner} />}
              {showHealth && <ReactiveStatus health={health} checking={monitor.isPending} refreshing={monitor.isFetching}
                onRefresh={() => { void monitor.refetch(); }} />}
            </Clock>
            <HeirList plan={plan} active={heirFocus} onActive={setHeirFocus} />
          </div>
          <VaultList plan={plan} now={view.now} canManage={canManage} withdrawal={withdrawal} vaultTrace={vaultTrace} onAction={openAction}
            health={showHealth ? health : undefined} checkingHealth={showHealth && monitor.isPending}
            activeHeir={heirFocus} onActiveHeir={setHeirFocus} />
          <TrustedContacts plan={plan} canConfirm={canConfirm} onConfirm={() => openAction('confirmClaim')} />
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
