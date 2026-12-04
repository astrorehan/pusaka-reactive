import { describe, expect, it } from 'vitest';
import { act, canAct, createSim, CRON, funding, HOP, REVIEW, step, WAIT, type Sim } from './simulator';

function run(sim: Sim, seconds: number) {
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.05) step(sim, 0.05);
}

const events = (sim: Sim) => sim.log.map((entry) => entry.event).reverse();

describe('demo simulator', () => {
  it('builds the Unichain vault through Lasna', () => {
    const sim = createSim();
    expect(sim.satellite).toBe('pending');
    run(sim, 2 * HOP + 0.1);
    expect(sim.satellite).toBe('open');
    expect(events(sim)).toEqual(['PlanRegistered', 'CallbackQueued · deployFor()', 'VaultCreated']);
  });

  it('pays both chains in the plan shares when the owner stays silent', () => {
    const sim = createSim();
    run(sim, WAIT + CRON + REVIEW + CRON + 8);
    expect(sim.status).toBe('paid');
    expect(sim.vault).toEqual({ base: 0, unichain: 0 });
    expect(sim.received.map((heir) => Number(heir.base.toFixed(6)))).toEqual([0.04, 0.024, 0.016]);
    expect(sim.received.map((heir) => Number(heir.unichain.toFixed(6)))).toEqual([0.02, 0.012, 0.008]);
    expect(sim.received.reduce((sum, heir) => sum + heir.usdc, 0)).toBeCloseTo(funding.usdc);
    expect(events(sim)).toContain('ClaimOpened');
    expect(events(sim).slice(-2)).toEqual(['OwnerAssetsCollected', 'SatelliteDistributed']);
  });

  it('restarts the waiting time when a Unichain transfer reaches Base', () => {
    const sim = createSim();
    run(sim, 10);
    act(sim, { kind: 'transfer', chain: 'unichain' });
    expect(canAct(sim, { kind: 'transfer', chain: 'base' })).toBe(false);
    run(sim, 2 * HOP + 0.1);
    expect(sim.lastAlive).toBeCloseTo(10, 0);
    run(sim, WAIT - 3);
    expect(sim.status).toBe('active');
  });

  it('sends WETH on Base, and a plain ETH send is not a sign of life', () => {
    const sim = createSim();
    run(sim, 6);
    act(sim, { kind: 'plainEth' });
    expect(sim.log[0].event).toBe('No event');
    expect(sim.busy.heartbeat).toBe(false);
    run(sim, 2 * HOP + 0.1);
    expect(sim.lastAlive).toBe(0);
    expect(events(sim)).not.toContain('Heartbeat');
    act(sim, { kind: 'transfer', chain: 'base' });
    expect(sim.log[0].note).toContain('WETH');
    run(sim, 2 * HOP + 0.1);
    expect(sim.lastAlive).toBeCloseTo(6 + 2 * HOP + 0.1, 0);
  });

  it('keeps counting down after plain ETH during review', () => {
    const sim = createSim();
    run(sim, WAIT + CRON + HOP + 0.2);
    expect(sim.status).toBe('review');
    act(sim, { kind: 'plainEth' });
    run(sim, REVIEW + CRON);
    expect(['paying', 'paid']).toContain(sim.status);
  });

  it('lets a transfer during review cancel the claim', () => {
    const sim = createSim();
    run(sim, WAIT + CRON + HOP + 0.2);
    expect(sim.status).toBe('review');
    act(sim, { kind: 'transfer', chain: 'base' });
    run(sim, 2 * HOP + 0.1);
    expect(sim.status).toBe('active');
    expect(sim.claimOpenedAt).toBeNull();
  });

  it('opens a claim early once two contacts confirm, and a check-in stops it', () => {
    const sim = createSim();
    run(sim, 4);
    act(sim, { kind: 'confirm', contact: 0 });
    expect(sim.status).toBe('active');
    act(sim, { kind: 'confirm', contact: 2 });
    expect(sim.status).toBe('review');
    expect(sim.claimReason).toBe('contacts');
    act(sim, { kind: 'checkIn' });
    expect(sim.status).toBe('active');
    expect(sim.contacts).toEqual([false, false, false]);
  });
});
