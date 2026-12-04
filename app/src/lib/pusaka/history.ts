import {
  decodeFunctionData, isAddressEqual, padHex, parseEventLogs, toEventSelector, toFunctionSelector, toHex, zeroHash,
  type Address, type Hash,
} from 'viem';
import { planAbi, reactiveAbi, registryAbi, satelliteAbi, satelliteFactoryAbi } from './abi';
import { addressFrom, callbackProxies, clients, networks, reactiveContract, registry, satelliteFactory } from './chains';
import { baseLogs } from './baseLogs';
import { logRanges } from './logRanges';
import { inactivityDeadline, reviewDeadline } from './math';
import { recordedLoops, recordedPlan } from './recordedDemo';
import type { Hop, LoopKind, LoopTrace, Network, Plan } from './types';

const evidenceUrl: string | undefined = import.meta.env.VITE_LOOP_EVIDENCE_URL;
const selectors = {
  vault: toFunctionSelector('deployFor(address,bytes32,bytes)'),
  heartbeat: toFunctionSelector('heartbeat(address,uint64,uint256,bytes32)'),
  claim: toFunctionSelector('triggerByInactivity(address,uint64)'),
  payout: toFunctionSelector('finalize(address,uint64)'),
  satellite: toFunctionSelector('payout(address,bytes32,bytes32)'),
} as const;
const kinds = Object.keys(selectors) as LoopKind[];
const originNetworks: Record<LoopKind, readonly Network[]> = {
  vault: ['base'], heartbeat: ['base', 'unichain'], claim: ['lasna'], payout: ['lasna'], satellite: ['base'],
};
const networkFromId = (id: bigint) => (Object.keys(networks) as Network[]).find((key) => networks[key].chain.id === Number(id));
const traceId = (kind: LoopKind, hash: Hash) => `${kind}:${hash.toLowerCase()}`;

function callbackKind(event: ReturnType<typeof parseEventLogs<typeof planAbi>>[number]): LoopKind | null {
  if (event.eventName === 'Heartbeat' && event.args.originTxHash !== zeroHash) return 'heartbeat';
  if (event.eventName === 'ClaimOpened' && event.args.reason === 1) return 'claim';
  return event.eventName === 'Distributed' ? 'payout' : null;
}

type EvidenceHop = { chain: Network; hash: Hash };
type TimedHop = EvidenceHop & Hop;
/** Explorer logs carry no block hash, so a block is identified by hash when known and by number otherwise. */
type BlockRef = { blockHash: Hash | null; blockNumber: bigint | null };
type BlockTime = (chain: Network, block: BlockRef) => Promise<number | null>;
type ReadHop = (hop: EvidenceHop) => Promise<TimedHop>;
type CallbackTrace = LoopTrace & { callback: TimedHop; after?: number };
type Queued = { kind: LoopKind; reactive: TimedHop; origin?: EvidenceHop; used?: boolean };

async function baseCallbacks(plan: Plan, blockTime: BlockTime, readHop: ReadHop) {
  const address = plan.vaults[0].address;
  const client = clients.base;
  const tip = await client.getBlockNumber();
  const logs = parseEventLogs({ abi: planAbi, strict: true, logs: await baseLogs(address, tip) });
  const created = logs.find((event) => event.eventName === 'PlanCreated');
  // The plan is created inside the registration transaction, which is also the origin of the Unichain vault request.
  const registration: TimedHop | undefined = created
    ? { chain: 'base', hash: created.transactionHash, timestamp: await blockTime('base', created) } : undefined;
  let lastReviewEnd: number | undefined;
  let lastDeadline: number | undefined;
  const requests = logs.map(async (event): Promise<CallbackTrace | null> => {
    if (event.eventName === 'Heartbeat' || event.eventName === 'PlanCreated') lastDeadline = Number(event.args.deadline);
    let after: number | undefined;
    if (event.eventName === 'ClaimOpened') {
      after = Number(event.args.triggeredAt) === plan.claimOpenedAt ? inactivityDeadline(plan) : lastDeadline;
      lastReviewEnd = Number(event.args.reviewEndsAt);
    }
    if (event.eventName === 'Distributed') after = reviewDeadline(plan) ?? lastReviewEnd;
    const kind = callbackKind(event);
    if (!kind) return null;
    const hash = event.transactionHash;
    let origin: TimedHop | undefined;
    if (event.eventName === 'Heartbeat') {
      const chain = networkFromId(event.args.originChainId);
      if (chain) origin = await readHop({ chain, hash: event.args.originTxHash }).catch(() => ({ chain, hash: event.args.originTxHash, timestamp: null }));
    }
    return { id: traceId(kind, hash), kind, origin, after, callback: { chain: 'base', hash, timestamp: await blockTime('base', event) } };
  });
  return { traces: (await Promise.all(requests)).filter((trace) => trace !== null), registration };
}

