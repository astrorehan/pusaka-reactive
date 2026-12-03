import type { Address, Hash } from 'viem';

export type SplitMode = 'equal' | 'custom' | 'faraid';
export type PlanStatus = 'active' | 'review' | 'distributed' | 'closed' | 'unknown';
export type Network = 'base' | 'unichain' | 'lasna';
export type VaultNetwork = Exclude<Network, 'lasna'>;
export type VaultAction = { kind: 'deposit' | 'fees' | 'withdraw' | 'recover'; chain: VaultNetwork };
export type PlanAction = 'checkIn' | 'confirmClaim' | 'cancelPlan' | 'finalizePayout' | VaultAction;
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

export interface Vault {
  chain: VaultNetwork;
  address: Address;
  balance: bigint | null;
  state: 'open' | 'paid' | 'released' | 'unknown';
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
  cron: 'Cron100' | 'Cron1000' | 'inactive' | null;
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

export type LoopKind = 'heartbeat' | 'claim' | 'payout' | 'satellite';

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
