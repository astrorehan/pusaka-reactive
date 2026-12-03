import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Address } from 'viem';

const clients = vi.hoisted(() => ({ base: { getLogs: vi.fn() } }));
vi.mock('./chains', () => ({ clients }));
vi.stubEnv('VITE_REGISTRY_BLOCK', '1000');

const { baseLogs } = await import('./baseLogs');
const plan = '0xa00000000000000000000000000000000000000a' as Address;
const topic = '0x' + '11'.repeat(32);
const other = '0x' + '22'.repeat(32);
const explorerLog = (block: number, topic0 = topic) => ({
  address: plan, topics: [topic0, null, null, null], data: '0x', blockNumber: '0x' + block.toString(16),
  transactionHash: '0x' + block.toString(16).padStart(64, '0'), logIndex: '0x1', transactionIndex: '0x0',
});
const fetchLogs = vi.fn();

describe('baseLogs', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', fetchLogs);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads old blocks from the explorer in one request and recent blocks from the RPC', async () => {
    fetchLogs.mockResolvedValue(Response.json({ status: '1', result: [explorerLog(2_000), explorerLog(3_000, other)] }));
    clients.base.getLogs.mockImplementation(async ({ fromBlock }) => fromBlock === 9_400n ? [{ topics: [topic], blockNumber: 9_500n }] : []);
    const logs = await baseLogs(plan, 10_000n, { topic0: topic as `0x${string}` });
    expect(fetchLogs).toHaveBeenCalledTimes(1);
    const url = new URL(fetchLogs.mock.calls[0][0]);
    expect(url.searchParams.get('fromBlock')).toBe('1000');
    expect(url.searchParams.get('toBlock')).toBe('9399');
    expect(logs.map((log) => log.blockNumber)).toEqual([2_000n, 3_000n, 9_500n]);
    expect(logs[0].blockHash).toBeNull();
    // Blocks 9,400 to 10,000 inclusive, in 200-block RPC pages.
    expect(clients.base.getLogs).toHaveBeenCalledTimes(4);
  });

  it('falls back to the RPC window when the explorer fails', async () => {
    fetchLogs.mockRejectedValue(new Error('offline'));
    clients.base.getLogs.mockImplementation(async ({ fromBlock }) => [{ topics: [topic], blockNumber: fromBlock }]);
    const logs = await baseLogs(plan, 10_000n);
    expect(logs.length).toBeGreaterThan(3);
    expect(logs.every((log) => log.blockNumber! >= 6_400n)).toBe(true);
  });
});
