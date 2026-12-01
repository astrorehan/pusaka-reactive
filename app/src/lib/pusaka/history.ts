import { isAddressEqual, parseEventLogs, type Address, type Hash } from 'viem';
import { planAbi, satelliteAbi } from './abi';
import { addressFrom, clients, reactiveContract } from './chains';
import type { Hop, LoopKind, LoopTrace, Network, Plan } from './types';

const RECENT_BLOCKS = 3_600n;
const LOG_BATCH = 1_200n;
const evidenceUrl: string | undefined = import.meta.env.VITE_LOOP_EVIDENCE_URL;
const kinds: readonly LoopKind[] = ['heartbeat', 'claim', 'payout', 'satellite'];

const startOf = (tip: bigint) => tip > RECENT_BLOCKS ? tip - RECENT_BLOCKS : 0n;

function ranges(tip: bigint) {
  const pages: { fromBlock: bigint; toBlock: bigint }[] = [];
  for (let from = startOf(tip); from <= tip; from += LOG_BATCH) {
    pages.push({ fromBlock: from, toBlock: from + LOG_BATCH - 1n < tip ? from + LOG_BATCH - 1n : tip });
  }
  return pages;
}

function callbackKind(event: ReturnType<typeof parseEventLogs<typeof planAbi>>[number]): LoopKind | null {
  if (event.eventName === 'Heartbeat' && event.args.automatic) return 'heartbeat';
  if (event.eventName === 'ClaimOpened' && !event.args.byContacts) return 'claim';
  return event.eventName === 'Distributed' ? 'payout' : null;
}

type BlockTime = (chain: Network, block: Hash) => Promise<number | null>;

async function baseCallbacks(address: Address, blockTime: BlockTime) {
  const client = clients.base;
  const tip = await client.getBlockNumber();
  const logs = (await Promise.all(ranges(tip).map((page) =>
    client.getContractEvents({ address, abi: planAbi, strict: true, ...page }),
  ))).flat();
  return Promise.all(logs.flatMap((event) => {
    const kind = callbackKind(event);
    return kind ? [blockTime('base', event.blockHash).then((timestamp): LoopTrace => ({
      id: `${kind}:${event.transactionHash}`,
      kind,
      callback: { chain: 'base', hash: event.transactionHash, timestamp },
    }))] : [];
  }));
}

async function satelliteCallbacks(address: Address, blockTime: BlockTime) {
  const client = clients.unichain;
  const tip = await client.getBlockNumber();
  const logs = (await Promise.all(ranges(tip).map((page) =>
    client.getContractEvents({ address, abi: satelliteAbi, eventName: 'PaidOut', strict: true, ...page }),
  ))).flat();
  return Promise.all(logs.map(async (event): Promise<LoopTrace> => ({
    id: `satellite:${event.transactionHash}`,
    kind: 'satellite',
    callback: { chain: 'unichain', hash: event.transactionHash, timestamp: await blockTime('unichain', event.blockHash) },
  })));
}

type EvidenceHop = { chain: Network; hash: Hash };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function evidenceHop(value: unknown, chains: Network[]): EvidenceHop | null {
  const { chain, hash } = record(value);
  if (!chains.some((allowed) => allowed === chain) || typeof hash !== 'string' || !/^0x[\da-f]{64}$/i.test(hash)) return null;
  return { chain: chain as Network, hash: hash.toLowerCase() as Hash };
}