const vaultCreatedTopic = toEventSelector('VaultCreated(address,address,bytes32,bytes32)');

/** The Unichain transaction in which Reactive's callback created `vault`, or null while it is still pending. */
async function vaultCreation(vault: Address, blockTime: BlockTime): Promise<TimedHop | null> {
  if (!satelliteFactory) return null;
  const factory = satelliteFactory;
  const query = new URLSearchParams({
    module: 'logs', action: 'getLogs', address: factory, fromBlock: '0', toBlock: 'latest',
    topic0: vaultCreatedTopic, topic0_1_opr: 'and', topic1: padHex(vault.toLowerCase() as Address, { size: 32 }),
  });
  // The explorer covers the vault's whole history in one request; the RPC fallback only sees the last hour.
  const fromExplorer = await fetch(`https://unichain-sepolia.blockscout.com/api?${query}`, { signal: AbortSignal.timeout(10_000) })
    .then(async (response) => {
      const body: { result?: unknown } = await response.json();
      if (!response.ok || !Array.isArray(body.result)) throw new Error('Explorer logs unavailable.');
      const [log] = body.result as { transactionHash: Hash; timeStamp: string }[];
      return log ? { chain: 'unichain' as const, hash: log.transactionHash, timestamp: Number(BigInt(log.timeStamp)) } : null;
    }).catch(() => undefined);
  if (fromExplorer) return fromExplorer;
  const fromRpc = async (): Promise<TimedHop | null> => {
    const tip = await clients.unichain.getBlockNumber();
    const logs = (await Promise.all(logRanges('unichain', tip).map((page) => clients.unichain.getContractEvents({
      address: factory, abi: satelliteFactoryAbi, eventName: 'VaultCreated', args: { vault }, strict: true, ...page,
    })))).flat();
    const [event] = logs;
    return event ? { chain: 'unichain', hash: event.transactionHash, timestamp: await blockTime('unichain', event) } : null;
  };
  // The explorer can trail the chain by a few seconds, so a vault Reactive created moments ago is looked up in the
  // RPC's recent window too. When the explorer answered, an RPC failure only means "not found yet".
  return fromExplorer === null ? fromRpc().catch(() => null) : fromRpc();
}

async function satelliteCallbacks(address: Address, blockTime: BlockTime) {
  const client = clients.unichain;
  const tip = await client.getBlockNumber();
  const logs = (await Promise.all(logRanges('unichain', tip).map((page) =>
    client.getContractEvents({ address, abi: satelliteAbi, eventName: 'SatelliteDistributed', strict: true, ...page }),
  ))).flat();
  return Promise.all(logs.map(async (event): Promise<CallbackTrace> => ({
    id: traceId('satellite', event.transactionHash),
    kind: 'satellite',
    callback: { chain: 'unichain', hash: event.transactionHash, timestamp: await blockTime('unichain', event) },
  })));
}

