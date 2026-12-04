// Plan vaults: one safe per chain, joined by the Reactive link that keeps them on one plan. Each safe shows what it
// holds, its part of the estate and who gets what from it at payout (or got, once paid). The link says what is
// crossing between the chains right now, and moves while something is.
import { useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine, Check, Coins, Fuel, Hand, Hourglass, Wallet } from 'lucide-react';
import { formatEther } from 'viem';
import { Button } from '../../components/Button';
import { ChainBadge, EthMark, EthPill, ReactiveMark } from '../../components/ChainMark';
import { useTween } from '../../components/useTween';
import { formatEth, formatEthShort, heirColor, shortAddress } from '../../lib/format';
import { actionAvailable } from '../../lib/pusaka/actions';
import { feeReserveTarget, readSatelliteWithdrawal } from '../../lib/pusaka/adapter';
import { networks } from '../../lib/pusaka/chains';
import { availableShares, bequestAmount, WAD } from '../../lib/pusaka/math';
import type { CallbackFunds, LoopTrace, Plan, PlanAction, ReactiveHealth, SatelliteWithdrawal, Vault, VaultToken } from '../../lib/pusaka/types';
import { AddressLabel, TxLink } from './bits';
import { vaultBequestPayment, vaultHeirPayment } from './payoutMath';
import { formatToken, knownHeirName } from './planLabels';
import './vaults.css';

/**
 * Seconds from the Base registration to the Unichain transaction in which Reactive created the vault. Only a loop
 * with its Lasna request counts, so a vault the owner created by hand is never credited to Reactive.
 */
function buildSeconds(trace?: LoopTrace) {
  const from = trace?.origin?.timestamp;
  const to = trace?.callback?.timestamp;
  return trace?.reactive && from != null && to != null && to >= from ? to - from : null;
}

function vaultCaption(plan: Plan, vault: Vault, vaultTrace?: LoopTrace) {
  if (vault.state === 'unknown') return 'Vault status unavailable';
  if (vault.state === 'paid') return 'Payout complete';
  if (vault.state === 'pending') return 'Being created by Reactive';
  if (vault.state === 'released') return 'Released: the owner can withdraw';
  if (plan.status === 'distributed') return 'Waiting for the Unichain payout';
  if (plan.status === 'closed') return 'Waiting for release on Unichain';
  if (vault.chain === 'base') return 'Home vault: the plan’s main safe';
  const seconds = buildSeconds(vaultTrace);
  return seconds === null ? 'Linked vault: same split, second safe'
    : `Linked vault: built by Reactive ${seconds} s after the Base registration`;
}

/** What a vault holds now, or what it paid out once settled. */
function vaultAmount(vault: Vault) {
  return vault.state === 'paid' ? vault.paid : vault.balance;
}

/** An ETH amount that counts to its new value after a deposit or a withdrawal. The exact amount is in the title. */
function EthFigure({ value, unit = false }: { value: bigint; unit?: boolean }) {
  const exact = formatEther(value);
  const target = Number(exact);
  const shown = useTween(target);
  const rounded = shown === target && (exact.split('.')[1] ?? '').length > 4;
  const text = shown > 0 && shown < 0.0001 ? '< 0.0001' : (rounded ? '≈ ' : '') + shown.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return <span className="num" title={exact + ' ETH'}>{text}{unit && ' ETH'}</span>;
}

/** One recipient's part of a vault: an heir, or the bequest paid before the heirs split the rest. */
interface Part {
  key: string;
  label: string;
  color: string;
  amount: bigint | null;
  /** The plan's share for this part (WAD), drawn when the amounts are unknown. */
  weight: bigint;
  heir: number | null;
  deferred: boolean;
}

