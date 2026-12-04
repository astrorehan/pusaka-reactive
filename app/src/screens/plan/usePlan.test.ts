import { describe, expect, it } from 'vitest';
import type { Address, Hash } from 'viem';
import { latestTrace } from '../../lib/pusaka/loops';
import type { LoopTrace, Plan, Vault } from '../../lib/pusaka/types';
import { timelineBehind } from './usePlan';

const NOW = 1_800_000_000;
const hash = (n: number) => `0x${n.toString(16).padStart(64, '0')}` as Hash;
const vault = (chain: Vault['chain'], state: Vault['state']): Vault => ({
  chain, state, address: `0x${chain === 'base' ? 'a' : 'b'}${'0'.repeat(39)}` as Address, balance: 0n, paid: null,
});

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: 'plan', owner: `0x${'1'.repeat(40)}` as Address, heirs: [], witnesses: [], witnessCount: 0,
    waitingPeriod: 120, reviewPeriod: 60, lastAlive: NOW - 600, claimOpenedAt: null, status: 'active',
    vaults: [vault('base', 'open'), vault('unichain', 'open')], demo: false, ...overrides,
  };
}

const heartbeat = (at: number): LoopTrace => ({
  id: `heartbeat:${at}`, kind: 'heartbeat',
  origin: { chain: 'unichain', hash: hash(at), timestamp: at - 4 },
  reactive: { chain: 'lasna', hash: hash(at + 1), timestamp: at - 3 },
  callback: { chain: 'base', hash: hash(at + 2), timestamp: at },
});

describe('timelineBehind', () => {
  it('polls quickly while Reactive is still creating the Unichain vault', () => {
    expect(timelineBehind(plan({ vaults: [vault('base', 'open'), vault('unichain', 'pending')] }), [], NOW)).toBe(true);
  });

  it('waits for the loop behind a fresh proof of life, then relaxes', () => {
    const fresh = plan({ lastAlive: NOW - 5 });
    expect(timelineBehind(fresh, [heartbeat(NOW - 400)], NOW)).toBe(true);
    expect(timelineBehind(fresh, [heartbeat(NOW - 5)], NOW)).toBe(false);
  });

  it('gives up on a change with no loop once it is no longer recent', () => {
    expect(timelineBehind(plan({ lastAlive: NOW - 600 }), [], NOW)).toBe(false);
  });

  it('keeps reading while a loop is in flight', () => {
    const pending: LoopTrace = { id: 'satellite:pending', kind: 'satellite', origin: { chain: 'base', hash: hash(1), timestamp: NOW - 10 } };
    expect(timelineBehind(plan({ status: 'distributed' }), [pending], NOW)).toBe(true);
  });

  it('waits for the claim loop after Reactive opens a claim', () => {
    const review = plan({ status: 'review', claimReason: 'inactivity', claimOpenedAt: NOW - 3 });
    expect(timelineBehind(review, [], NOW)).toBe(true);
    const claim: LoopTrace = { id: 'claim:1', kind: 'claim', callback: { chain: 'base', hash: hash(9), timestamp: NOW - 3 } };
    expect(timelineBehind(review, [claim], NOW)).toBe(false);
  });
});

describe('latestTrace', () => {
  it('returns the newest loop with any hop', () => {
    const newest = heartbeat(NOW);
    expect(latestTrace([{ id: 'empty', kind: 'claim' }, newest, heartbeat(NOW - 100)])).toBe(newest);
    expect(latestTrace([])).toBeNull();
  });
});
