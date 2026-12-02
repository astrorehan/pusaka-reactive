import { maxUint256, parseEther } from 'viem';
import type { Heir, Plan } from './types';

export const WAD = 10n ** 18n;
export const MAX_BEQUEST_SHARE = WAD / 3n;

export function parseFunding(value: string): bigint | null {
  const clean = value.trim();
  if (!/^(?:\d{1,60}(?:\.\d{0,18})?|\.\d{1,18})$/.test(clean)) return null;
  const wei = parseEther(clean);
  return wei > 0n && wei <= maxUint256 ? wei : null;
}

export const bequestAmount = (amount: bigint, share: bigint) => (amount * share) / WAD;

export function availableShares(amount: bigint, heirs: Pick<Heir, 'share'>[], bequestShare = 0n) {
  const total = heirs.reduce((sum, heir) => sum + heir.share, 0n);
  if (total <= 0n) return [];
  const inherited = amount - bequestAmount(amount, bequestShare);
  let remaining = inherited;
  return heirs.map(({ share }, i) => {
    if (i === heirs.length - 1) return remaining;
    const part = (inherited * share) / total;
    remaining -= part;
    return part;
  });
}

export const unixNow = () => Math.floor(Date.now() / 1000);

export function reviewDeadline(plan: Plan) {
  return plan.reviewEndsAt ?? (plan.claimOpenedAt === null ? null : plan.claimOpenedAt + plan.reviewPeriod);
}

export const inactivityDeadline = (plan: Plan) => plan.deadline ?? plan.lastAlive + plan.waitingPeriod;