function vaultParts(plan: Plan, vault: Vault, amount: bigint | null): Part[] {
  const paid = vault.state === 'paid';
  const bequestShare = plan.bequest?.share ?? 0n;
  const shares = plan.heirs.reduce((sum, heir) => sum + heir.share, 0n);
  const split = paid || amount === null ? [] : availableShares(amount, plan.heirs, bequestShare);
  const parts: Part[] = [];
  if (plan.bequest) {
    const payment = paid ? vaultBequestPayment(plan, vault)
      : { amount: amount === null ? null : bequestAmount(amount, bequestShare), deferred: false };
    parts.push({ key: 'bequest', label: 'Bequest', color: 'var(--gold)', weight: bequestShare, heir: null, ...payment });
  }
  plan.heirs.forEach((heir, index) => {
    const payment = paid ? vaultHeirPayment(plan, vault, heir, index) : { amount: split[index] ?? null, deferred: false };
    parts.push({
      key: heir.address.toLowerCase(),
      label: knownHeirName(plan, heir) ?? shortAddress(heir.address),
      color: heirColor(index),
      weight: shares > 0n ? ((WAD - bequestShare) * heir.share) / shares : 0n,
      heir: index,
      ...payment,
    });
  });
  return parts;
}

/** Each part's slice of the bar in percent: the real amounts when known, the plan's split otherwise. */
function barWeights(parts: Part[]) {
  const amounts = parts.every((part) => part.amount !== null) ? parts.map((part) => part.amount ?? 0n) : null;
  const values = amounts && amounts.some((value) => value > 0n) ? amounts : parts.map((part) => part.weight);
  const total = values.reduce((sum, value) => sum + value, 0n);
  return values.map((value) => (total > 0n ? Number((value * 10_000n) / total) / 100 : 0));
}

function percentText(fraction: number) {
  return fraction > 0 && fraction < 0.01 ? 'Under 1%' : `${Math.round(fraction * 100)}%`;
}

function tokenAmount(token: VaultToken, value: bigint | null) {
  return value === null ? '—' : formatToken(value, token.decimals, token.symbol);
}

function TokenRows({ plan, vault, now, canManage, onAction }: {
  plan: Plan; vault: Vault; now: number; canManage: boolean; onAction(action: PlanAction): void;
}) {
  const { chain, tokens } = vault;
  if (!tokens?.length) return null;
  let actions = false;
  const rows = tokens.map((token) => {
    const pledge = { chain, kind: 'pledge' as const, token: token.address };
    const revoke = { chain, kind: 'revoke' as const, token: token.address };
    // Pledge and revoke share the same availability; the allowance decides which one makes sense.
    const open = canManage && actionAvailable(plan, pledge, now);
    const canPledge = open && (token.allowance === null || token.allowance === 0n);
    const canRevoke = open && token.allowance !== 0n;
    actions ||= canPledge || canRevoke;
    return (
      <li key={token.address} className="vx-token">
        <span className="vx-token__symbol">{token.symbol}</span>
        <span className="vx-token__stats">
          <span>In vault <span className="num">{tokenAmount(token, token.balance)}</span></span>
          <span>Pledged from wallet <span className="num">{tokenAmount(token, token.pledged)}</span></span>
        </span>
        {canPledge && <Button type="button" variant="secondary" onClick={() => onAction(pledge)}>Pledge</Button>}
        {canRevoke && <Button type="button" variant="ghost" onClick={() => onAction(revoke)}>Revoke</Button>}
      </li>
    );
  });
  return (
    <div className="vx-tokens">
      <ul aria-label={'Tokens on ' + networks[chain].label}>{rows}</ul>
      {actions && <p className="vx-small">Pledged tokens stay in your wallet. The vault collects them at payout.</p>}
    </div>
  );
}

const FEE_HINT = 'Reactive charges a small fee for each automatic step (callback) into this vault. The prepaid amount is the vault’s callback reserve; unpaid fees are its debt, and debt pauses the automatic steps until someone uses Fund fees.';

