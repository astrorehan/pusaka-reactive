import { useQuery } from '@tanstack/react-query';
import { ArrowDownToLine, ArrowUpFromLine, Check, Coins, Wallet } from 'lucide-react';
import { formatEther } from 'viem';
import { Button } from '../../components/Button';
import { ChainBadge, EthMark } from '../../components/ChainMark';
import { formatEth } from '../../lib/format';
import { actionAvailable } from '../../lib/pusaka/actions';
import { readSatelliteWithdrawal } from '../../lib/pusaka/adapter';
import { networks } from '../../lib/pusaka/chains';
import type { Plan, PlanAction, ReactiveHealth, SatelliteWithdrawal, Vault } from '../../lib/pusaka/types';
import { AddressLabel, TxLink } from './bits';

function vaultCaption(plan: Plan, vault: Vault) {
  if (vault.state === 'unknown') return 'Vault status unavailable';
  if (vault.state === 'paid') return 'Payout complete';
  if (vault.state === 'released') return 'Available for owner withdrawal';
  if (plan.status === 'distributed') return 'Awaiting Unichain payout';
  if (plan.status === 'closed') return 'Awaiting release on Unichain';
  return vault.chain === 'base' ? 'Home vault' : 'Linked vault';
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

interface Props {
  plan: Plan;
  now: number;
  canManage: boolean;
  withdrawal: SatelliteWithdrawal | null;
  health?: ReactiveHealth;
  checkingHealth?: boolean;
  onAction(action: PlanAction): void;
}

export function VaultList({ plan, now, canManage, withdrawal, health, checkingHealth, onAction }: Props) {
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
          const paid = vault.state === 'paid';
          return (
            <li key={chain} className="pn-vault">
              <div className="pn-vault__head">
                <div className="pn-vault__name">
                  <ChainBadge chain={chain} size="md" />
                  <div>
                    <div className="pn-vault__title-row">
                      <strong>{networks[chain].label}</strong>
                      {paid && (
                        <span className="pn-vault__settled">
                          <Check size={11} aria-hidden />
                          Settled
                        </span>
                      )}
                    </div>
                    <p className="pn-note">{vaultCaption(plan, vault)}</p>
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
              {(canDeposit || canWithdraw || canFund) && (
                <div className="pn-actions pn-vault__buttons">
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
