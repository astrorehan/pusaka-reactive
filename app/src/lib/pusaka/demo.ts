import { parseEther, type Address } from 'viem';
import { actionAvailable } from './actions';
import { availableShares, reviewDeadline, unixNow } from './math';
import type { Bequest, LoopKind, LoopTrace, Network, Plan, PlanAction, PlanInput, VaultNetwork } from './types';

function demoAddress(index: number): Address {
  return `0x${index.toString(16).padStart(40, '0')}`;
}

export const demoOwner = demoAddress(4096);
export const demoSatellite = demoAddress(8192);
export const demoContacts = [4097, 4098, 4099].map(demoAddress);
export const demoHeirs = [
  { name: 'Aisha', address: demoAddress(4100), share: 50n },
  { name: 'Omar', address: demoAddress(4101), share: 30n },
  { name: 'Layla', address: demoAddress(4102), share: 20n },
];
export const demoPeriods = { waitingPeriod: 120, reviewPeriod: 60 };

/** The n-th example heir address (Aisha, Omar and Layla are the first three). */
export const exampleHeirAddress = (index: number) => demoAddress(4100 + index);

/** Example addresses such as 0x000…1001. Nobody holds a key for them, so anything sent there is gone for good. */
export function isPlaceholderAddress(value: string) {
  const address = value.trim();
  return /^0x[0-9a-f]{40}$/i.test(address) && BigInt(address) < 2n ** 64n;
}

interface DemoRecord {
  address: Address;
  /** Unix seconds when this browser created the demo; older records fall back to `lastAlive`. */
  createdAt?: number;
  input: Omit<PlanInput, 'funding' | 'heirs' | 'bequest'> & {
    funding: string;
    heirs: { address: Address; share: string; name?: string }[];
    bequest?: Omit<Bequest, 'share'> & { share: string };
  };
  remote: string;
  lastAlive: number;
  clockOffset: number;
  confirmations: Address[];
  claimByContacts: number | null;
  history: LoopTrace[];
  closedAt?: number;
  reserves?: Partial<Record<VaultNetwork, string>>;
}

type DemoOperation = Exclude<PlanAction, object | 'finalizePayout'> | 'transfer' | 'advance'
  | { kind: 'deposit' | 'fees' | 'withdraw'; chain: VaultNetwork; amount: bigint };

const keyFor = (id: string) => `pusaka-demo-v1:${id}`;
const memory = new Map<string, DemoRecord>();

function storeRecord(id: string, record: DemoRecord) {
  memory.set(id, record);
  try { localStorage.setItem(keyFor(id), JSON.stringify(record)); } catch { /* The in-memory demo remains usable. */ }
}

function retrieveRecord(id: string): DemoRecord | null {
  try {
    const value = localStorage.getItem(keyFor(id));
    if (value) return JSON.parse(value) as DemoRecord;
  } catch { /* A new example can still be started. */ }
  return memory.get(id) ?? null;
}

function trace(kind: LoopKind, origin: Network, at: number, to: 'base' | 'unichain', delay = 3): LoopTrace {
  return {
    id: `${kind}:${at}`,
    kind,
    origin: { chain: origin, timestamp: at },
    reactive: { chain: 'lasna', timestamp: at + 1 },
    callback: { chain: to, timestamp: at + delay },
  };
}

function newDemo(input: PlanInput, address: Address, lastAlive: number): DemoRecord {
  return {
    address,
    input: {
      ...input,
      funding: String(input.funding),
      heirs: input.heirs.map((heir) => ({ ...heir, share: String(heir.share) })),
      bequest: input.bequest && { ...input.bequest, share: String(input.bequest.share) },
    },
    remote: '0',
    lastAlive,
    clockOffset: 0,
    confirmations: [],
    claimByContacts: null,
    history: [],
  };
}

function exampleRecord(lastAlive: number) {
  const record = newDemo({
    heirs: demoHeirs, split: 'custom', witnesses: demoContacts, ...demoPeriods,
    useSatellite: true, funding: parseEther('0.08'),
  }, demoAddress(4095), lastAlive);
  record.remote = String(parseEther('0.04'));
  return record;
}