async function readRequestOrigin(hash: Hash, kind: LoopKind): Promise<EvidenceHop | undefined> {
  const client = clients.lasna;
  const receipt = await client.getTransactionReceipt({ hash }).catch(() => null);
  // Omni dispatches react() through the system contract and attaches the source log reference to its receipt.
  const { refChainId, refTx } = (receipt ?? {}) as { refChainId?: unknown; refTx?: unknown };
  if (typeof refChainId === 'string' && /^0x[\da-f]+$/i.test(refChainId)) {
    const chain = networkFromId(BigInt(refChainId));
    const origin = evidenceHop({ chain, hash: refTx }, originNetworks[kind]);
    if (origin && origin.hash !== zeroHash) return origin;
  }

  const transaction = await client.getTransaction({ hash }).catch(() => null);
  if (!transaction) return;
  try {
    const decoded = decodeFunctionData({ abi: reactiveAbi, data: transaction.input });
    if (decoded.functionName === 'react') {
      const [log] = decoded.args;
      const chain = networkFromId(log.chainId);
      if (chain && originNetworks[kind].includes(chain) && log.txHash !== 0n) return { chain, hash: toHex(log.txHash, { size: 32 }) };
    }
  } catch { /* A manual retry can have no source log. */ }
}

async function reactiveRequests(plan: Plan, blockTime: BlockTime) {
  const address = reactiveContract ?? (registry && await clients.base.readContract({ address: registry, abi: registryAbi, functionName: 'reactiveSender' }));
  if (!address) return [];
  const client = clients.lasna;
  const tip = await client.getBlockNumber();
  const args = { plan: plan.vaults[0].address };
  const pages = logRanges('lasna', tip);
  const [heartbeats, queued] = await Promise.all([
    Promise.all(pages.map((page) => client.getContractEvents({ address, abi: reactiveAbi, eventName: 'HeartbeatQueued', strict: true, args, ...page }))),
    Promise.all(pages.map((page) => client.getContractEvents({ address, abi: reactiveAbi, eventName: 'CallbackQueued', strict: true, args, ...page }))),
  ]);
  const heartbeatOrigins = new Map<Hash, EvidenceHop>();
  for (const event of heartbeats.flat()) {
    const chain = networkFromId(event.args.originChainId);
    if (chain) heartbeatOrigins.set(event.transactionHash, { chain, hash: event.args.originTxHash });
  }
  const requests = queued.flat().flatMap((event) => {
    const kind = kinds.find((item) => selectors[item] === event.args.selector);
    // Vault creation calls the Unichain factory; every other callback goes to one of the plan's vaults.
    const destination = kind === 'vault' ? (satelliteFactory ? { chain: 'unichain' as const, address: satelliteFactory } : undefined)
      : plan.vaults.find(({ chain }) => chain === (kind === 'satellite' ? 'unichain' : 'base'));
    if (!kind || !destination || !isAddressEqual(destination.address, event.args.recipient)
      || networks[destination.chain].chain.id !== Number(event.args.chainId)) return [];
    return [{ event, kind }];
  });
  return Promise.all(requests.map(async ({ event, kind }): Promise<Queued> => {
    const hash = event.transactionHash;
    const [origin, timestamp] = await Promise.all([
      (kind === 'heartbeat' ? heartbeatOrigins.get(hash) : undefined) ?? readRequestOrigin(hash, kind),
      blockTime('lasna', event),
    ]);
    return { kind, origin, reactive: { chain: 'lasna', hash, timestamp } };
  }));
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function evidenceHop(value: unknown, chains: readonly Network[]): EvidenceHop | null {
  const { chain, hash } = record(value);
  if (!chains.some((allowed) => allowed === chain) || typeof hash !== 'string' || !/^0x[\da-f]{64}$/i.test(hash)) return null;
  return { chain: chain as Network, hash: hash.toLowerCase() as Hash };
}

async function evidenceTraces(plan: Plan, readHop: ReadHop, signal: AbortSignal) {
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
    if (!planAddress || !isAddressEqual(base, planAddress) || !kind || kind === 'vault' || (kind === 'satellite' && !satellite)) return [];
    const origin = evidenceHop(entry.origin, originNetworks[kind]);
    const reactive = evidenceHop(entry.reactive, ['lasna']);
    const callback = evidenceHop(entry.callback, kind === 'satellite' ? ['unichain'] : ['base']);
    return origin && reactive && callback ? [{ kind, origin, reactive, callback }] : [];
  });
  const results = await Promise.allSettled(entries.map(async ({ kind, origin, reactive, callback }): Promise<CallbackTrace> => {
    const destination = kind === 'satellite' ? satellite! : base;
    const receipt = await clients[callback.chain].getTransactionReceipt({ hash: callback.hash });
    const logs = receipt.logs.filter((log) => isAddressEqual(log.address, destination));
    const validCallback = kind === 'satellite'
      ? parseEventLogs({ abi: satelliteAbi, eventName: 'SatelliteDistributed', logs }).length > 0
      : parseEventLogs({ abi: planAbi, logs }).some((event) => callbackKind(event) === kind
        && (event.eventName !== 'Heartbeat' || (event.args.originTxHash.toLowerCase() === origin.hash && networkFromId(event.args.originChainId) === origin.chain)));
    if (receipt.status !== 'success' || !validCallback) throw new Error('The callback does not match the plan.');
    const watcher = reactiveContract;
    if (watcher) {
      const rr = await clients.lasna.getTransactionReceipt({ hash: reactive.hash });
      if (!parseEventLogs({ abi: reactiveAbi, eventName: 'CallbackQueued', logs: rr.logs }).some((event) =>
        isAddressEqual(event.address, watcher) && isAddressEqual(event.args.plan, base)
        && isAddressEqual(event.args.recipient, destination) && event.args.selector === selectors[kind])) {
        throw new Error('The Reactive transaction does not match the plan.');
      }
    }
    const [originHop, reactiveHop, callbackHop] = await Promise.all([readHop(origin), readHop(reactive), readHop(callback)]);
    return { id: traceId(kind, callback.hash), kind, origin: originHop, reactive: reactiveHop, callback: callbackHop };
  }));
  if (entries.length && results.every((result) => result.status === 'rejected')) throw new Error('The loop evidence could not be verified.');
  return results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
}

