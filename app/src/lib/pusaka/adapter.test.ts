import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toEventSelector, type Address } from 'viem';

const addresses = vi.hoisted(() => ({
  router: '0x1000000000000000000000000000000000000001' as Address,
  owner: '0x2000000000000000000000000000000000000002' as Address,
  plan: '0x3000000000000000000000000000000000000003' as Address,
  system: '0x8888888888888888888888888888888888888888' as Address,
  baseProxy: '0x4000000000000000000000000000000000000004' as Address,
  unichainProxy: '0x5000000000000000000000000000000000000005' as Address,
}));
const cron100 = BigInt(toEventSelector('Cron100(uint256)'));

const mocks = vi.hoisted(() => ({
  baseMulticall: vi.fn(),
  lasnaReadContract: vi.fn(),
  lasnaGetBalance: vi.fn(),
  lasnaMulticall: vi.fn(),
}));

vi.mock('./chains', () => ({
  callbackProxies: { base: addresses.baseProxy, unichain: addresses.unichainProxy },
  clients: {
    base: { multicall: mocks.baseMulticall },
    lasna: {
      readContract: mocks.lasnaReadContract,
      getBalance: mocks.lasnaGetBalance,
      multicall: mocks.lasnaMulticall,
    },
    unichain: { multicall: mocks.lasnaMulticall },
  },
  networks: {},
  reactiveContract: addresses.router,
  registry: addresses.router,
  satelliteFactory: addresses.router,
}));
vi.mock('./wagmi', () => ({ walletConfig: {} }));

const { readPlanMonitoring } = await import('./adapter');

const plan = {
  owner: addresses.owner,
  vaults: [{ chain: 'base' as const, address: addresses.plan, balance: null, state: 'open' as const, paid: null }],
};

describe('readPlanMonitoring', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.lasnaReadContract.mockImplementation(({ functionName }: { functionName: string }) => {
      if (functionName === 'watchedPlan') return Promise.resolve(addresses.plan);
      if (functionName === 'activeCron') return Promise.resolve(cron100);
      if (functionName === '_SERVICE_PROVIDER') return Promise.resolve(addresses.system);
      throw new Error('unexpected read');
    });
    mocks.lasnaGetBalance.mockResolvedValue(1n);
    mocks.lasnaMulticall.mockResolvedValue([1n, 0n]);
    mocks.baseMulticall.mockResolvedValue([1n, 0n]);
  });

  it.each([
    ['healthy', 1n, 0n, 1n, 0n],
    ['underfunded', 0n, 0n, 0n, 0n],
    ['debt', 1n, 0n, 4n, 1n],
  ] as const)('reports %s callback health', async (state, balance, lasnaDebt, reserve, debt) => {
    mocks.lasnaGetBalance.mockResolvedValue(balance);
    mocks.lasnaMulticall.mockResolvedValue([1n, lasnaDebt]);
    mocks.baseMulticall.mockResolvedValue([reserve, debt]);
    const result = await readPlanMonitoring(plan);
    expect(result.state).toBe(state);
  });

  it('reports inactive when the reactive cron is stopped', async () => {
    mocks.lasnaReadContract.mockImplementation(({ functionName }: { functionName: string }) => {
      if (functionName === 'watchedPlan') return Promise.resolve(addresses.plan);
      if (functionName === 'activeCron') return Promise.resolve(0n);
      if (functionName === '_SERVICE_PROVIDER') return Promise.resolve(addresses.system);
      throw new Error('unexpected read');
    });
    const result = await readPlanMonitoring(plan);
    expect(result.state).toBe('inactive');
  });

  it('reports unknown when an RPC read fails', async () => {
    mocks.lasnaGetBalance.mockRejectedValue(new Error('RPC unavailable'));
    const result = await readPlanMonitoring(plan);
    expect(result.state).toBe('unknown');
    expect(result.lastReadAt).toBeGreaterThan(0);
  });
});
