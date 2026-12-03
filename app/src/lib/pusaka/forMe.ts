import { getAddress, isAddressEqual, padHex, toEventSelector, type Address } from 'viem';
import { registryAbi } from './abi';
import { clients, registry } from './chains';
import { logRanges } from './logRanges';
import type { Plan } from './types';

/** `recipient` comes from `HeirListed` (heirs and the bequest recipient), `contact` from `ContactListed`. */
export type ListingKind = 'recipient' | 'contact';
export type Role = 'heir' | 'bequest' | 'contact';

export interface Listing {
  plan: Address;
  kind: ListingKind;
  block: bigint;
}

export interface ListedPlan {
  plan: Address;
  kinds: ListingKind[];
  /** Block of the newest listing, used to show recently registered plans first. */
  block: bigint;
}

export interface ScanResult {
  listings: Listing[];
  fromBlock: bigint;
  toBlock: bigint;
  /** Requests that failed after the RPC answered the others. Their block ranges may hide listings. */
  failed: number;
  requests: number;
  /** True when the scan reached the registry's first block (or genesis when that block is unknown). */
  reachedStart: boolean;
}

/** About 24 minutes of Base Sepolia blocks (0.2 s each) per RPC scan step. */
export const SCAN_WINDOW = 7_200n;
/** Requests sent together, so a long scan does not hit the public RPC's rate limit all at once. */
const PARALLEL_REQUESTS = 12;
const ROLE_ORDER: Role[] = ['heir', 'bequest', 'contact'];

function configuredStart() {
  const value: unknown = import.meta.env.VITE_REGISTRY_BLOCK;
  return typeof value === 'string' && /^\d+$/.test(value.trim()) ? BigInt(value.trim()) : 0n;
}

/** The registry's deployment block, when the build knows it. Scans stop there. */
export const registryStartBlock = configuredStart();

async function settleInGroups<T>(tasks: (() => Promise<T>)[], size: number) {
  const results: PromiseSettledResult<T>[] = [];
  for (let index = 0; index < tasks.length; index += size) {
    results.push(...await Promise.allSettled(tasks.slice(index, index + size).map((task) => task())));
  }
  return results;
}

const EXPLORER_API = 'https://base-sepolia.blockscout.com/api';
const listingTopics = {
  recipient: toEventSelector('HeirListed(address,address)'),
  contact: toEventSelector('ContactListed(address,address)'),
} as const;

/**
 * Reads every listing since the registry's first block in two requests to the Blockscout logs API, which has no
 * block range limit. Base Sepolia makes about 432,000 blocks a day, so the RPC scan below is only a fallback.
 */
