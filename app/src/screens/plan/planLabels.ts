import { reviewDeadline } from '../../lib/pusaka/math';
import type { Plan, Vault } from '../../lib/pusaka/types';
import { formatDateTime } from './time';

export const STATUS_LABEL = {
  active: 'Active',
  review: 'Claim under review',
  distributed: 'Home payout complete',
  closed: 'Plan closed',
  unknown: 'Status unavailable',
} as const;

export function payoutTiming(plan: Plan, vault: Vault, now: number) {
  if (vault.paidOut) return 'Paid';
  if (plan.status === 'closed') return 'Plan closed';
  if (plan.status === 'unknown' || (plan.status === 'distributed' && vault.paidOut === null)) return 'Timing unavailable';
  if (plan.status === 'distributed') return 'Awaiting the cross-chain callback';
  if (plan.status === 'review') {
    const end = reviewDeadline(plan);
    if (end === null) return 'After the review period';
    return end > now ? `After ${formatDateTime(end * 1000)}` : 'Review ended. Awaiting Reactive.';
  }
  const earliest = Math.max(now, plan.lastAlive + plan.waitingPeriod) + plan.reviewPeriod;
  return `Around ${formatDateTime(earliest * 1000)} if inactivity continues. Two contacts can open a claim earlier.`;
}