/** The vault's prepaid automation fees as a small tank, full at what a new plan prepays, with the way to top it up. */
function FeeGauge({ funds, budget, checking, onFund }: {
  funds?: CallbackFunds; budget?: bigint; checking?: boolean; onFund?: () => void;
}) {
  const tone = !funds ? 'unknown' : funds.debt > 0n ? 'debt' : budget !== undefined && funds.reserve < budget ? 'low'
    : funds.reserve > 0n ? 'ok' : 'empty';
  const level = funds && budget ? Math.min(1, Number((funds.reserve * 1_000n) / feeReserveTarget(budget)) / 1_000) : null;
  const needs = budget === undefined ? '' : ` One payout needs about ${formatEthShort(budget)}.`;
  const text = !funds ? (checking ? 'Checking what is prepaid…' : 'Prepaid fees unavailable right now.')
    : funds.debt > 0n ? `${formatEth(funds.debt)} unpaid. Automatic steps pause until it is paid.`
      : funds.reserve === 0n ? (budget === undefined ? 'Nothing prepaid yet, nothing unpaid.' : 'Nothing prepaid.' + needs)
        : budget === undefined ? `${formatEthShort(funds.reserve)} prepaid, nothing unpaid.`
          : funds.reserve < budget ? `${formatEthShort(funds.reserve)} prepaid.` + needs
            : `${formatEthShort(funds.reserve)} prepaid, enough for the payout.`;
  const detail = funds ? `Callback reserve ${formatEther(funds.reserve)} ETH, callback debt ${formatEther(funds.debt)} ETH`
    + (budget === undefined ? '' : `, about ${formatEther(budget)} ETH per payout callback`) + '. ' : '';
  return (
    <div className="vx-fees" data-tone={tone}>
      <span className="vx-fees__icon" aria-hidden><Fuel /></span>
      <p className="vx-fees__text" title={detail + FEE_HINT}>
        <span className="vx-fees__label">Automation fees</span>
        <span>{text}</span>
      </p>
      {level !== null && (
        <span className="vx-tank" role="img" aria-label={`Fee reserve ${Math.round(level * 100)}% of what a new plan prepays`}>
          <span style={{ inlineSize: `${level * 100}%` }} />
        </span>
      )}
      {onFund && (
        <Button type="button" variant="ghost" icon={<Coins />} onClick={onFund}
          title="Top up the automation fees (callback reserve) Reactive uses for this vault’s automatic steps">Fund fees</Button>
      )}
    </div>
  );
}

interface SafeProps {
  plan: Plan;
  vault: Vault;
  now: number;
  canManage: boolean;
  total: bigint | null;
  order: number;
  funds?: CallbackFunds;
  budget?: bigint;
  checkingHealth?: boolean;
  vaultTrace?: LoopTrace;
  hot: string | null;
  onPoint(part: Part | null): void;
  onAction(action: PlanAction): void;
}

