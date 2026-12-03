import { getAddress, type Address, type Hash, type Hex, type Log } from 'viem';
import { clients } from './chains';
import { logRanges } from './logRanges';

const EXPLORER_API = 'https://base-sepolia.blockscout.com/api';
/** Blockscout's logs API returns at most this many logs per call. */
const EXPLORER_PAGE = 1_000;
/** About two minutes of 0.2 s Base Sepolia blocks. These always come from the RPC, which the explorer can trail. */
const RECENT_BLOCKS = 600n;

function configuredStart() {
  const value: unknown = import.meta.env.VITE_REGISTRY_BLOCK;
  return typeof value === 'string' && /^\d+$/.test(value.trim()) ? BigInt(value.trim()) : 0n;
}

/** First block worth searching: the registry's deployment block when the build knows it. */
export const baseHistoryStart = configuredStart();

type ExplorerLog = {
  address: string; topics: (string | null)[]; data: string; blockNumber: string;
  transactionHash: string; logIndex: string; transactionIndex: string;
};

async function explorerLogs(address: Address, fromBlock: bigint, toBlock: bigint, topic0?: Hex): Promise<Log[]> {
  const query = new URLSearchParams({
    module: 'logs', action: 'getLogs', address, fromBlock: String(fromBlock), toBlock: String(toBlock), ...(topic0 ? { topic0 } : {}),
  });
  const response = await fetch(`${EXPLORER_API}?${query}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error('Explorer logs unavailable.');
  const body: { result?: unknown } = await response.json();
  // Blockscout answers "No logs found" with an empty result.
  if (!Array.isArray(body.result)) throw new Error('Explorer logs unavailable.');
  if (body.result.length >= EXPLORER_PAGE) throw new Error('Too many logs for one explorer page.');
  return (body.result as ExplorerLog[]).map((log) => ({
    address: getAddress(log.address),
    topics: log.topics.filter((topic): topic is string => !!topic) as [Hex, ...Hex[]],
    data: log.data as Hex,
    blockNumber: BigInt(log.blockNumber),
    // The explorer omits block hashes. Callers read block times by number.
    blockHash: null,
    transactionHash: log.transactionHash as Hash,
    logIndex: Number(BigInt(log.logIndex)),
    transactionIndex: Number(BigInt(log.transactionIndex)),
    removed: false,
  }) as unknown as Log);
}

async function rpcLogs(address: Address, tip: bigint, start?: bigint) {
  const pages = await Promise.all(logRanges('base', tip, start).map((page) => clients.base.getLogs({ address, ...page })));
  return pages.flat() as Log[];
}

/**
 * Every log `address` emitted on Base Sepolia since `fromBlock` (default: the registry's deployment block).
 * Base Sepolia makes about 432,000 blocks a day and its public RPC serves 200 blocks per `eth_getLogs`, so older
 * blocks come from the Blockscout logs API in one request. If the explorer fails, this falls back to the RPC's
 * recent window, which covers only the last few minutes.
 */
export async function baseLogs(address: Address, tip: bigint, options: { fromBlock?: bigint; topic0?: Hex } = {}): Promise<Log[]> {
  const from = options.fromBlock ?? baseHistoryStart;
  const recentStart = tip > RECENT_BLOCKS ? tip - RECENT_BLOCKS : 0n;
  const keep = (logs: Log[]) => options.topic0 ? logs.filter((log) => log.topics[0]?.toLowerCase() === options.topic0!.toLowerCase()) : logs;
  if (from < recentStart) {
    const [older, recent] = await Promise.all([
      explorerLogs(address, from, recentStart - 1n, options.topic0).catch(() => null),
      rpcLogs(address, tip, recentStart),
    ]);
    if (older) return [...older, ...keep(recent)];
    return keep([...await rpcLogs(address, tip).then((logs) => logs.filter((log) => log.blockNumber! < recentStart)), ...recent]);
  }
  return keep(await rpcLogs(address, tip, from));
}
