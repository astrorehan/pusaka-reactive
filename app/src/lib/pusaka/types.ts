import type { Address, Hash } from 'viem';

export type SplitMode = 'equal' | 'custom' | 'faraid';
export type PlanStatus = 'active' | 'review' | 'distributed' | 'closed' | 'unknown';
export type Network = 'base' | 'unichain' | 'lasna';
export type VaultNetwork = Exclude<Network, 'lasna'>;
/**
 * Vault-level actions. `checkIn` on Unichain calls `SatelliteVault.checkIn()`; Reactive relays it to Base.
 * `pledge` approves `token` to the vault so the payout collects it from the owner's wallet; `revoke` sets the
 * allowance back to zero. Both need `token`.
 */
export type VaultAction = {
  kind: 'deposit' | 'fees' | 'withdraw' | 'recover' | 'checkIn' | 'pledge' | 'revoke';
  chain: VaultNetwork;
  token?: Address;
};
/** `openClaim` calls the public `triggerPublic()` on Base; anyone may send it once the deadline has passed. */
export type PlanAction = 'checkIn' | 'confirmClaim' | 'cancelPlan' | 'finalizePayout' | 'openClaim' | VaultAction;
export type Relation = 'husband' | 'wife' | 'father' | 'mother' | 'son' | 'daughter' | 'brother' | 'sister';
export type ReactiveHealthState = 'healthy' | 'underfunded' | 'debt' | 'inactive' | 'unknown';

export interface Heir {
  address: Address;
  share: bigint;
  name?: string;
  relation?: Relation;
}

export interface Bequest {
  recipient: Address;
  share: bigint;
}

export interface PlanInput {
  heirs: Heir[];
  split: SplitMode;
  witnesses: Address[];
  waitingPeriod: number;
  reviewPeriod: number;
  useSatellite: boolean;
  funding: bigint;
  /** ETH added on top of `funding` for the plan's Base callback fees. Defaults to `recommendedFeeReserve()`. */
  feeReserve?: bigint;
  bequest?: Bequest;
  faraid?: { deceasedMale: boolean; siblings: number };
}

export interface Witness {
  address: Address;
  confirmed: boolean | null;
}

export interface CallbackFunds {
  reserve: bigint;
  debt: bigint;
}

/** An allowlisted ERC-20 the vault can hold and pay out. */
export interface VaultToken {
  address: Address;
  symbol: string;
  decimals: number;
  /** Held by the vault itself. */
  balance: bigint | null;
  /** `pledged(token)`: min(allowance, owner balance), collected from the owner's wallet at payout. */
  pledged: bigint | null;
  /** Raw allowance the owner gave the vault. */
  allowance: bigint | null;
}

export interface Vault {
  chain: VaultNetwork;
  address: Address;
  balance: bigint | null;
  /**
   * `pending`: the Unichain vault was requested in the Base registration and Reactive has not created it yet.
   * Its address is already final and can receive ETH or tokens.
   */
  state: 'open' | 'paid' | 'released' | 'pending' | 'unknown';
  tokens?: VaultToken[];
  callbackFunds?: CallbackFunds;
  paid: bigint | null;
  payoutHash?: Hash;
  payments?: Record<string, { amount: bigint; deferred: boolean }>;
}

export interface ReactiveHealth {
  state: ReactiveHealthState;
  lastReadAt: number;
  router: Address | null;
  registered: boolean | null;
  transferSubscriptions: boolean | null;
  cron: 'Cron100' | 'Cron1000' | 'Cron10000' | 'inactive' | null;
  balance: bigint | null;
  funds: CallbackFunds | null;
  callbacks: Partial<Record<VaultNetwork, CallbackFunds>>;
  feeBudgets: Partial<Record<Network, bigint>>;
  lowFunds: Network[];
}

export interface Plan {
  id: string;
  owner: Address;
  heirs: Heir[];
  witnesses: Witness[];
  witnessCount: number;
  waitingPeriod: number;
  reviewPeriod: number;
  lastAlive: number;
  observedAt?: number;
  deadline?: number;
  claimOpenedAt: number | null;
  reviewEndsAt?: number;
  claimReason?: 'inactivity' | 'contacts';
  status: PlanStatus;
  vaults: Vault[];
  demo: boolean;
  bequest?: Bequest;
}

export interface SatelliteWithdrawal {
  nonce: bigint;
  hash: Hash;
}

/** `vault`: the Base registration asks Reactive to create the linked Unichain vault. */
export type LoopKind = 'vault' | 'heartbeat' | 'claim' | 'payout' | 'satellite';

export interface Hop {
  chain: Network;
  hash?: Hash;
  timestamp: number | null;
}

export interface LoopTrace {
  id: string;
  kind: LoopKind;
  origin?: Hop;
  reactive?: Hop;
  callback?: Hop;
}
