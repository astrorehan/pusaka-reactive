import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine, Check, Coins, Hand, Hourglass, Wallet } from 'lucide-react';
import { formatEther } from 'viem';
import { Button } from '../../components/Button';
import { ChainBadge, EthMark } from '../../components/ChainMark';
import { formatEth } from '../../lib/format';
import { actionAvailable } from '../../lib/pusaka/actions';
import { readSatelliteWithdrawal } from '../../lib/pusaka/adapter';
import { networks } from '../../lib/pusaka/chains';
import type { LoopTrace, Plan, PlanAction, ReactiveHealth, SatelliteWithdrawal, Vault, VaultToken } from '../../lib/pusaka/types';
import { AddressLabel, TxLink } from './bits';
import { formatToken } from './planLabels';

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
  if (vault.state === 'released') return 'Available for owner withdrawal';
  if (plan.status === 'distributed') return 'Awaiting Unichain payout';
  if (plan.status === 'closed') return 'Awaiting release on Unichain';
  if (vault.chain === 'base') return 'Home vault';
  const seconds = buildSeconds(vaultTrace);
  return seconds === null ? 'Linked vault' : `Built by Reactive ${seconds} s after the Base registration`;
}

function WithdrawalStatus({ vault, withdrawal }: { vault: Vault; withdrawal: SatelliteWithdrawal }) {
  const query = useQuery({
    queryKey: ['satellite-withdrawal', vault.address, withdrawal.nonce.toString()],
    queryFn: () => readSatelliteWithdrawal(vault.address, withdrawal.nonce),
    refetchInterval: ({ state }) => state.data?.delivered || vault.state === 'released' || vault.state === 'paid' ? false : 6_000,
  });
  const message = query.data?.delivered ? 'Withdrawal delivered on Unichain.' : query.isError ? 'Unichain delivery status unavailable.'
    : vault.state === 'released' || vault.state === 'paid' ? 'No delivery recorded before the vault closed.' : 'Withdrawal authorized. Awaiting Unichain delivery.';
  return (
    <div className="pn-withdrawal">
      <p className="pn-note" role="status">{message}</p>
      <div className="pn-actions">
        <TxLink network="base" hash={withdrawal.hash}>Base authorization</TxLink>
        {query.data?.hash && <TxLink network="unichain" hash={query.data.hash}>Unichain delivery</TxLink>}
      </div>
    </div>
  );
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
      <li key={token.address} className="pn-token">
        <div className="pn-token__info">
          <strong>{token.symbol}</strong>
          <span className="pn-note">In vault <span className="num">{tokenAmount(token, token.balance)}</span></span>
          <span className="pn-note">Pledged from wallet <span className="num">{tokenAmount(token, token.pledged)}</span></span>
        </div>
        {(canPledge || canRevoke) && (
          <div className="pn-token__actions">
            {canPledge && <Button type="button" variant="secondary" onClick={() => onAction(pledge)}>Pledge</Button>}
            {canRevoke && <Button type="button" variant="ghost" onClick={() => onAction(revoke)}>Revoke</Button>}
          </div>
        )}
      </li>
    );
  });
  return (
    <div className="pn-vault__tokens">
      <ul aria-label={'Tokens on ' + networks[chain].label}>{rows}</ul>
      {actions && <p className="pn-note">Pledged tokens stay in your wallet. The vault collects them at payout.</p>}
    </div>
  );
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
  onAction(action: PlanAction): void;
}

