import { isAddressEqual, type Address } from 'viem';
import { sharePercent } from '../../lib/format';
import { demoContacts, demoHeirs } from '../../lib/pusaka/demo';
import type { Role } from '../../lib/pusaka/forMe';
import { availableShares, bequestAmount, inactivityDeadline, MAX_BEQUEST_SHARE, reviewDeadline, WAD } from '../../lib/pusaka/math';
import type { Plan, PlanStatus } from '../../lib/pusaka/types';
import { sumKnownAmounts, vaultBequestPayment, vaultHeirPayment } from '../plan/payoutMath';
import { countdown, formatDateTime } from '../plan/time';

export const ROLE_LABEL: Record<Role, string> = {
  heir: 'Heir',
  bequest: 'Bequest recipient',
  contact: 'Trusted contact',
};

const STATUS: Record<PlanStatus, string> = {
  active: 'Active',
  review: 'Payout countdown',
  distributed: 'Paid',
  closed: 'Closed',
  unknown: 'Status unavailable',
};

export function statusText(plan: Plan) {
  if (plan.status === 'distributed' && plan.vaults.some((vault) => vault.state !== 'paid')) return 'Paying out';
  return STATUS[plan.status];
}

/** One line about the next deadline, in the plan's own clock. */
export function deadlineText(plan: Plan, now: number) {
  switch (plan.status) {
    case 'active': {
      const deadline = inactivityDeadline(plan);
      return deadline > now
        ? { label: 'Owner check-in due in', value: countdown(deadline - now).phrase, at: deadline }
        : { label: 'Check-in deadline', value: 'Passed. The payout countdown can start now.', at: deadline };
    }
    case 'review': {
      const end = reviewDeadline(plan);
      if (end === null) return { label: 'Countdown ends', value: 'After the review period', at: null };
      return end > now
        ? { label: 'Payout countdown ends in', value: countdown(end - now).phrase, at: end }
        : { label: 'Countdown ended', value: 'Waiting for the automatic payout', at: end };
    }
    case 'distributed':
      return { label: 'Payout', value: plan.vaults.every((vault) => vault.state === 'paid') ? 'Complete' : 'Waiting for the Unichain vault', at: null };
    case 'closed':
      return { label: 'Payout', value: 'None. The owner closed this plan.', at: null };
    default:
      return { label: 'Deadline', value: 'Unavailable', at: null };
  }
}

export function formatDeadline(at: number | null) {
  return at === null ? null : formatDateTime(at * 1000);
}

export interface ShareEstimate {
  percent: string;
  /** Sum across the plan's vaults; null when a balance is unknown or the plan was closed. */
  amount: bigint | null;
  received: boolean;
  afterBequest: boolean;
}

/** The wallet's share as an heir or bequest recipient, using the same split the payout uses. */
export function shareEstimate(plan: Plan, wallet: Address, role: 'heir' | 'bequest'): ShareEstimate | null {
  const index = plan.heirs.findIndex((heir) => isAddressEqual(heir.address, wallet));
  const bequest = role === 'bequest' && plan.bequest && isAddressEqual(plan.bequest.recipient, wallet) ? plan.bequest : undefined;
  if (role === 'heir' ? index < 0 : !bequest) return null;

  const total = plan.heirs.reduce((sum, heir) => sum + heir.share, 0n);
  const percent = bequest ? bequest.share === MAX_BEQUEST_SHARE ? '⅓' : `${sharePercent(bequest.share, WAD)}%`
    : `${sharePercent(plan.heirs[index].share, total)}%`;
  const received = plan.vaults.length > 0 && plan.vaults.every((vault) => vault.state === 'paid');
  const amounts = plan.status === 'closed' ? [null] : plan.vaults.map((vault) => {
    if (vault.state === 'paid') {
      return (bequest ? vaultBequestPayment(plan, vault) : vaultHeirPayment(plan, vault, plan.heirs[index], index)).amount;
    }
    if (vault.state === 'unknown' || vault.state === 'released' || vault.balance === null) return null;
    return bequest ? bequestAmount(vault.balance, bequest.share)
      : availableShares(vault.balance, plan.heirs, plan.bequest?.share)[index] ?? null;
  });
  return { percent, amount: sumKnownAmounts(amounts), received, afterBequest: !bequest && !!plan.bequest };
}

/** Sample wallets for the example: one heir and one trusted contact of the demo plan. */
export const EXAMPLE_VIEWERS = [
  { id: 'heir', label: 'Heir', name: demoHeirs[0].name, address: demoHeirs[0].address },
  { id: 'contact', label: 'Trusted contact', name: 'Contact 1', address: demoContacts[0] },
] as const;
