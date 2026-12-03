import type { Address } from 'viem';
import { reviewDeadline } from './math';
import type { Plan, PlanAction, VaultNetwork } from './types';

export function actionNetwork(plan: Plan, action: PlanAction): VaultNetwork {
  if (typeof action === 'string' || (action.kind === 'withdraw' && plan.status === 'active')) return 'base';
  return action.chain;
}

export function actionTransactionKey(plan: Plan, action: PlanAction, network: VaultNetwork, heir?: Address) {
  const name = typeof action === 'string' ? action
    : [action.kind, action.chain, network, ...(action.token ? [action.token.toLowerCase()] : [])].join('-');
  return ['pusaka-action', plan.id.toLowerCase(), name, ...(heir ? [heir.toLowerCase()] : [])].join(':');
}

export function actionAvailable(plan: Plan, action: PlanAction, now: number) {
  const { status } = plan;
  if (action === 'checkIn') return status === 'active' || (status === 'review' && (reviewDeadline(plan) ?? 0) > now);
  if (action === 'confirmClaim' || action === 'cancelPlan') return status === 'active';
  if (action === 'finalizePayout') {
    const deadline = reviewDeadline(plan);
    return !plan.demo && status === 'review' && deadline !== null && now >= deadline;
  }
  if (action === 'openClaim') return !plan.demo && status === 'active' && plan.deadline !== undefined && now >= plan.deadline;
  if (typeof action === 'string') return false;

  const vault = plan.vaults.find(({ chain }) => chain === action.chain);
  if (!vault) return false;
  if (action.kind === 'recover') return vault.state === 'paid';
  if (action.kind === 'fees') {
    return ((vault.state === 'open' || vault.state === 'pending') && (status === 'active' || status === 'review' || vault.chain === 'unichain'))
      || (vault.state === 'unknown' && vault.chain === 'unichain' && status !== 'unknown');
  }
  const live = status === 'active' || status === 'review';
  // A pending Unichain vault already has its final address, so it can be funded before Reactive creates it.
  if (action.kind === 'deposit') return (vault.state === 'open' || vault.state === 'pending') && live;
  if (action.kind === 'checkIn') return vault.chain === 'unichain' && vault.state === 'open' && live;
  if (action.kind === 'pledge' || action.kind === 'revoke') {
    return !!action.token && (vault.state === 'open' || vault.state === 'pending') && live;
  }
  if (vault.balance === 0n) return false;
  return vault.chain === 'base' ? status === 'active' || status === 'closed'
    : (status === 'active' && vault.state === 'open') || (status === 'closed' && vault.state === 'released');
}