async function joinTrace(trace: CallbackTrace, requests: Queued[], readHop: ReadHop) {
  const end = trace.callback.timestamp;
  const candidates = requests.filter(({ used, kind, origin, reactive }) => {
    if (used || kind !== trace.kind) return false;
    if (trace.origin) return origin?.chain === trace.origin.chain && origin.hash.toLowerCase() === trace.origin.hash?.toLowerCase();
    if (kind !== 'claim' && kind !== 'payout') return false;
    if (trace.after === undefined || end === null || reactive.timestamp === null) return false;
    return reactive.timestamp >= trace.after && reactive.timestamp <= end + 1;
  });
  if (candidates.length !== 1) return trace;
  if (!trace.origin) {
    // Public claim and payout calls emit the same events without a Reactive callback.
    const receipt = await clients.base.getTransactionReceipt({ hash: trace.callback.hash }).catch(() => null);
    if (!receipt?.to || !isAddressEqual(receipt.to, callbackProxies.base)) return trace;
  }
  const [request] = candidates;
  request.used = true;
  const origin = trace.origin ?? (request.origin && await readHop(request.origin).catch(() => ({ ...request.origin!, timestamp: null })));
  return { ...trace, origin, reactive: request.reactive };
}

export async function readLiveTimeline(plan: Plan, signal: AbortSignal) {
  const recorded = plan.status === 'distributed' && plan.vaults.every((vault) => vault.state === 'paid')
    && isAddressEqual(plan.vaults[0].address, recordedPlan);
  const bundled = recorded ? Object.values(recordedLoops) : [];
  if (bundled.length && !evidenceUrl) return { traces: bundled.reverse(), incomplete: false };
  const timeCache = new Map<string, Promise<number | null>>();
  const blockTime: BlockTime = (chain, { blockHash, blockNumber }) => {
    const key = `${chain}:${blockHash ?? blockNumber}`;
    const cached = timeCache.get(key);
    if (cached) return cached;
    const block = blockHash ? clients[chain].getBlock({ blockHash })
      : blockNumber !== null ? clients[chain].getBlock({ blockNumber }) : Promise.reject(new Error('Unknown block.'));
    const request = block.then((value) => Number(value.timestamp)).catch(() => null);
    timeCache.set(key, request);
    return request;
  };
  const hopCache = new Map<string, Promise<TimedHop>>();
  const readHop: ReadHop = (hop) => {
    const key = `${hop.chain}:${hop.hash}`;
    const cached = hopCache.get(key);
    if (cached) return cached;
    const request = clients[hop.chain].getTransactionReceipt({ hash: hop.hash }).then(async (receipt) => {
      if (receipt.status !== 'success') throw new Error('The transaction reverted.');
      return { ...hop, timestamp: await blockTime(hop.chain, receipt) };
    });
    hopCache.set(key, request);
    return request;
  };
  const satellite = plan.vaults.find(({ chain }) => chain === 'unichain');
  const results = await Promise.allSettled([
    baseCallbacks(plan, blockTime, readHop),
    satellite ? satelliteCallbacks(satellite.address, blockTime) : [],
    reactiveRequests(plan, blockTime),
    evidenceTraces(plan, readHop, signal),
    satellite ? vaultCreation(satellite.address, blockTime) : null,
  ] as const);
  const [homeResult, satelliteResult, reactiveResult, evidenceResult, vaultResult] = results;
  const base = homeResult.status === 'fulfilled' ? homeResult.value.traces : [];
  const registration = homeResult.status === 'fulfilled' ? homeResult.value.registration : undefined;
  const created = vaultResult.status === 'fulfilled' ? vaultResult.value : null;
  const remote = satelliteResult.status === 'fulfilled' ? satelliteResult.value : [];
  const reactive = reactiveResult.status === 'fulfilled' ? reactiveResult.value : [];
  const evidence = [...bundled, ...(evidenceResult.status === 'fulfilled' ? evidenceResult.value : [])];
  const traces = new Map<string, LoopTrace>(evidence.map((trace) => [trace.id, trace]));
  const home = [...base, ...evidence].find(({ kind }) => kind === 'payout')?.callback;
  for (const trace of [...base, ...remote]) {
    if (traces.has(trace.id)) continue;
    const match = trace.kind === 'satellite' && home ? { ...trace, origin: home } : trace;
    traces.set(trace.id, await joinTrace(match, reactive, readHop));
  }

  if (satellite && registration && !Array.from(traces.values()).some(({ kind }) => kind === 'vault')) {
    if (created) {
      const trace: CallbackTrace = { id: traceId('vault', created.hash), kind: 'vault', origin: registration, callback: created };
      traces.set(trace.id, await joinTrace(trace, reactive, readHop));
    } else if (satellite.state === 'pending') {
      const request = reactive.find((candidate) => candidate.kind === 'vault' && candidate.origin?.hash === registration.hash);
      traces.set('vault:pending', { id: 'vault:pending', kind: 'vault', origin: registration, reactive: request?.reactive });
    }
  }

  if (satellite && home && !Array.from(traces.values()).some(({ kind }) => kind === 'satellite')) {
    const id = 'satellite:pending';
    const request = reactive.find((candidate) => candidate.kind === 'satellite' && candidate.origin?.hash === home.hash);
    traces.set(id, { id, kind: 'satellite', origin: home, reactive: request?.reactive });
  }
  return {
    traces: Array.from(traces.values()).sort((a, b) => (b.callback?.timestamp ?? b.reactive?.timestamp ?? b.origin?.timestamp ?? 0)
      - (a.callback?.timestamp ?? a.reactive?.timestamp ?? a.origin?.timestamp ?? 0)),
    incomplete: results.some((result) => result.status === 'rejected'),
  };
}
