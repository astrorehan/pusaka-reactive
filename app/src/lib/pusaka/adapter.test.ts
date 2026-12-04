import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeAbiParameters, encodeEventTopics, padHex, toEventSelector, zeroAddress, type Address, type Hash } from 'viem';
import { registryAbi } from './abi';

const addresses = vi.hoisted(() => ({
  router: '0x1000000000000000000000000000000000000001' as Address,
  owner: '0x2000000000000000000000000000000000000002' as Address,
  plan: '0x3000000000000000000000000000000000000003' as Address,
  system: '0x8888888888888888888888888888888888888888' as Address,
  baseProxy: '0x4000000000000000000000000000000000000004' as Address,
  unichainProxy: '0x5000000000000000000000000000000000000005' as Address,
  token: '0x6000000000000000000000000000000000000006' as Address,
}));
const clients = vi.hoisted(() => ({
  base: { multicall: vi.fn(), getGasPrice: vi.fn(), waitForTransactionReceipt: vi.fn(), readContract: vi.fn() },
  lasna: { multicall: vi.fn(), getGasPrice: vi.fn(), readContract: vi.fn(), getBalance: vi.fn() },
  unichain: { multicall: vi.fn(), getGasPrice: vi.fn() },
}));
vi.mock('./chains', () => ({
  clients,
  networks: { base: { chain: { id: 84532 } }, unichain: { chain: { id: 1301 } } },
  callbackProxies: { base: addresses.baseProxy, unichain: addresses.unichainProxy },
  reactiveContract: addresses.router, registry: addresses.router, satelliteFactory: addresses.router,
}));
vi.mock('./wagmi', () => ({ walletConfig: {} }));

const { confirmPlan, readPlanMonitoring } = await import('./adapter');
const baseVault = { chain: 'base' as const, address: addresses.plan, balance: null, state: 'open' as const, paid: null };
const plan = { owner: addresses.owner, vaults: [baseVault] };
const cron100 = BigInt(toEventSelector('Cron100(uint256)'));
const wildcard = '0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad';
const transfer = {
  address: addresses.router, origin_contract: addresses.token, active: true,
  topic_0: toEventSelector('Transfer(address,address,uint256)'), topic_1: padHex(addresses.owner),
  topic_2: wildcard, topic_3: wildcard,
};
const baseFilter = { ...transfer, chain_id: 84532 };
const unichainFilter = { ...transfer, chain_id: 1301 };
const fetchSubscriptions = vi.fn();

function mockFeeAccount(chain: keyof typeof clients, reserve: bigint, debt = 0n) {
  clients[chain].multicall.mockImplementation(async ({ contracts }) => {
    switch (contracts[0].functionName) {
      case 'proofTokens': return contracts.map(() => [addresses.token, zeroAddress, zeroAddress]);
      case 'reserves': return [reserve, debt];
      case '_gasPriceCoeffPer1000': return chain === 'lasna' ? [1000n, 100_000n] : [1100n, 80_000n];
      default: throw new Error('Unexpected multicall');
    }
  });
}

function mockRouter(cron = cron100) {
  clients.lasna.readContract.mockImplementation(async ({ functionName }) => {
    switch (functionName) {
      case 'watchedPlan': return addresses.plan;
      case 'activeCron': return cron;
      case '_SERVICE_PROVIDER': return addresses.system;
      default: throw new Error('Unexpected read');
    }
  });
}