async function explorerListings(address: Address, wallet: Address): Promise<Listing[]> {
  const pages = await Promise.all((Object.keys(listingTopics) as ListingKind[]).map(async (kind) => {
    const query = new URLSearchParams({
      module: 'logs', action: 'getLogs', fromBlock: String(registryStartBlock), toBlock: 'latest', address,
      topic0: listingTopics[kind], topic0_2_opr: 'and', topic2: padHex(wallet.toLowerCase() as Address, { size: 32 }),
    });
    const response = await fetch(`${EXPLORER_API}?${query}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error('Explorer logs unavailable.');
    const body: { status?: string; message?: string; result?: unknown } = await response.json();
    // Blockscout answers "No logs found" with status 0 and an empty result.
    if (!Array.isArray(body.result)) throw new Error('Explorer logs unavailable.');
    if (body.result.length >= 1_000) throw new Error('Too many listings for one explorer page.');
    return (body.result as { topics: (string | null)[]; blockNumber: string }[]).map((log): Listing => ({
      plan: getAddress(`0x${log.topics[1]!.slice(-40)}`), kind, block: BigInt(log.blockNumber),
    }));
  }));
  return pages.flat();
}

/**
 * Reads the registry listings that name `wallet`. The first call (no `toBlock`) asks the explorer for the registry's
 * whole history; if that fails, it falls back to one RPC window of blocks ending at `toBlock` (the chain tip when omitted).
 * The window is split into the Base RPC's maximum `eth_getLogs` range, and failed ranges are counted rather than thrown.
 */
export async function scanListings(wallet: Address, toBlock?: bigint): Promise<ScanResult> {
  if (!registry) throw new Error('A Base Sepolia registry address is required to look up plans.');
  const address = registry;
  const client = clients.base;
  const tip = toBlock ?? await client.getBlockNumber();
  if (toBlock === undefined && registryStartBlock > 0n) {
    const listings = await explorerListings(address, wallet).catch(() => null);
    if (listings) return { listings, fromBlock: registryStartBlock, toBlock: tip, failed: 0, requests: 2, reachedStart: true };
  }
  const floor = registryStartBlock;
  if (tip < floor) return { listings: [], fromBlock: floor, toBlock: tip, failed: 0, requests: 0, reachedStart: true };
  const start = tip - floor + 1n > SCAN_WINDOW ? tip - SCAN_WINDOW + 1n : floor;

  const tasks = logRanges('base', tip, start).flatMap((range) => [
    () => client.getContractEvents({ address, abi: registryAbi, eventName: 'HeirListed', args: { recipient: wallet }, strict: true, ...range })
      .then((logs) => logs.map((log): Listing => ({ plan: getAddress(log.args.plan), kind: 'recipient', block: log.blockNumber }))),
    () => client.getContractEvents({ address, abi: registryAbi, eventName: 'ContactListed', args: { contact: wallet }, strict: true, ...range })
      .then((logs) => logs.map((log): Listing => ({ plan: getAddress(log.args.plan), kind: 'contact', block: log.blockNumber }))),
  ]);
  const results = await settleInGroups(tasks, PARALLEL_REQUESTS);
  const failed = results.filter((result) => result.status === 'rejected').length;
  if (tasks.length > 0 && failed === tasks.length) throw (results[0] as PromiseRejectedResult).reason;
  return {
    listings: results.flatMap((result) => result.status === 'fulfilled' ? result.value : []),
    fromBlock: start,
    toBlock: tip,
    failed,
    requests: tasks.length,
    reachedStart: start <= floor,
  };
}

/** One entry per plan, newest registration first. A plan can list the same wallet as an heir and as a contact. */
export function groupListings(listings: Listing[]): ListedPlan[] {
  const plans = new Map<string, ListedPlan>();
  for (const listing of listings) {
    const key = listing.plan.toLowerCase();
    const entry = plans.get(key);
    if (!entry) {
      plans.set(key, { plan: getAddress(listing.plan), kinds: [listing.kind], block: listing.block });
      continue;
    }
    if (!entry.kinds.includes(listing.kind)) entry.kinds.push(listing.kind);
    if (listing.block > entry.block) entry.block = listing.block;
  }
  return [...plans.values()]
    .map((entry) => ({ ...entry, kinds: entry.kinds.slice().sort() }))
    .sort((a, b) => (a.block === b.block ? a.plan.localeCompare(b.plan) : a.block > b.block ? -1 : 1));
}

/** The wallet's roles in the plan as it stands now. The registry logs only record the plan as registered. */
export function planRoles(plan: Pick<Plan, 'heirs' | 'bequest' | 'witnesses'>, wallet: Address): Role[] {
  const roles: Role[] = [];
  if (plan.heirs.some((heir) => isAddressEqual(heir.address, wallet))) roles.push('heir');
  if (plan.bequest && plan.bequest.share > 0n && isAddressEqual(plan.bequest.recipient, wallet)) roles.push('bequest');
  if (plan.witnesses.some((contact) => isAddressEqual(contact.address, wallet))) roles.push('contact');
  return roles;
}

/**
 * Roles to show for a listed plan. With the plan loaded, its current heirs, bequest and contacts decide.
 * Without it, `HeirListed` cannot tell an heir from the bequest recipient, so it reads as an heir until the plan loads.
 */
export function mergeRoles(listed: Pick<ListedPlan, 'kinds'>, wallet: Address, plan?: Pick<Plan, 'heirs' | 'bequest' | 'witnesses'>): Role[] {
  if (plan) return planRoles(plan, wallet);
  const roles = listed.kinds.map((kind): Role => kind === 'recipient' ? 'heir' : 'contact');
  return ROLE_ORDER.filter((role) => roles.includes(role));
}
