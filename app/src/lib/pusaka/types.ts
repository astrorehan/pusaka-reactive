import type { Address, Hash } from 'viem';

export type SplitMode = 'equal' | 'custom' | 'faraid';
export type PlanStatus = 'active' | 'review' | 'distributed' | 'closed' | 'unknown';
export type Network = 'base' | 'unichain' | 'lasna';
export type VaultNetwork = Exclude<Network, 'lasna'>;
export type PlanAction = 'checkIn' | 'confirmClaim' | 'cancelClaim';
export type Relation = 'husband' | 'wife' | 'father' | 'mother' | 'son' | 'daughter' | 'brother' | 'sister';

export interface Heir {
  address: Address;
  share: bigint;
  name?: string;
  relation?: Relation;
}

export interface PlanInput {
  heirs: Heir[];
  split: SplitMode;
  witnesses: Address[];
  waitingPeriod: number;
  reviewPeriod: number;
  useSatellite: boolean;
  funding: bigint;
  faraid?: { deceasedMale: boolean; siblings: number };
}

export interface Witness {
  address: Address;
  confirmed: boolean | null;
}

export interface Vault {
  chain: VaultNetwork;
  address: Address;
  balance: bigint | null;
  paidOut: boolean | null;
  paid: bigint | null;
  payments?: Record<string, { amount: bigint; deferred: boolean }>;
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
  claimOpenedAt: number | null;
  status: PlanStatus;
  vaults: Vault[];
  demo: boolean;
  bequestShare?: bigint;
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
