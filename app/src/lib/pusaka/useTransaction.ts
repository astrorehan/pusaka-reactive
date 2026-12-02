import { useRef, useState } from 'react';
import type { Address, Hash } from 'viem';
import { actionTransactionKey } from './actions';
import { FailedTransaction, transactionError } from './adapter';
import type { Plan, PlanAction, VaultNetwork } from './types';

function pendingHash(key: string | undefined): Hash | null {
  if (!key) return null;
  try {
    const hash = sessionStorage.getItem(key);
    return hash && /^0x[\da-f]{64}$/i.test(hash) ? hash as Hash : null;
  } catch { return null; }
}

export function pendingAction(plan: Plan, action: PlanAction, network: VaultNetwork, heir?: Address) {
  return !plan.demo && pendingHash(actionTransactionKey(plan, action, network, heir)) !== null;
}

export function useTransaction(key?: string) {
  const [hash, setHash] = useState(() => pendingHash(key));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  function persist(value: Hash | null) {
    setHash(value);
    if (!key) return;
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch { /* Receipt checks still work in the current view. */ }
  }

  async function run<T>(submit: () => Promise<Hash>, confirm: (hash: Hash, replace: (value: Hash) => void) => Promise<T>) {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    setError(null);
    let submitted = hash ?? pendingHash(key);
    try {
      if (!submitted) submitted = await submit();
      persist(submitted);
      const result = await confirm(submitted, persist);
      persist(null);
      return result;
    } catch (error) {
      if (error instanceof FailedTransaction) persist(null);
      setError(transactionError(error));
      return undefined;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return { hash, busy, error, run };
}