export function resetExample(now = unixNow()) {
  const record = exampleRecord(now - 85);
  record.history = [trace('heartbeat', 'unichain', record.lastAlive - 4, 'base', 4)];
  storeRecord('demo', record);
}

export function readGuidedDemo(start: number, stage: number) {
  const record = exampleRecord(stage === 0 ? start - 85 : start);
  if (stage > 0) record.history = [trace('heartbeat', 'unichain', start - 4, 'base', 4)];
  const claim = start + demoPeriods.waitingPeriod + 3;
  const payout = claim + demoPeriods.reviewPeriod + 3 + 5;
  return snapshot('demo', record, stage < 2 ? start : stage === 2 ? claim : payout);
}

export function createDemoPlan(input: PlanInput) {
  const id = `demo-${crypto.randomUUID()}`;
  const now = unixNow();
  const record = { ...newDemo(input, demoAddress(4095), now), createdAt: now };
  storeRecord(id, record);
  return id;
}

export interface DemoSummary { id: string; heirs: number; funding: bigint; createdAt: number }

/** Demo plans made with Create a plan in this browser, newest first. The guided example plan is left out. */
export function listDemoPlans(): DemoSummary[] {
  const records = new Map<string, DemoRecord>();
  let keys: string[] = [];
  try { keys = Object.keys(localStorage).filter((key) => key.startsWith(keyFor('demo-'))); }
  catch { /* Storage is unavailable; plans made during this visit are still in memory. */ }
  for (const key of keys) {
    try {
      const value = localStorage.getItem(key);
      if (value) records.set(key.slice(keyFor('').length), JSON.parse(value) as DemoRecord);
    } catch { /* Skip a record this browser can't read. */ }
  }
  for (const [id, record] of memory) if (id.startsWith('demo-') && !records.has(id)) records.set(id, record);
  return [...records].filter(([, record]) => Array.isArray(record?.input?.heirs) && /^\d+$/.test(String(record.input.funding)))
    .map(([id, record]) => ({ id, heirs: record.input.heirs.length, funding: BigInt(record.input.funding), createdAt: record.createdAt ?? record.lastAlive }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

function getRecord(id: string, now: number) {
  const stored = retrieveRecord(id);
  if (stored || id !== 'demo') return stored;
  resetExample(now);
  return retrieveRecord(id);
}

function snapshot(id: string, record: DemoRecord, realTime: number) {
  const { input, lastAlive, history } = record;
  const now = realTime + record.clockOffset;
  const openAt = record.claimByContacts ?? lastAlive + input.waitingPeriod + 3;
  const finalizeAt = openAt + input.reviewPeriod + 3;
  const satelliteAt = finalizeAt + 5;
  const status = record.closedAt !== undefined ? 'closed' : now >= finalizeAt ? 'distributed' : now >= openAt ? 'review' : 'active';
  const homePaid = status === 'distributed';
  const satellitePaid = homePaid && now >= satelliteAt;
  const closed = status === 'closed';
  const funding = BigInt(input.funding);
  const remote = BigInt(record.remote);
  const callbackFunds = (chain: VaultNetwork) => ({ reserve: BigInt(record.reserves?.[chain] ?? '0'), debt: 0n });
  const plan: Plan = {
    id,
    owner: demoOwner,
    heirs: input.heirs.map((heir) => ({ ...heir, share: BigInt(heir.share) })),
    bequest: input.bequest && { ...input.bequest, share: BigInt(input.bequest.share) },
    witnesses: input.witnesses.map((address) => ({ address, confirmed: record.confirmations.includes(address) })),
    witnessCount: record.confirmations.length,
    waitingPeriod: input.waitingPeriod,
    reviewPeriod: input.reviewPeriod,
    lastAlive,
    claimOpenedAt: status === 'review' || homePaid ? openAt : null,
    claimReason: status === 'review' || homePaid ? record.claimByContacts === null ? 'inactivity' : 'contacts' : undefined,
    status,
    vaults: [
      { chain: 'base', address: record.address, balance: homePaid ? 0n : funding, paid: homePaid ? funding : null,
        state: homePaid ? 'paid' : closed ? 'released' : 'open', callbackFunds: callbackFunds('base') },
      ...((input.useSatellite || ('satellite' in input && !!input.satellite)) ? [{
        chain: 'unichain' as const, address: demoSatellite, balance: satellitePaid ? 0n : remote, paid: satellitePaid ? remote : null,
        state: satellitePaid ? 'paid' as const : closed ? 'released' as const : 'open' as const, callbackFunds: callbackFunds('unichain'),
      }] : []),
    ],
    demo: true,
  };
  const traces = [...history];
  if (!closed && now >= openAt && record.claimByContacts === null) traces.push(trace('claim', 'lasna', openAt - 3, 'base'));
  if (homePaid) {
    traces.push(trace('payout', 'lasna', finalizeAt - 3, 'base'));
    if (plan.vaults.length > 1) {
      const crossChain = trace('satellite', 'base', finalizeAt, 'unichain', 5);
      traces.push(now >= satelliteAt ? crossChain : { ...crossChain, callback: undefined });
    }
  }
  const next = closed ? null : now < openAt ? openAt : now < finalizeAt ? finalizeAt : plan.vaults.length > 1 && !satellitePaid ? satelliteAt : null;
  return { plan, traces: traces.reverse(), now, next };
}

export function readDemo(id: string, now = unixNow()) {
  const record = getRecord(id, now);
  return record ? snapshot(id, record, now) : null;
}

export function changeDemo(id: string, operation: DemoOperation) {
  const realTime = unixNow();
  const record = getRecord(id, realTime);
  if (!record) throw new Error('This demo plan is missing from this browser.');
  const current = snapshot(id, record, realTime);
  const { plan, now, next, traces } = current;

  if (operation === 'advance') {
    if (next !== null) record.clockOffset += next - now;
  } else if (typeof operation === 'object') {
    if (!actionAvailable(plan, operation, now)) throw new Error('This action is unavailable in the plan’s current state.');
    const { kind, chain, amount } = operation;
    if (kind === 'fees') {
      record.reserves = { ...record.reserves, [chain]: String(BigInt(record.reserves?.[chain] ?? '0') + amount) };
    } else {
      const balance = BigInt(chain === 'base' ? record.input.funding : record.remote);
      if (kind === 'withdraw' && amount > balance) throw new Error('The withdrawal exceeds the vault balance.');
      if (kind === 'deposit' && availableShares(balance + amount, plan.heirs, plan.bequest?.share).some((share) => share === 0n)) {
        throw new Error('Increase the deposit so every heir receives a share.');
      }
      const updated = String(kind === 'withdraw' ? balance - amount : balance + amount);
      if (chain === 'base') record.input.funding = updated;
      else record.remote = updated;
      if (kind === 'withdraw' && plan.status === 'active') {
        record.lastAlive = now;
        record.confirmations = [];
      }
    }
  } else if (operation === 'cancelPlan') {
    if (plan.status !== 'active') throw new Error('Only an active plan can be closed.');
    record.closedAt = now;
  } else if (operation === 'confirmClaim') {
    const pending = plan.witnesses.find((contact) => !contact.confirmed);
    if (plan.status !== 'active' || !pending) throw new Error('The claim is already open.');
    record.confirmations = [...record.confirmations, pending.address];
    if (record.confirmations.length >= 2) record.claimByContacts = now;
  } else {
    if (plan.status !== 'active' && plan.status !== 'review') throw new Error('This plan no longer accepts check-ins.');
    const end = reviewDeadline(plan);
    if (plan.status === 'review' && end !== null && now >= end) throw new Error('The review period has ended.');
    record.history = traces.slice().reverse();
    if (operation === 'transfer') {
      const activity = trace('heartbeat', 'unichain', now - 4, 'base', 4);
      if (!record.history.some(({ id }) => id === activity.id)) record.history.push(activity);
    }
    record.lastAlive = now;
    record.claimByContacts = null;
    record.confirmations = [];
  }
  storeRecord(id, record);
}
