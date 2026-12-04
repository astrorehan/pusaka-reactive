// On-chain facts the docs show: the deployed contracts and the recorded testnet run.
import type { Address, Hash } from 'viem';
import { callbackProxies } from '../../lib/pusaka/chains';
import { recordedLoops, recordedPlan } from '../../lib/pusaka/recordedDemo';
import { heirColor } from '../../lib/format';
import type { LoopKind, Network } from '../../lib/pusaka/types';
import { EMPTY_FAMILY, faraid, type Family } from '../create/faraid';

export interface DeployedContract { name: string; chain: Network; address: Address; note: string }

export const CONTRACTS: DeployedContract[] = [
  { name: 'PusakaRegistry', chain: 'base', address: '0x0BCC409C825232318e24e9cA5203E3D64BD10832', note: 'Registers plans and asks for the Unichain vault' },
  { name: 'PlanDeployer', chain: 'base', address: '0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4', note: 'Deploys each plan for the registry' },
  { name: 'PusakaPlan', chain: 'base', address: recordedPlan, note: 'One per plan; this is the recorded one' },
  { name: 'SatelliteFactory', chain: 'unichain', address: '0xd0727F792300c8Bd25a29fd00A181297CEcE94E5', note: 'Creates Unichain vaults for Reactive' },
  { name: 'SatelliteVault', chain: 'unichain', address: '0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D', note: 'One per linked plan; this is the recorded one' },
  { name: 'PusakaReactive', chain: 'lasna', address: '0xE6d902B18B6F2De6063b54af308F0B4b6AD53538', note: 'Watches both chains and sends every callback' },
];

export const PROXIES: { chain: 'base' | 'unichain'; address: Address }[] = [
  { chain: 'base', address: callbackProxies.base },
  { chain: 'unichain', address: callbackProxies.unichain },
];

export const LOOP_TITLES: Record<LoopKind, string> = {
  vault: 'Vault on Unichain',
  heartbeat: 'Proof of life',
  claim: 'Claim opens',
  payout: 'Home payout',
  satellite: 'Cross-chain payout',
};

export const LOOP_ORDER: LoopKind[] = ['vault', 'heartbeat', 'claim', 'payout', 'satellite'];

/** Chain names short enough for a label on a drawing. */
export const CHAIN_SHORT: Record<Network, string> = { base: 'Base', unichain: 'Unichain', lasna: 'Lasna' };

/** The run starts with the Base registration; every other time is seconds after it. */
export const RUN_START = recordedLoops.vault.origin.timestamp;

export interface RunEvent { loop: LoopKind; label: string; at: number; chain: Network; hash: Hash }

/** The moment each loop mattered: the registration, the owner's activity, then the three callbacks. */
export const RUN_EVENTS: RunEvent[] = ([
  ['vault', 'Plan registered', 'origin'],
  ['heartbeat', 'Owner active on Unichain', 'origin'],
  ['claim', 'Claim opened', 'callback'],
  ['payout', 'Heirs paid on Base', 'callback'],
  ['satellite', 'Heirs paid on Unichain', 'callback'],
] as const).map(([loop, label, hop]) => {
  const { chain, hash, timestamp } = recordedLoops[loop][hop];
  return { loop, label, at: timestamp - RUN_START, chain, hash };
});

export const RUN_LENGTH = RUN_EVENTS[RUN_EVENTS.length - 1].at;

/** Seconds between the Base payout and the Unichain payout in the recorded run. */
export const PAYOUT_GAP = recordedLoops.satellite.callback.timestamp - recordedLoops.payout.callback.timestamp;

/** Seconds as minutes and seconds, the way the run's timeline shows them: 275 is "4:35". */
export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Seconds from a loop's first transaction to its callback. */
export function loopSeconds(loop: LoopKind) {
  const trace = recordedLoops[loop];
  return trace.callback.timestamp - trace.origin.timestamp;
}

/** The recorded plan's family: a wife, a son, a daughter and the mother, under faraid, after a 10% bequest. */
export const RECORDED_FAMILY: Family = { ...EMPTY_FAMILY, spouse: 'wife', wives: 1, mother: true, sons: 1, daughters: 1 };
export const RECORDED_BEQUEST = 0.1;

export interface SplitPart { label: string; share: number }

/** Each heir's part of the whole estate in the recorded run, worked out by the same faraid code the wizard uses. */
export function recordedSplit(): SplitPart[] {
  const result = faraid(RECORDED_FAMILY);
  if (!result.ok) return [];
  const total = Number(result.total);
  return result.heirs.map((heir) => ({ label: heir.label, share: (Number(heir.share) / total) * (1 - RECORDED_BEQUEST) }));
}

/** "42.5%", with no trailing zeros. */
export function percent(share: number) {
  return `${Number((share * 100).toFixed(2))}%`;
}

export interface PayoutPart extends SplitPart { color: string }

/** The recorded payout in the order it is paid, the bequest first, in the colours the plan page uses. */
export function recordedParts(): PayoutPart[] {
  return [
    { label: 'Bequest', share: RECORDED_BEQUEST, color: 'var(--gold)' },
    ...recordedSplit().map((part, index) => ({ ...part, color: heirColor(index) })),
  ];
}