async function evidenceTraces(plan: Plan, blockTime: BlockTime, signal: AbortSignal) {
  if (!evidenceUrl) return [];
  const response = await fetch(evidenceUrl, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error('The loop evidence feed is unavailable.');
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error('The loop evidence feed has an invalid format.');
  const base = plan.vaults[0].address;
  const satellite = plan.vaults.find(({ chain }) => chain === 'unichain')?.address;

  const entries = data.flatMap((item) => {
    const entry = record(item);
    const planAddress = addressFrom(typeof entry.plan === 'string' ? entry.plan : undefined);
    const kind = kinds.find((candidate) => candidate === entry.kind);
    if (!planAddress || !isAddressEqual(base, planAddress) || !kind || (kind === 'satellite' && !satellite)) return [];
    const origin = evidenceHop(entry.origin, kind === 'heartbeat' ? ['base', 'unichain'] : kind === 'satellite' ? ['base'] : ['lasna']);
    const reactive = evidenceHop(entry.reactive, ['lasna']);
    const callback = evidenceHop(entry.callback, kind === 'satellite' ? ['unichain'] : ['base']);
    return origin && reactive && callback ? [{ kind, origin, reactive, callback }] : [];
  });
  const results = await Promise.allSettled(entries.map(async ({ kind, origin, reactive, callback }): Promise<LoopTrace> => {
    const destination = kind === 'satellite' ? satellite! : base;
    const receipt = await clients[callback.chain].getTransactionReceipt({ hash: callback.hash });
    const logs = receipt.logs.filter((log) => isAddressEqual(log.address, destination));
    const validCallback = kind === 'satellite'
      ? parseEventLogs({ abi: satelliteAbi, eventName: 'PaidOut', logs }).length > 0
      : parseEventLogs({ abi: planAbi, logs }).some((event) => callbackKind(event) === kind);
    if (receipt.status !== 'success' || !validCallback) throw new Error('The callback does not match the plan.');

    const readHop = async (hop: EvidenceHop): Promise<Hop> => {
      const upstream = await clients[hop.chain].getTransactionReceipt({ hash: hop.hash });
      if (upstream.status !== 'success') throw new Error('The upstream transaction reverted.');
      return { ...hop, timestamp: await blockTime(hop.chain, upstream.blockHash) };
    };
    const [originHop, reactiveHop, timestamp] = await Promise.all([
      readHop(origin), readHop(reactive), blockTime(callback.chain, receipt.blockHash),
    ]);
    if (reactiveContract) {
      const transaction = await clients.lasna.getTransaction({ hash: reactive.hash });
      if (!transaction.to || !isAddressEqual(reactiveContract, transaction.to)) throw new Error('The Reactive transaction belongs to another contract.');
    }
    return { id: `${kind}:${callback.hash}`, kind, origin: originHop, reactive: reactiveHop, callback: { ...callback, timestamp } };
  }));
  if (entries.length && results.every((result) => result.status === 'rejected')) {
    throw new Error('The loop evidence could not be verified.');
  }
  return results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
}

export async function readLiveTimeline(plan: Plan, signal: AbortSignal) {
  const timeCache = new Map<string, Promise<number | null>>();
  const blockTime: BlockTime = (chain, blockHash) => {
    const key = `${chain}:${blockHash}`;
    const cached = timeCache.get(key);
    if (cached) return cached;
    const request = clients[chain].getBlock({ blockHash }).then((block) => Number(block.timestamp)).catch(() => null);
    timeCache.set(key, request);
    return request;
  };
  const satellite = plan.vaults.find(({ chain }) => chain === 'unichain');
  const results = await Promise.allSettled([
    baseCallbacks(plan.vaults[0].address, blockTime),
    satellite ? satelliteCallbacks(satellite.address, blockTime) : [],
    evidenceTraces(plan, blockTime, signal),
  ]);
  const traces = new Map<string, LoopTrace>();
  for (const result of results) {
    if (result.status === 'fulfilled') {
      for (const trace of result.value) traces.set(trace.id, trace);
    }
  }
  const home = Array.from(traces.values()).find(({ kind }) => kind === 'payout')?.callback;
  if (satellite && home) {
    const payouts = Array.from(traces.values()).filter(({ kind }) => kind === 'satellite');
    if (!payouts.length) traces.set('satellite:pending', { id: 'satellite:pending', kind: 'satellite', origin: home });
    else payouts.forEach((trace) => {
      if (!trace.origin) traces.set(trace.id, { ...trace, origin: home });
    });
  }
  return {
    traces: Array.from(traces.values()).sort((a, b) => (b.callback?.timestamp ?? b.origin?.timestamp ?? 0) - (a.callback?.timestamp ?? a.origin?.timestamp ?? 0)),
    incomplete: results.some((result) => result.status === 'rejected'),
  };
}
