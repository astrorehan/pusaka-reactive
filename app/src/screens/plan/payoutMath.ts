import { availableShares, bequestAmount } from '../../lib/pusaka/math';
import type { Heir, Plan, Vault } from '../../lib/pusaka/types';

export interface HeirVaultShare {
  chain: Vault['chain'];
  amount: bigint | null;
  deferred: boolean;
  settled: boolean;
}

export function vaultHeirPayment(plan: Plan, vault: Vault, heir: Heir, index: number): { amount: bigint | null; deferred: boolean } {
  if (vault.state !== 'paid') return { amount: null, deferred: false };
  const recorded = vault.payments?.[heir.address.toLowerCase()];
  if (recorded) return { amount: recorded.amount, deferred: recorded.deferred };
  if (vault.paid !== null) {
    const shares = availableShares(vault.paid, plan.heirs, plan.bequest?.share);
    return { amount: shares[index] ?? null, deferred: false };
  }
  return { amount: null, deferred: false };
}

export function vaultBequestPayment(plan: Plan, vault: Vault): { amount: bigint | null; deferred: boolean } {
  if (!plan.bequest || vault.state !== 'paid') return { amount: null, deferred: false };
  const recorded = vault.payments?.[plan.bequest.recipient.toLowerCase()];
  if (recorded) return { amount: recorded.amount, deferred: recorded.deferred };
  if (vault.paid !== null) {
    return { amount: bequestAmount(vault.paid, plan.bequest.share), deferred: false };
  }
  return { amount: null, deferred: false };
}

export function heirChainPayments(plan: Plan, heir: Heir, index: number): HeirVaultShare[] {
  return plan.vaults.map((vault) => {
    const { amount, deferred } = vaultHeirPayment(plan, vault, heir, index);
    return {
      chain: vault.chain,
      amount,
      deferred,
      settled: vault.state === 'paid',
    };
  });
}

export function sumKnownAmounts(values: Array<bigint | null>): bigint | null {
  if (values.length === 0 || values.some((value) => value === null)) return null;
  return values.reduce<bigint>((sum, value) => sum + (value ?? 0n), 0n);
}

export function totalAllocatedEth(plan: Plan): bigint | null {
  const paidVaults = plan.vaults.filter((vault) => vault.state === 'paid');
  if (paidVaults.length === 0) return null;
  return sumKnownAmounts(paidVaults.map((vault) => vault.paid));
}
