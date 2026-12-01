import { maxUint256, parseEther } from 'viem';
import type { Heir, Plan } from './types';

export function parseFunding(value: string): bigint | null {
  const clean = value.trim();
  if (!/^(?:\d{1,60}(?:\.\d{0,18})?|\.\d{1,18})$/.test(clean)) return null;
  const wei = parseEther(clean);
  return wei > 0n && wei <= maxUint256 ? wei : null;
}

export function availableShares(amount: bigint, heirs: Pick<Heir, 'share'>[]) {
  const total = heirs.reduce((sum, heir) => sum + heir.share, 0n);
  if (total <= 0n) return [];
  let remaining = amount;
  return heirs.map(({ share }, i) => {
    if (i === heirs.length - 1) return remaining;
    const part = (amount * share) / total;
    remaining -= part;
    return part;
  });
}

export const unixNow = () => Math.floor(Date.now() / 1000);

export function reviewDeadline(plan: Plan) {
  return plan.claimOpenedAt === null ? null : plan.claimOpenedAt + plan.reviewPeriod;
}
