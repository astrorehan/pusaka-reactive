import type { Address, Hash } from 'viem';

export type SplitMode = 'equal' | 'custom' | 'faraid';
export type PlanStatus = 'active' | 'review' | 'distributed' | 'closed' | 'unknown';
export type Network = 'base' | 'unichain' | 'lasna';
export type VaultNetwork = Exclude<Network, 'lasna'>;
export type PlanAction = 'checkIn' | 'confirmClaim' | 'cancelClaim';

export interface Heir {
  address: Address;
  share: bigint;
  name?: string;
}

export interface PlanInput {
  heirs: Heir[];
  split: SplitMode;
  witnesses: Address[];
  waitingPeriod: number;
  reviewPeriod: number;
  satellite: Address | null;
  funding: bigint;
}

export interface Witness {
  address: Address;
  confirmed: boolean;
}

export interface Vault {
  chain: VaultNetwork;
  address: Address;
  balance: bigint | null;
  paidOut: boolean | null;
  paid: bigint | null;
}

export interface Plan {
  id: string;
  owner: Address;
  heirs: Heir[];
  witnesses: Witness[];
  waitingPeriod: number;
  reviewPeriod: number;
  lastAlive: number;
  claimOpenedAt: number | null;
  status: PlanStatus;
  vaults: Vault[];
  demo: boolean;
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
