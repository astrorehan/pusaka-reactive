// A compressed, in-browser model of one Pusaka plan across Base, Lasna and Unichain.
// It follows the contract rules (heartbeats, two-contact claims, review, revision checks on callbacks) but runs in
// simulated seconds, so a judge can watch a whole plan in under a minute and step in at any point.
import type { Hash } from 'viem';
import { recordedLoops } from '../../lib/pusaka/recordedDemo';
import type { Network } from '../../lib/pusaka/types';

export const WAIT = 24;
export const REVIEW = 15;
export const CRON = 5;
export const HOP = 1.3;

export const simHeirs = [
  { name: 'Aisha', share: 50 },
  { name: 'Omar', share: 30 },
  { name: 'Layla', share: 20 },
] as const;
export const funding = { base: 0.08, unichain: 0.04, usdc: 30 };

/** Node ids a flight can start or end at. */
export type Anchor = Network | 'vault:base' | 'vault:unichain' | `heir:${number}`;
export type Tone = 'vault' | 'heartbeat' | 'claim' | 'payout' | 'coin';

export interface Flight { id: number; from: Anchor; to: Anchor; start: number; duration: number; tone: Tone; label?: string; heir?: number }
export interface LogEntry { id: number; at: number; chain: Network; event: string; note: string; proof?: { chain: Network; hash: Hash } }
export interface Received { base: number; unichain: number; usdc: number }

export type Status = 'active' | 'review' | 'paying' | 'paid';

interface Job { at: number; run: (sim: Sim) => void }

export interface Sim {
  now: number;
  status: Status;
  revision: number;
  lastAlive: number;
  claimOpenedAt: number | null;
  claimReason: 'inactivity' | 'contacts' | null;
  contacts: boolean[];
  satellite: 'pending' | 'open' | 'paid';
  vault: { base: number; unichain: number };
  pledgedUsdc: number;
  received: Received[];
  /** Simulated second at which each heir last received funds, for the arrival flash. */
  landedAt: number[];
  flights: Flight[];
  log: LogEntry[];
  caption: string;
  cron: { next: number; count: number; lastAt: number; lastNote: string };
  busy: { heartbeat: boolean; reactive: boolean };
  jobs: Job[];
  seq: number;
}

export type Action =
  | { kind: 'transfer'; chain: 'base' | 'unichain' }
  /** A plain ETH send: real wallet activity that emits no event, so it is not a sign of life. */
  | { kind: 'plainEth' }
  | { kind: 'checkIn' }
  | { kind: 'confirm'; contact: number };

const proof = {
  registered: { chain: 'base', hash: recordedLoops.vault.origin.hash },
  deployFor: { chain: 'lasna', hash: recordedLoops.vault.reactive.hash },
  vaultCreated: { chain: 'unichain', hash: recordedLoops.vault.callback.hash },
  transfer: { chain: 'unichain', hash: recordedLoops.heartbeat.origin.hash },
  heartbeatQueued: { chain: 'lasna', hash: recordedLoops.heartbeat.reactive.hash },
  heartbeat: { chain: 'base', hash: recordedLoops.heartbeat.callback.hash },
  claimTick: { chain: 'lasna', hash: recordedLoops.claim.origin.hash },
  claimQueued: { chain: 'lasna', hash: recordedLoops.claim.reactive.hash },
  claimOpened: { chain: 'base', hash: recordedLoops.claim.callback.hash },
  payoutTick: { chain: 'lasna', hash: recordedLoops.payout.origin.hash },
  finalizeQueued: { chain: 'lasna', hash: recordedLoops.payout.reactive.hash },
  distributed: { chain: 'base', hash: recordedLoops.payout.callback.hash },
  payoutQueued: { chain: 'lasna', hash: recordedLoops.satellite.reactive.hash },
  satelliteDistributed: { chain: 'unichain', hash: recordedLoops.satellite.callback.hash },
} satisfies Record<string, LogEntry['proof']>;

export function deadline(sim: Sim) {
  return sim.lastAlive + WAIT;
}

export function reviewEnd(sim: Sim) {
  return sim.claimOpenedAt === null ? null : sim.claimOpenedAt + REVIEW;
}

