import { formatUnits } from 'viem';
import { shortAddress } from '../../lib/format';
import { inactivityDeadline, reviewDeadline } from '../../lib/pusaka/math';
import { heirName } from '../../lib/pusaka/names';
import type { Plan, Vault } from '../../lib/pusaka/types';
import { formatDateTime } from './time';

const STATUS_LABEL = {
  active: 'Active',
  review: 'Payout countdown',
  distributed: 'Home payout complete',
  closed: 'Plan closed',
  unknown: 'Status unavailable',
} as const;

/** The heir's name from the plan or this browser, if either has one. */
export function knownHeirName(plan: Plan, heir: { address: string; name?: string }) {
  return heir.name?.trim() || heirName(plan.id, heir.address);
}

/** Name to list an heir under, falling back to the short address. */
export function heirLabel(plan: Plan, heir: { address: string; name?: string }) {
  return knownHeirName(plan, heir) ?? shortAddress(heir.address);
}

/** Token amount with at most six decimals, e.g. `12.5 USDC`. */
export function formatToken(value: bigint, decimals: number, symbol: string) {
  const [whole, fraction = ''] = formatUnits(value, decimals).split('.');
  if (fraction.length <= 6) return (fraction ? whole + '.' + fraction : whole) + ' ' + symbol;
  return whole === '0' && /^0{6}/.test(fraction) ? '< 0.000001 ' + symbol : '≈ ' + whole + '.' + fraction.slice(0, 6) + ' ' + symbol;
}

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
  if (plan.status === 'distributed') return 'Paid after the Base payout (cross-chain callback on its way)';
  if (plan.status === 'review') {
    const end = reviewDeadline(plan);
    if (end === null) return 'After the review period';
    return end > now ? `After ${formatDateTime(end * 1000)}, unless the owner stops it` : 'Review ended. The automatic payout is on its way.';
  }
  const earliest = Math.max(now, inactivityDeadline(plan)) + plan.reviewPeriod;
  return `From around ${formatDateTime(earliest * 1000)} if inactivity continues.`;
}