describe('readPlanMonitoring', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', fetchSubscriptions);
    fetchSubscriptions.mockResolvedValue(Response.json([baseFilter, unichainFilter]));
    mockRouter();
    clients.lasna.getGasPrice.mockResolvedValue(5n);
    clients.base.getGasPrice.mockResolvedValue(2n);
    clients.unichain.getGasPrice.mockResolvedValue(1n);
    clients.lasna.getBalance.mockResolvedValue(3_000_000n);
    mockFeeAccount('lasna', 2_000_000n);
    mockFeeAccount('base', 4_576_000n);
    mockFeeAccount('unichain', 2_288_000n);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('accepts reserves at the current fee budget and active owner filters on both chains', async () => {
    const result = await readPlanMonitoring(plan);
    expect(result).toMatchObject({ state: 'healthy', transferSubscriptions: true, lowFunds: [],
      feeBudgets: { lasna: 5_000_000n, base: 4_576_000n } });
    expect(fetchSubscriptions.mock.calls[0][0]).toContain(addresses.router);
  });

  it.each([
    ['subscription missing', []],
    ['subscription disabled', [{ ...unichainFilter, active: false }]],
    ['wrong owner', [{ ...unichainFilter, topic_1: padHex(addresses.plan) }]],
    ['wrong router', [{ ...unichainFilter, address: addresses.owner }]],
    ['restricted recipient', [{ ...unichainFilter, topic_2: padHex(addresses.plan) }]],
  ])('detects %s even with registration and cron active', async (_name, otherFilters) => {
    fetchSubscriptions.mockResolvedValue(Response.json([baseFilter, ...otherFilters]));
    expect(await readPlanMonitoring(plan)).toMatchObject({
      state: 'inactive', registered: true, cron: 'Cron100', transferSubscriptions: false,
    });
  });

  it('treats one wei in both fee accounts as below budget', async () => {
    clients.lasna.getBalance.mockResolvedValue(0n);
    mockFeeAccount('lasna', 1n);
    mockFeeAccount('base', 1n);
    expect(await readPlanMonitoring(plan)).toMatchObject({ state: 'underfunded', lowFunds: ['lasna', 'base'] });
  });

  it('uses the linked vault’s own gas price and reserve', async () => {
    mockFeeAccount('unichain', 2_287_999n);
    const vaults = [baseVault, { ...baseVault, chain: 'unichain' as const, address: addresses.unichainProxy }];
    expect(await readPlanMonitoring({ ...plan, vaults })).toMatchObject({
      state: 'underfunded', lowFunds: ['unichain'], feeBudgets: { unichain: 2_288_000n },
    });
  });

  it('reports outstanding destination debt even if the reserve is low', async () => {
    mockFeeAccount('base', 0n, 10n);
    expect((await readPlanMonitoring(plan)).state).toBe('debt');
  });

  it('reports inactive when the cron is stopped', async () => {
    mockRouter(0n);
    expect((await readPlanMonitoring(plan)).state).toBe('inactive');
  });

  it('keeps subscriptions unverified when Reactscan is unavailable', async () => {
    fetchSubscriptions.mockResolvedValue(new Response(null, { status: 503 }));
    expect(await readPlanMonitoring(plan)).toMatchObject({ state: 'unknown', transferSubscriptions: null });
  });

  it('preserves reserve and debt readings when the fee estimate is unavailable', async () => {
    clients.base.getGasPrice.mockRejectedValue(new Error('RPC unavailable'));
    const result = await readPlanMonitoring(plan);
    expect(result.state).toBe('unknown');
    expect(result.callbacks.base).toEqual({ reserve: 4_576_000n, debt: 0n });
    expect(result.feeBudgets.base).toBeUndefined();
  });

  it('labels the idle Cron10000 tier', async () => {
    mockRouter(BigInt(toEventSelector('Cron10000(uint256)')));
    expect((await readPlanMonitoring(plan)).cron).toBe('Cron10000');
  });

  it('reports unknown when the router balance is unavailable', async () => {
    clients.lasna.getBalance.mockRejectedValue(new Error('RPC unavailable'));
    expect((await readPlanMonitoring(plan)).state).toBe('unknown');
  });
});

describe('confirmPlan', () => {
  const relayer = '0x7000000000000000000000000000000000000007' as Address;
  const planId = padHex('0x01');
  const tokens = [zeroAddress, zeroAddress, zeroAddress] as const;

  beforeEach(() => {
    const log = {
      address: addresses.router,
      topics: encodeEventTopics({ abi: registryAbi, eventName: 'PlanRegistered', args: { plan: addresses.plan, owner: addresses.owner, planId } }),
      data: encodeAbiParameters(
        [{ type: 'uint64' }, { type: 'uint64' }, { type: 'uint64' }, { type: 'address' }, { type: 'bytes32' }, { type: 'address[3]' }, { type: 'address[3]' }],
        [120n, 60n, 1n, zeroAddress, padHex('0x02'), tokens, tokens],
      ),
    };
    // A MetaMask smart account (EIP-7702) has a relayer send the transaction.
    clients.base.waitForTransactionReceipt.mockResolvedValue({
      status: 'success', from: relayer, logs: [log], blockNumber: 10n, transactionHash: padHex('0x03'),
    });
    clients.base.readContract.mockResolvedValue(addresses.plan);
  });

  it('accepts a registration relayed for the signing owner', async () => {
    await expect(confirmPlan(padHex('0x03') as Hash, addresses.owner)).resolves.toMatchObject({ address: addresses.plan, satellite: null });
  });

  it('rejects a registration for another owner', async () => {
    await expect(confirmPlan(padHex('0x03') as Hash, relayer)).rejects.toThrow('different wallet');
  });
});