export function createSim(): Sim {
  const sim: Sim = {
    now: 0,
    status: 'active',
    revision: 0,
    lastAlive: 0,
    claimOpenedAt: null,
    claimReason: null,
    contacts: [false, false, false],
    satellite: 'pending',
    vault: { base: funding.base, unichain: funding.unichain },
    pledgedUsdc: funding.usdc,
    received: simHeirs.map(() => ({ base: 0, unichain: 0, usdc: 0 })),
    landedAt: simHeirs.map(() => -Infinity),
    flights: [],
    log: [],
    caption: 'You signed one transaction on Base. Reactive is now building your Unichain vault.',
    cron: { next: 3, count: 0, lastAt: -Infinity, lastNote: '' },
    busy: { heartbeat: false, reactive: false },
    jobs: [],
    seq: 0,
  };
  log(sim, 'base', 'PlanRegistered', 'Plan created and funded with 0.08 ETH. It asks for a Unichain vault.', proof.registered);
  fly(sim, 'base', 'lasna', 'vault', 'SatelliteRequested');
  later(sim, HOP, (s) => {
    log(s, 'lasna', 'CallbackQueued · deployFor()', 'Reactive carries the plan’s split to Unichain.', proof.deployFor);
    fly(s, 'lasna', 'unichain', 'vault', 'deployFor()');
  });
  later(sim, 2 * HOP, (s) => {
    s.satellite = 'open';
    log(s, 'unichain', 'VaultCreated', 'Same split, same heirs. You never touched Unichain.', proof.vaultCreated);
    s.caption = 'Your plan is set up on both chains. Now do nothing and watch, or show you’re still here.';
  });
  later(sim, 2 * HOP + 0.8, (s) => {
    log(s, 'unichain', 'AssetPledged', '30 USDC pledged. It stays in your wallet until a payout runs.');
  });
  return sim;
}

/** Advance the model by `dt` simulated seconds. */
export function step(sim: Sim, dt: number) {
  const end = sim.now + dt;
  for (;;) {
    const due = sim.jobs.reduce<Job | null>((first, job) => job.at <= end && (!first || job.at < first.at) ? job : first, null);
    const cronDue = sim.status !== 'paid' && sim.cron.next <= end;
    if (!due && !cronDue) break;
    if (cronDue && (!due || sim.cron.next <= due.at)) {
      sim.now = sim.cron.next;
      sim.cron.next += CRON;
      cronTick(sim);
    } else if (due) {
      sim.now = due.at;
      sim.jobs.splice(sim.jobs.indexOf(due), 1);
      due.run(sim);
    }
  }
  sim.now = end;
  sim.flights = sim.flights.filter((flight) => flight.start + flight.duration > sim.now);
}

export function canAct(sim: Sim, action: Action) {
  switch (action.kind) {
    case 'transfer': return (sim.status === 'active' || sim.status === 'review') && !sim.busy.heartbeat;
    case 'plainEth': return sim.status === 'active' || sim.status === 'review';
    case 'checkIn': return sim.status === 'active' || (sim.status === 'review' && sim.now < (reviewEnd(sim) ?? 0));
    case 'confirm': return sim.status === 'active' && !sim.contacts[action.contact];
  }
}

export function act(sim: Sim, action: Action) {
  if (!canAct(sim, action)) return;
  if (action.kind === 'transfer') transfer(sim, action.chain);
  else if (action.kind === 'plainEth') {
    log(sim, 'base', 'No event', 'You sent plain ETH on Base. It emits no event, so Reactive doesn’t see it. The clock keeps running.');
    sim.caption = 'Plain ETH sends don’t count as a sign of life. Check in, or send WETH or USDC instead.';
  } else if (action.kind === 'checkIn') {
    const stopping = sim.status === 'review';
    recordHeartbeat(sim, sim.now);
    log(sim, 'base', 'CheckIn', stopping ? 'You pressed Check in on Base. The payout is cancelled.' : 'You pressed Check in on Base. The waiting time starts again.');
    sim.caption = stopping ? 'Payout stopped. During the countdown, the owner always has the last word.' : 'Checked in on Base. The clock is full again.';
  } else confirmContact(sim, action.contact);
}