export function VaultList({ plan, now, canManage, withdrawal, health, checkingHealth, vaultTrace, onAction }: Props) {
  return (
    <section className="pn-card pn-vaults" aria-labelledby="vaults-title">
      <div className="pn-card-head"><h2 id="vaults-title">Plan vaults</h2><Wallet size={20} aria-hidden /></div>
      <ul className="pn-rows">
        {plan.vaults.map((vault) => {
          const { chain } = vault;
          const callbackFunds = health ? health.callbacks[chain] : vault.callbackFunds;
          const budget = health?.feeBudgets[chain];
          const amount = vault.state === 'paid' ? vault.paid : vault.balance;
          const canDeposit = canManage && actionAvailable(plan, { chain, kind: 'deposit' }, now);
          const canWithdraw = canManage && actionAvailable(plan, { chain, kind: 'withdraw' }, now);
          const canFund = canManage && actionAvailable(plan, { chain, kind: 'fees' }, now);
          const canCheckIn = canManage && actionAvailable(plan, { chain, kind: 'checkIn' }, now);
          const paid = vault.state === 'paid';
          const pending = vault.state === 'pending';
          return (
            <li key={chain} className="pn-vault">
              <div className="pn-vault__head">
                <div className="pn-vault__name">
                  <ChainBadge chain={chain} size="md" />
                  <div>
                    <div className="pn-vault__title-row">
                      <strong>{networks[chain].label}</strong>
                      {pending && (
                        <span className="pn-vault__pending">
                          <Hourglass size={11} aria-hidden />
                          Pending
                        </span>
                      )}
                      {paid && (
                        <span className="pn-vault__settled">
                          <Check size={11} aria-hidden />
                          Settled
                        </span>
                      )}
                    </div>
                    <p className="pn-note">{vaultCaption(plan, vault, vaultTrace)}</p>
                  </div>
                </div>
                <div className="pn-vault__amount">
                  <strong className="pn-vault__eth num" title={amount !== null ? `${formatEther(amount)} ETH` : undefined}>
                    {amount !== null && <EthMark size={15} />}
                    <span>{amount === null ? '—' : formatEth(amount)}</span>
                  </strong>
                  <p className="pn-note">{amount === null ? 'Amount unavailable' : paid ? 'Allocated' : 'Balance'}</p>
                </div>
              </div>
              <div className="pn-vault__links">
                <AddressLabel address={vault.address} chain={chain} demo={plan.demo} label={'Copy ' + networks[chain].label + ' vault address'} />
                {vault.payoutHash && (
                  <span className="pn-vault__tx-pill">
                    <TxLink network={chain} hash={vault.payoutHash}>View payout</TxLink>
                  </span>
                )}
              </div>
              {pending && (
                <p className="pn-note pn-vault__pending-note">
                  Reactive is creating this vault on {networks[chain].label}. Its address is final, so it can already receive ETH and tokens. They stay in the vault once it is created.
                </p>
              )}
              <TokenRows plan={plan} vault={vault} now={now} canManage={canManage} onAction={onAction} />
              {(canDeposit || canWithdraw || canFund || canCheckIn) && (
                <div className="pn-actions pn-vault__buttons">
                  {canCheckIn && <Button type="button" variant="secondary" icon={<Hand />} onClick={() => onAction({ chain, kind: 'checkIn' })}>Check in from Unichain</Button>}
                  {canDeposit && <Button type="button" variant="secondary" icon={<ArrowDownToLine />} onClick={() => onAction({ chain, kind: 'deposit' })}>Deposit</Button>}
                  {canWithdraw && <Button type="button" variant="secondary" icon={<ArrowUpFromLine />} onClick={() => onAction({ chain, kind: 'withdraw' })}>Withdraw</Button>}
                  {canFund && <Button type="button" variant="ghost" icon={<Coins />} onClick={() => onAction({ chain, kind: 'fees' })}>Fund fees</Button>}
                </div>
              )}
              {(!plan.demo || canFund) && (
                <p className="pn-note pn-vault__reserve">
                  {callbackFunds ? <>Callback reserve {formatEth(callbackFunds.reserve)} ·{' '}
                    <span className={callbackFunds.debt > 0n ? 'pn-error' : undefined}>Debt {formatEth(callbackFunds.debt)}</span></>
                    : checkingHealth ? 'Checking callback reserve and debt…' : 'Callback reserve and debt unavailable'}
                  {budget !== undefined && <> · Estimated budget for one payout {formatEther(budget)} ETH</>}
                </p>
              )}
              {chain === 'unichain' && withdrawal && <WithdrawalStatus vault={vault} withdrawal={withdrawal} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