function Safe({ plan, vault, now, canManage, total, order, funds, budget, checkingHealth, vaultTrace, hot, onPoint, onAction }: SafeProps) {
  const { chain } = vault;
  const name = networks[chain].label;
  const amount = vaultAmount(vault);
  const paid = vault.state === 'paid';
  const pending = vault.state === 'pending';
  const pair = plan.vaults.length > 1;
  const split = plan.status !== 'closed' && plan.heirs.length > 0;
  const parts = split ? vaultParts(plan, vault, amount) : [];
  const share = amount !== null && total !== null && total > 0n ? Number((amount * 10_000n) / total) / 10_000 : null;
  const fill = amount === null ? 1 : amount === 0n ? 0 : Math.max(share ?? 1, 0.04);
  const canDeposit = canManage && actionAvailable(plan, { chain, kind: 'deposit' }, now);
  const canWithdraw = canManage && actionAvailable(plan, { chain, kind: 'withdraw' }, now);
  const canFund = canManage && actionAvailable(plan, { chain, kind: 'fees' }, now);
  const estatePart = pair && share !== null ? `${percentText(share)} of the estate` : null;
  const caption = amount === null ? 'Amount unavailable'
    : paid ? (amount === 0n ? 'Paid out (was empty)' : estatePart ? 'Paid out, ' + estatePart : 'Paid out')
      : amount === 0n ? 'Empty so far' : estatePart ?? 'The whole estate';
  const shown = parts.length > 5 ? parts.slice(0, 4) : parts;
  const rest = parts.slice(shown.length);
  const restAmount = rest.length > 0 && rest.every((part) => part.amount !== null)
    ? rest.reduce((sum, part) => sum + (part.amount ?? 0n), 0n) : null;
  const weights = barWeights(parts);
  const summary = parts.map((part) => `${part.label} ${part.amount === null ? 'unknown' : formatEth(part.amount)}`).join(', ');

  return (
    <article className={`vx-safe vx-safe--${order === 0 ? 'home' : 'away'}`} data-chain={chain} data-state={vault.state}
      aria-labelledby={`vault-${chain}`}>
      <header className="vx-safe__head">
        <ChainBadge chain={chain} size="md" />
        <div className="vx-safe__title">
          <h3 id={`vault-${chain}`}>{name}</h3>
          <p>{vaultCaption(plan, vault, vaultTrace)}</p>
        </div>
        {pending && <span className="vx-chip vx-chip--pending"><Hourglass size={12} aria-hidden />Pending</span>}
        {paid && <span className="vx-chip vx-chip--paid"><Check size={12} aria-hidden />Settled</span>}
      </header>

      <div className="vx-safe__body">
        <div className="vx-figure">
          <p className="vx-amount">
            {amount === null ? <span>—</span> : <><EthMark size={24} /><EthFigure value={amount} /><span className="vx-amount__unit">ETH</span></>}
          </p>
          <p className="vx-caption">{caption}</p>
          <div className="vx-bar" role="img" aria-label={`${name} vault: ${caption}.${summary ? ` ${paid ? 'Paid' : 'At payout'}: ${summary}.` : ''}`}>
            <span className="vx-bar__fill" style={{ '--fill': fill, '--delay': `${order * 140}ms` } as CSSProperties}>
              {split ? parts.map((part, index) => (
                <span key={part.key} className="vx-bar__seg" style={{ '--w': weights[index], background: part.color } as CSSProperties}
                  data-hot={hot === part.key || undefined} data-dim={(hot !== null && hot !== part.key) || undefined} />
              )) : <span className="vx-bar__seg vx-bar__seg--plain" style={{ '--w': 1 } as CSSProperties} />}
            </span>
          </div>
        </div>

        {split && (
          <div className="vx-parts">
            <p className="vx-parts__cap">{paid ? 'Who got what' : 'Who gets what at payout'}</p>
            <ul data-focus={hot !== null || undefined} onMouseLeave={() => onPoint(null)}>
              {shown.map((part) => (
                <li key={part.key} className="vx-part" data-hot={hot === part.key || undefined} onMouseEnter={() => onPoint(part)}>
                  <span className="vx-part__dot" style={{ background: part.color }} aria-hidden />
                  <span className="vx-part__name">{part.label}</span>
                  {part.deferred && <span className="vx-part__tag">Deferred</span>}
                  <span className="vx-part__amount">{part.amount === null ? '—' : <EthFigure value={part.amount} unit />}</span>
                </li>
              ))}
              {rest.length > 0 && (
                <li className="vx-part vx-part--rest">
                  <span className="vx-part__dot" aria-hidden />
                  <span className="vx-part__name">{rest.length} more {rest.length === 1 ? 'heir' : 'heirs'}</span>
                  <span className="vx-part__amount">{restAmount === null ? '—' : <EthFigure value={restAmount} unit />}</span>
                </li>
              )}
            </ul>
          </div>
        )}
      </div>

      <TokenRows plan={plan} vault={vault} now={now} canManage={canManage} onAction={onAction} />

      <footer className="vx-safe__foot">
        <div className="vx-safe__row">
          {(canDeposit || canWithdraw) && (
            <div className="vx-actions">
              {canDeposit && <Button type="button" variant="secondary" icon={<ArrowDownToLine />} onClick={() => onAction({ chain, kind: 'deposit' })}>Deposit</Button>}
              {canWithdraw && <Button type="button" variant="secondary" icon={<ArrowUpFromLine />} onClick={() => onAction({ chain, kind: 'withdraw' })}>Withdraw</Button>}
            </div>
          )}
          {vault.payoutHash && <span className="vx-payout"><TxLink network={chain} hash={vault.payoutHash}>View payout</TxLink></span>}
          <AddressLabel address={vault.address} chain={chain} demo={plan.demo} label={'Copy ' + name + ' vault address'} />
        </div>
        {(!plan.demo || canFund) && (
          <FeeGauge funds={funds} budget={budget} checking={checkingHealth} onFund={canFund ? () => onAction({ chain, kind: 'fees' }) : undefined} />
        )}
      </footer>
    </article>
  );
}