function transfer(sim: Sim, chain: 'base' | 'unichain') {
  const observedAt = sim.now;
  const token = chain === 'unichain' ? 'USDC' : 'WETH';
  sim.busy.heartbeat = true;
  log(sim, chain, 'Transfer', `You sent ${token} on ${chain === 'base' ? 'Base' : 'Unichain'}. Ordinary activity, no Pusaka app involved.`,
    chain === 'unichain' ? proof.transfer : undefined);
  sim.caption = `Reactive is watching your wallet on ${chain === 'base' ? 'Base' : 'Unichain'}. It saw that transfer.`;
  fly(sim, chain, 'lasna', 'heartbeat', 'Transfer');
  later(sim, HOP, (s) => {
    log(s, 'lasna', 'HeartbeatQueued', 'Reactive turns the transfer into a sign of life (a heartbeat) for Base.', proof.heartbeatQueued);
    fly(s, 'lasna', 'base', 'heartbeat', 'heartbeat()');
  });
  later(sim, 2 * HOP, (s) => {
    s.busy.heartbeat = false;
    if (s.status === 'paying' || s.status === 'paid') return;
    const end = reviewEnd(s);
    if (s.status === 'review' && end !== null && s.now >= end) {
      log(s, 'base', 'Heartbeat ignored', 'Too late: the countdown had already ended, so the payout goes ahead.');
      return;
    }
    if (s.status === 'active' && observedAt + WAIT <= s.now) return;
    const stopping = s.status === 'review';
    recordHeartbeat(s, observedAt);
    log(s, 'base', 'Heartbeat', stopping ? 'A sign of life during the countdown: the payout is cancelled.' : `Waiting time restarted: the new deadline is ${WAIT} s after the transfer.`, proof.heartbeat);
    s.caption = stopping
      ? 'Your transfer reached Base in time and cancelled the payout. Nobody had to press a button.'
      : 'Your sign of life crossed from one chain to another in about a second. The clock is full again.';
  });
}

function recordHeartbeat(sim: Sim, at: number) {
  sim.lastAlive = Math.max(sim.lastAlive, at);
  sim.status = 'active';
  sim.claimOpenedAt = null;
  sim.claimReason = null;
  sim.contacts = sim.contacts.map(() => false);
  sim.revision += 1;
}

function confirmContact(sim: Sim, contact: number) {
  sim.contacts[contact] = true;
  const count = sim.contacts.filter(Boolean).length;
  log(sim, 'base', 'WitnessConfirmed', `Trusted contact ${contact + 1} confirmed (${count} of 2 needed).`);
  sim.caption = count < 2 ? 'One contact confirmed. One more starts the payout countdown early.' : sim.caption;
  if (count >= 2) openClaim(sim, 'contacts');
}

function openClaim(sim: Sim, reason: 'inactivity' | 'contacts') {
  sim.status = 'review';
  sim.claimOpenedAt = sim.now;
  sim.claimReason = reason;
  sim.revision += 1;
  log(sim, 'base', 'ClaimOpened', reason === 'contacts'
    ? `Two contacts confirmed, so the payout countdown (review) runs for ${REVIEW} s.`
    : `The waiting time ran out, so the payout countdown (review) runs for ${REVIEW} s.`, reason === 'inactivity' ? proof.claimOpened : undefined);
  sim.caption = 'The payout countdown has started. You can still stop it: check in, or send WETH or USDC, before it ends.';
}

