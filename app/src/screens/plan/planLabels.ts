import { inactivityDeadline, reviewDeadline } from '../../lib/pusaka/math';
import type { Plan, Vault } from '../../lib/pusaka/types';
import { formatDateTime } from './time';

const STATUS_LABEL = {
  active: 'Active',
  review: 'Claim under review',
  distributed: 'Home payout complete',
  closed: 'Plan closed',
  unknown: 'Status unavailable',
} as const;

export function statusLabel(plan: Plan) {
  if (plan.status === 'distributed' && plan.vaults.every((vault) => vault.state === 'paid')) {
    return plan.vaults.length > 1 ? 'Both payouts complete' : 'Payout complete';
  }
  return STATUS_LABEL[plan.status];
}

export function payoutTiming(plan: Plan, vault: Vault, now: number) {
  if (vault.state === 'paid') return 'Payout processed';
  if (plan.status === 'closed') return 'Plan closed';
  if (plan.status === 'unknown' || vault.state === 'unknown') return 'Timing unavailable';
  if (plan.status === 'distributed') return 'Awaiting the cross-chain callback';
  if (plan.status === 'review') {
    const end = reviewDeadline(plan);
    if (end === null) return 'After the review period';
    return end > now ? `After ${formatDateTime(end * 1000)}` : 'Review ended. Awaiting Reactive.';
  }
  const earliest = Math.max(now, inactivityDeadline(plan)) + plan.reviewPeriod;
  return `From around ${formatDateTime(earliest * 1000)} if inactivity continues.`;
}
