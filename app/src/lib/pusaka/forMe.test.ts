import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAddress, type Address } from 'viem';

const addresses = vi.hoisted(() => ({
  registry: '0x1000000000000000000000000000000000000001' as Address,
  wallet: '0x2000000000000000000000000000000000000002' as Address,
  other: '0x3000000000000000000000000000000000000003' as Address,
  planA: '0xa00000000000000000000000000000000000000a' as Address,
  planB: '0xb00000000000000000000000000000000000000b' as Address,
}));
const clients = vi.hoisted(() => ({ base: { getBlockNumber: vi.fn(), getContractEvents: vi.fn() } }));
vi.mock('./chains', () => ({ clients, registry: addresses.registry }));
// The app's .env sets the live registry's deployment block; these tests scan from block zero.
vi.stubEnv('VITE_REGISTRY_BLOCK', '');

const { groupListings, mergeRoles, planRoles, scanListings, SCAN_WINDOW } = await import('./forMe');
const { wallet, other, planA, planB } = addresses;

const witnesses = (first: Address) => [first, other, other].map((address) => ({ address, confirmed: false }));

describe('groupListings', () => {
  it('merges heir and contact listings per plan, newest plan first', () => {
    const grouped = groupListings([
      { plan: planA, kind: 'recipient', block: 10n },
      { plan: planB, kind: 'contact', block: 30n },
      { plan: planA.toUpperCase().replace('0X', '0x') as Address, kind: 'contact', block: 12n },
      { plan: planA, kind: 'recipient', block: 10n },
    ]);
    expect(grouped).toEqual([
      { plan: getAddress(planB), kinds: ['contact'], block: 30n },
      { plan: getAddress(planA), kinds: ['contact', 'recipient'], block: 12n },
    ]);
  });
});

describe('planRoles', () => {
  it('tells heirs, the bequest recipient and contacts apart', () => {
    const plan = {
      heirs: [{ address: other, share: 1n }, { address: wallet, share: 1n }],
      bequest: { recipient: wallet, share: 5n },
      witnesses: witnesses(wallet),
    };
    expect(planRoles(plan, wallet)).toEqual(['heir', 'bequest', 'contact']);
    expect(planRoles({ ...plan, heirs: [{ address: other, share: 1n }] }, wallet)).toEqual(['bequest', 'contact']);
  });

  it('ignores a zero bequest', () => {
    const plan = { heirs: [{ address: other, share: 1n }], bequest: { recipient: wallet, share: 0n }, witnesses: witnesses(other) };
    expect(planRoles(plan, wallet)).toEqual([]);
  });
});

describe('mergeRoles', () => {
  it('reads recipient listings as heirs until the plan loads', () => {
    expect(mergeRoles({ kinds: ['recipient', 'contact'] }, wallet)).toEqual(['heir', 'contact']);
    expect(mergeRoles({ kinds: ['contact'] }, wallet)).toEqual(['contact']);
  });

  it('uses the loaded plan to find a bequest recipient or a removed role', () => {
    const plan = { heirs: [{ address: other, share: 1n }], bequest: { recipient: wallet, share: 5n }, witnesses: witnesses(other) };
    expect(mergeRoles({ kinds: ['recipient', 'contact'] }, wallet, plan)).toEqual(['bequest']);
  });
});

describe('scanListings', () => {
  beforeEach(() => {
    clients.base.getBlockNumber.mockReset();
    clients.base.getContractEvents.mockReset();
  });

  it('splits one window into 200-block ranges and keeps the ranges that answered', async () => {
    const tip = 100_000n;
    clients.base.getBlockNumber.mockResolvedValue(tip);
    clients.base.getContractEvents.mockImplementation(async ({ eventName, fromBlock }: { eventName: string; fromBlock: bigint }) => {
      if (eventName === 'ContactListed' && fromBlock === tip - SCAN_WINDOW + 1n) throw new Error('range limit');
      if (eventName === 'HeirListed' && fromBlock === tip - 199n) return [{ args: { plan: planA }, blockNumber: tip - 5n }];
      return [];
    });

    const result = await scanListings(wallet);
    const ranges = clients.base.getContractEvents.mock.calls.map(([call]) => call as { fromBlock: bigint; toBlock: bigint; args: object });
    expect(ranges).toHaveLength(Number(SCAN_WINDOW / 200n) * 2);
    expect(ranges.every(({ fromBlock, toBlock }) => toBlock - fromBlock < 200n)).toBe(true);
    expect(ranges[0].args).toEqual({ recipient: wallet });
    expect(ranges[1].args).toEqual({ contact: wallet });
    expect(result).toMatchObject({ fromBlock: tip - SCAN_WINDOW + 1n, toBlock: tip, failed: 1, reachedStart: false });
    expect(result.listings).toEqual([{ plan: getAddress(planA), kind: 'recipient', block: tip - 5n }]);
  });

  it('fails when every range fails', async () => {
    clients.base.getContractEvents.mockRejectedValue(new Error('offline'));
    await expect(scanListings(wallet, 500n)).rejects.toThrow('offline');
  });
});
