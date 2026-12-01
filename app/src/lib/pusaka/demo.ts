import { parseEther, type Address } from 'viem';
import { reviewDeadline, unixNow } from './math';
import type { LoopKind, LoopTrace, Network, Plan, PlanAction, PlanInput, VaultNetwork } from './types';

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

interface DemoRecord {
  address: Address;
  input: Omit<PlanInput, 'funding' | 'heirs'> & { funding: string; heirs: { address: Address; share: string; name?: string }[] };
  remote: string;
  lastAlive: number;
  clockOffset: number;
  confirmations: Address[];
  claimByContacts: number | null;
  history: LoopTrace[];
}

type DemoOperation = PlanAction | 'transfer' | 'advance' | { fund: VaultNetwork; amount: bigint };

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
    input: { ...input, funding: String(input.funding), heirs: input.heirs.map((heir) => ({ ...heir, share: String(heir.share) })) },
    remote: '0',
    lastAlive,
    clockOffset: 0,
    confirmations: [],
    claimByContacts: null,
    history: [],
  };
}

export function resetExample(now = unixNow()) {
  const record = newDemo({
    heirs: demoHeirs, split: 'custom', witnesses: demoContacts, ...demoPeriods,
    useSatellite: true, funding: parseEther('0.08'),
  }, demoAddress(4095), now - 85);
  record.remote = String(parseEther('0.04'));
  record.history = [trace('heartbeat', 'unichain', record.lastAlive - 4, 'base', 4)];
  storeRecord('demo', record);
}

export function createDemoPlan(input: PlanInput) {
  const id = `demo-${crypto.randomUUID()}`;
  const record = newDemo(input, demoAddress(4095), unixNow());
  storeRecord(id, record);
  return id;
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
  const status = now >= finalizeAt ? 'distributed' : now >= openAt ? 'review' : 'active';
  const homePaid = status === 'distributed';
  const satellitePaid = now >= satelliteAt;
  const funding = BigInt(input.funding);
  const remote = BigInt(record.remote);
  const plan: Plan = {
    id,
    owner: demoOwner,
    heirs: input.heirs.map((heir) => ({ ...heir, share: BigInt(heir.share) })),
    witnesses: input.witnesses.map((address) => ({ address, confirmed: record.confirmations.includes(address) })),
    witnessCount: record.confirmations.length,
    waitingPeriod: input.waitingPeriod,
    reviewPeriod: input.reviewPeriod,
    lastAlive,
    claimOpenedAt: status === 'active' ? null : openAt,
    status,
    vaults: [
      { chain: 'base', address: record.address, balance: homePaid ? 0n : funding, paid: homePaid ? funding : null, paidOut: homePaid },
      ...((input.useSatellite || ('satellite' in input && !!input.satellite)) ? [{
        chain: 'unichain' as const, address: demoSatellite, balance: satellitePaid ? 0n : remote, paid: satellitePaid ? remote : null, paidOut: satellitePaid,
      }] : []),
    ],
    demo: true,
  };
  const traces = [...history];
  if (now >= openAt && record.claimByContacts === null) traces.push(trace('claim', 'lasna', openAt - 3, 'base'));
  if (homePaid) {
    traces.push(trace('payout', 'lasna', finalizeAt - 3, 'base'));
    if (plan.vaults.length > 1) {
      const crossChain = trace('satellite', 'base', finalizeAt, 'unichain', 5);
      traces.push(now >= satelliteAt ? crossChain : { ...crossChain, callback: undefined });
    }
  }
  return { plan, traces: traces.reverse(), now, next: now < openAt ? openAt : now < finalizeAt ? finalizeAt : plan.vaults.length > 1 && !satellitePaid ? satelliteAt : null };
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
    if (plan.status !== 'active') throw new Error('Funding is available while the plan is active.');
    if (operation.fund === 'base') record.input.funding = String(BigInt(record.input.funding) + operation.amount);
    else if (plan.vaults.length > 1) record.remote = String(BigInt(record.remote) + operation.amount);
  } else if (operation === 'confirmClaim') {
    const pending = plan.witnesses.find((contact) => !contact.confirmed);
    if (plan.status !== 'active' || !pending) throw new Error('The claim is already open.');
    record.confirmations = [...record.confirmations, pending.address];
    if (record.confirmations.length >= 2) record.claimByContacts = now;
  } else {
    if (plan.status !== 'active' && plan.status !== 'review') throw new Error('The payout is complete.');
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