/** Reactive's emblem where the two vaults meet. */
function Node() {
  return <span className="vx-node"><ReactiveMark size={18} boltFill="var(--cm-reactive-bolt)" /></span>;
}

type Flow = 'idle' | 'moving' | 'done';

/** What the link between the vaults is doing: a plain lead, then what it means. */
function linkStory(plan: Plan, away: Vault, delivering: boolean): { lead: string; tail: string; flow: Flow } {
  if (away.state === 'pending') return {
    lead: 'Reactive is creating the Unichain vault.',
    tail: 'Its address is final, so it can already receive ETH and tokens. They stay in the vault once it is created.',
    flow: 'moving',
  };
  if (away.state === 'unknown') return { lead: 'The Unichain vault can’t be read right now.', tail: 'Refresh the plan to check it again.', flow: 'idle' };
  if (away.state === 'paid') return { lead: 'Both vaults have paid out.', tail: 'Reactive carried the payout from Base to Unichain, with the same split.', flow: 'done' };
  if (plan.status === 'distributed') return {
    lead: 'Base has paid out. Reactive is carrying the payout to Unichain.',
    tail: 'Unichain pays the same split as soon as it arrives.',
    flow: 'moving',
  };
  if (plan.status === 'closed') return away.state === 'released'
    ? { lead: 'Both vaults are released.', tail: 'The owner can withdraw what is left on each chain.', flow: 'idle' }
    : { lead: 'Reactive is releasing the Unichain vault.', tail: 'Once it is released, the owner can withdraw there too.', flow: 'moving' };
  if (delivering) return {
    lead: 'Reactive is delivering a withdrawal on Unichain.',
    tail: 'It was authorized on Base, and the ETH goes to the owner’s wallet on Unichain.',
    flow: 'moving',
  };
  return {
    lead: 'Reactive keeps both vaults on one plan.',
    tail: 'A check-in on Unichain reaches Base, and at payout Unichain pays the same split as Base.',
    flow: 'idle',
  };
}

interface Props {
  plan: Plan;
  now: number;
  canManage: boolean;
  withdrawal: SatelliteWithdrawal | null;
  health?: ReactiveHealth;
  checkingHealth?: boolean;
  /** The "Vault on Unichain" loop, which dates the vault's creation by Reactive. */
  vaultTrace?: LoopTrace;
  /** The heir highlighted anywhere on the page (the share flower, the heir list or a vault). */
  activeHeir?: number | null;
  onActiveHeir?(index: number | null): void;
  onAction(action: PlanAction): void;
}