function cronTick(sim: Sim) {
  sim.cron.count += 1;
  sim.cron.lastAt = sim.now;
  const end = reviewEnd(sim);
  if (sim.busy.reactive) {
    sim.cron.lastNote = 'Callback on its way';
  } else if (sim.status === 'active' && sim.now >= deadline(sim)) {
    sim.cron.lastNote = 'Deadline passed';
    sim.busy.reactive = true;
    const revision = sim.revision;
    log(sim, 'lasna', 'Cron100', 'Reactive’s scheduled check finds the waiting time has passed.', proof.claimTick);
    log(sim, 'lasna', 'CallbackQueued · triggerByInactivity()', 'Reactive asks Base to start the payout countdown.', proof.claimQueued);
    sim.caption = 'Silence emits no event, so Reactive’s own clock checks the deadline, then calls Base.';
    fly(sim, 'lasna', 'base', 'claim', 'triggerByInactivity()');
    later(sim, HOP, (s) => {
      s.busy.reactive = false;
      if (revision !== s.revision || s.status !== 'active') {
        log(s, 'base', 'Callback ignored', 'The plan changed while Reactive’s call travelled, so nothing happens.');
        return;
      }
      openClaim(s, 'inactivity');
    });
  } else if (sim.status === 'review' && end !== null && sim.now >= end) {
    sim.cron.lastNote = 'Countdown ended';
    sim.busy.reactive = true;
    sim.status = 'paying';
    log(sim, 'lasna', 'Cron100', 'Reactive’s scheduled check finds the countdown has ended.', proof.payoutTick);
    log(sim, 'lasna', 'CallbackQueued · finalize()', 'Reactive asks the plan on Base to pay out.', proof.finalizeQueued);
    sim.caption = 'The countdown ended and nobody stopped it. Reactive tells Base to pay the heirs.';
    fly(sim, 'lasna', 'base', 'payout', 'finalize()');
    later(sim, HOP, payBase);
  } else {
    sim.cron.lastNote = 'Nothing due';
  }
}

function payBase(sim: Sim) {
  const amount = sim.vault.base;
  sim.vault.base = 0;
  log(sim, 'base', 'Distributed', 'Base pays every heir their share of 0.08 ETH. Heirs need no gas and no app.', proof.distributed);
  sim.caption = 'Base paid the heirs. Reactive uses that payout event to pay Unichain too.';
  payHeirs(sim, 'base', (share) => ({ base: amount * share }));
  later(sim, 0.9, (s) => fly(s, 'base', 'lasna', 'payout', 'Distributed'));
  later(sim, 0.9 + HOP, (s) => {
    log(s, 'lasna', 'CallbackQueued · payout()', 'Reactive saw Base finish and calls the Unichain vault.', proof.payoutQueued);
    fly(s, 'lasna', 'unichain', 'payout', 'payout()');
  });
  later(sim, 0.9 + 2 * HOP, payUnichain);
}

function payUnichain(sim: Sim) {
  const eth = sim.vault.unichain;
  const usdc = sim.pledgedUsdc;
  sim.vault.unichain = 0;
  sim.pledgedUsdc = 0;
  sim.satellite = 'paid';
  log(sim, 'unichain', 'OwnerAssetsCollected', `The vault collects the ${usdc} pledged USDC from the owner’s wallet.`);
  log(sim, 'unichain', 'SatelliteDistributed', 'Unichain pays the same shares in ETH and USDC.', proof.satelliteDistributed);
  payHeirs(sim, 'unichain', (share) => ({ unichain: eth * share, usdc: usdc * share }));
  later(sim, 1.6, (s) => {
    s.busy.reactive = false;
    s.status = 'paid';
    s.caption = 'Both chains paid, in the same shares. No server or company stepped in: no keeper, no relayer.';
  });
}

function payHeirs(sim: Sim, chain: 'base' | 'unichain', amounts: (share: number) => Partial<Received>) {
  simHeirs.forEach((heir, index) => {
    const delay = index * 0.18;
    later(sim, delay, (s) => fly(s, `vault:${chain}`, `heir:${index}`, 'coin', undefined, index, 1.1));
    later(sim, delay + 1.1, (s) => {
      const add = amounts(heir.share / 100);
      const target = s.received[index];
      target.base += add.base ?? 0;
      target.unichain += add.unichain ?? 0;
      target.usdc += add.usdc ?? 0;
      s.landedAt[index] = s.now;
    });
  });
}

function later(sim: Sim, delay: number, run: Job['run']) {
  sim.jobs.push({ at: sim.now + delay, run });
}

function fly(sim: Sim, from: Anchor, to: Anchor, tone: Tone, label?: string, heir?: number, duration = HOP) {
  sim.flights.push({ id: ++sim.seq, from, to, start: sim.now, duration, tone, label, heir });
}

function log(sim: Sim, chain: Network, event: string, note: string, evidence?: LogEntry['proof']) {
  sim.log.unshift({ id: ++sim.seq, at: sim.now, chain, event, note, proof: evidence });
}