export function VaultList({
  plan, now, canManage, withdrawal, health, checkingHealth, vaultTrace, activeHeir = null, onActiveHeir, onAction,
}: Props) {
  const [pointed, setPointed] = useState<string | null>(null);
  const [home, away] = plan.vaults;
  const amounts = plan.vaults.map(vaultAmount);
  const total = amounts.every((value) => value !== null) ? amounts.reduce<bigint>((sum, value) => sum + (value ?? 0n), 0n) : null;
  const heirs = `${plan.heirs.length} ${plan.heirs.length === 1 ? 'heir' : 'heirs'}${plan.bequest ? ' and a bequest' : ''}`;
  const pill = total === null ? null : <EthPill amount={formatEthShort(total)} />;
  const allPaid = plan.vaults.every((vault) => vault.state === 'paid');
  const hot = pointed ?? (activeHeir === null ? null : plan.heirs[activeHeir]?.address.toLowerCase() ?? null);

  const delivery = useQuery({
    queryKey: ['satellite-withdrawal', away?.address, withdrawal?.nonce.toString()],
    queryFn: () => readSatelliteWithdrawal(away!.address, withdrawal!.nonce),
    enabled: away?.chain === 'unichain' && !!withdrawal,
    refetchInterval: ({ state }) => state.data?.delivered || away?.state === 'released' || away?.state === 'paid' ? false : 6_000,
  });
  const delivered = !!delivery.data?.delivered;
  const delivering = !!withdrawal && away?.state === 'open' && !delivered && !delivery.isError;
  const story = away ? linkStory(plan, away, delivering) : null;
  const canCheckIn = !!away && canManage && actionAvailable(plan, { chain: away.chain, kind: 'checkIn' }, now);

  function point(part: Part | null) {
    setPointed(part?.key ?? null);
    onActiveHeir?.(part?.heir ?? null);
  }

  const lede = allPaid ? <>Paid out {pill ?? 'the estate'} to {heirs}{away ? ', the same split from both vaults' : ''}.</>
    : plan.status === 'closed' ? <>The plan is closed, so nothing is paid out. The owner can withdraw {pill ?? 'what is left'}.</>
      : plan.status === 'distributed' ? <>Paying out {pill ?? 'the estate'} to {heirs}. Base Sepolia is done, and Unichain Sepolia is next.</>
      : <>{pill ? <>The estate holds {pill}</> : 'The estate is'} for {heirs}{away ? ', kept in two vaults that pay the same split.' : '.'}</>;

  const safe = (vault: Vault, order: number) => (
    <Safe plan={plan} vault={vault} now={now} canManage={canManage} total={total} order={order}
      funds={health ? health.callbacks[vault.chain] : vault.callbackFunds} budget={health?.feeBudgets[vault.chain]}
      checkingHealth={checkingHealth} vaultTrace={vaultTrace} hot={hot} onPoint={point} onAction={onAction} />
  );

  return (
    <section className="pn-card pn-vaults vx" aria-labelledby="vaults-title">
      <div className="pn-card-head"><h2 id="vaults-title">Plan vaults</h2><Wallet size={20} aria-hidden /></div>
      <p className="vx-lede">{lede}</p>
      <div className={`vx-grid${away ? ' vx-grid--pair' : ''}`} data-flow={story?.flow}>
        {home && safe(home, 0)}
        {away && story && (
          <>
            <div className="vx-link" aria-hidden><span className="vx-wire" /><Node /></div>
            {safe(away, 1)}
            <div className="vx-relay" title="Technically: Reactive Network watches both chains and answers with callbacks. SatelliteVault.checkIn() on Unichain becomes a check-in on Base, and the Base payout starts the Unichain payout.">
              <div className="vx-junction" aria-hidden><span className="vx-wire" /><Node /></div>
              <p className="vx-relay__text" role="status"><strong>{story.lead}</strong> {story.tail}</p>
              {withdrawal && (
                <div className="vx-relay__withdrawal">
                  <p className="vx-small">
                    {delivered ? 'Withdrawal delivered on Unichain.' : delivery.isError ? 'Unichain delivery status unavailable.'
                      : away.state === 'released' || away.state === 'paid' ? 'No delivery recorded before the vault closed.'
                        : 'Withdrawal authorized. Awaiting Unichain delivery.'}
                  </p>
                  <TxLink network="base" hash={withdrawal.hash}>Base authorization</TxLink>
                  {delivery.data?.hash && <TxLink network="unichain" hash={delivery.data.hash}>Unichain delivery</TxLink>}
                </div>
              )}
              {canCheckIn && (
                <Button type="button" variant="secondary" icon={<Hand />} onClick={() => onAction({ chain: away.chain, kind: 'checkIn' })}
                  title="The same “I’m still here”, sent from Unichain. Reactive carries it to the plan on Base.">Check in from Unichain</Button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
