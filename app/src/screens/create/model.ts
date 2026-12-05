import { addressFrom, addressProblem } from '../../lib/pusaka/chains';
import { demoContacts, demoHeirs, exampleHeirAddress, isPlaceholderAddress } from '../../lib/pusaka/demo';
import { sharePercent } from '../../lib/format';
import { availableShares, bequestAmount, MAX_BEQUEST_SHARE, parseFunding, WAD } from '../../lib/pusaka/math';
import type { Address } from 'viem';
import type { PlanInput, Relation, SplitMode } from '../../lib/pusaka/types';
import { EMPTY_FAMILY, faraid, type Family, type FaraidResult } from './faraid';

export const MAX_HEIRS = 12;
export const SPLIT_LABELS: Record<SplitMode, string> = {
  equal: 'Equal shares', custom: 'Custom shares', faraid: 'Faraid',
};
export type Step = 1 | 2 | 3;
export type TimeUnit = 'minutes' | 'hours' | 'days';

type Contact = { name: string; address: string };
type DraftHeir = Contact & { id: string; percent: string };
type DraftBequest = { address: string; percent: string };

export interface Draft {
  mode: SplitMode;
  heirs: DraftHeir[];
  family: Family;
  contacts: Record<string, Contact>;
  witnesses: string[];
  bequest?: DraftBequest;
  wait: string;
  waitUnit: TimeUnit;
  review: string;
  reviewUnit: TimeUnit;
  useSatellite: boolean;
  funding: string;
}

export interface ResolvedHeir extends Contact {
  id: string;
  label: string;
  share: bigint;
  relation?: Relation;
  reason?: string;
}

export interface Resolved {
  heirs: ResolvedHeir[];
  total: bigint;
  customSum?: bigint;
  faraid?: FaraidResult;
}

export interface Vis {
  blur(key: string): void;
  show(key: string): string | undefined;
}

export const fieldId = (key: string) => `create-${key.replaceAll('.', '-')}`;
export const percentOf = sharePercent;
export const newHeir = (): DraftHeir => ({ id: crypto.randomUUID(), name: '', address: '', percent: '' });

const UNITS: Record<TimeUnit, number> = { minutes: 60, hours: 3600, days: 86400 };

export function initialDraft(mode: string | null, demo: boolean): Draft {
  return {
    mode: mode === 'custom' || mode === 'faraid' ? mode : 'equal',
    heirs: [{ ...newHeir(), percent: mode === 'custom' ? '100' : '' }],
    family: EMPTY_FAMILY,
    contacts: {},
    witnesses: ['', '', ''],
    wait: '180',
    waitUnit: 'days',
    review: '7',
    reviewUnit: 'days',
    useSatellite: true,
    funding: demo ? '0.08' : '',
  };
}

export function demoTiming(draft: Draft): Draft {
  return { ...draft, wait: '2', waitUnit: 'minutes', review: '1', reviewUnit: 'minutes' };
}

/** A family that shows every kind of faraid answer: fixed shares, a son and daughter sharing the rest, an excluded sister. */
export const EXAMPLE_FAMILY: Family = { spouse: 'wife', wives: 1, father: true, mother: true, sons: 1, daughters: 1, brothers: 0, sisters: 1 };

/**
 * The test example: example heirs, contacts and funding, and 2-minute / 1-minute timing so a full payout can be
 * watched in minutes. Its addresses belong to nobody, which the setup screens point out outside demo mode.
 */
export function fillExample(draft: Draft): Draft {
  const filled = { ...demoTiming(draft), witnesses: demoContacts, funding: '0.08' };
  if (draft.mode === 'faraid') {
    const family = faraid(draft.family).ok ? draft.family : EXAMPLE_FAMILY;
    const result = faraid(family);
    const contacts = result.ok ? Object.fromEntries(result.heirs.map(({ key }, index) => [
      key, { name: draft.contacts[key]?.name ?? '', address: exampleHeirAddress(index) },
    ])) : draft.contacts;
    return { ...filled, family, contacts };
  }
  return { ...filled, heirs: demoHeirs.map((heir) => ({ ...newHeir(), name: heir.name, address: heir.address, percent: String(heir.share) })) };
}

/** Fills only the family shape for a real plan. Wallet addresses must come from the real people. */
export function fillFamilyExample(draft: Draft): Draft {
  if (draft.mode !== 'faraid') return draft;
  const family = faraid(draft.family).ok ? draft.family : EXAMPLE_FAMILY;
  const result = faraid(family);
  const contacts = result.ok ? Object.fromEntries(result.heirs.map(({ key, label }) => [
    key, { name: draft.contacts[key]?.name || label, address: '' },
  ])) : draft.contacts;
  return { ...draft, family, contacts };
}

/** Which parts of a draft still hold example values: addresses nobody owns, or test timing of under an hour. */
export function exampleParts(draft: Draft, resolved: Resolved) {
  return {
    heirs: resolved.heirs.some(({ address }) => isPlaceholderAddress(address)) || (!!draft.bequest && isPlaceholderAddress(draft.bequest.address)),
    contacts: draft.witnesses.some(isPlaceholderAddress),
    quickTiming: (periodSeconds(draft.wait, draft.waitUnit) ?? Infinity) < 3600,
  };
}

function parseHundredths(value: string) {
  const match = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(value.trim());
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0')) : null;
}

export function formatHundredths(value: bigint) {
  return (Number(value) / 100).toFixed(2).replace(/\.?0+$/, '');
}

export function equalPercents(count: number) {
  const each = 10_000n / BigInt(count);
  return Array.from({ length: count }, (_, i) => formatHundredths(i === count - 1 ? 10_000n - each * BigInt(i) : each));
}

export function bequestShare(bequest?: DraftBequest): bigint | null {
  if (!bequest) return null;
  if (bequest.percent.trim() === '1/3') return MAX_BEQUEST_SHARE;
  const percent = parseHundredths(bequest.percent);
  if (percent === null || percent <= 0n) return null;
  const share = percent * WAD / 10_000n;
  return share <= MAX_BEQUEST_SHARE ? share : null;
}

export function resolve(draft: Draft): Resolved {
  if (draft.mode === 'faraid') {
    const result = faraid(draft.family);
    if (!result.ok) return { heirs: [], total: 0n, faraid: result };
    const heirs = result.heirs.map(({ key, label, share, relation, reason }) => ({
      id: key, label, share, relation, reason, name: draft.contacts[key]?.name ?? '', address: draft.contacts[key]?.address ?? '',
    }));
    return { heirs, total: result.total, faraid: result };
  }
  const heirs = draft.heirs.map((heir, i) => ({
    ...heir, label: `Heir ${i + 1}`, share: draft.mode === 'equal' ? 1n : parseHundredths(heir.percent) ?? 0n,
  }));
  return draft.mode === 'equal'
    ? { heirs, total: BigInt(heirs.length) }
    : { heirs, total: 10_000n, customSum: heirs.reduce((sum, heir) => sum + heir.share, 0n) };
}

export function periodSeconds(value: string, unit: TimeUnit) {
  const period = Number(value) * UNITS[unit];
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(period) && period >= 60 && period <= 3650 * 86400 ? period : null;
}

export function periodText(value: string, unit: TimeUnit) {
  return `${Number(value)} ${Number(value) === 1 ? unit.slice(0, -1) : unit}`;
}

function addressErrors(key: string, addresses: string[], owner?: Address) {
  const errors: Record<string, string> = {};
  const seen = new Set<Address>();
  addresses.forEach((value, index) => {
    const address = addressFrom(value);
    const field = `${key}.${index}`;
    if (!address) errors[field] = addressProblem(value);
    else if (address.toLowerCase() === owner?.toLowerCase()) errors[field] = 'Choose an address other than your own.';
    else if (seen.has(address)) errors[field] = 'Use a different address for each person.';
    else seen.add(address);
  });
  return errors;
}

export function heirErrors(draft: Draft, resolved: Resolved, owner?: Address) {
  const errors: Record<string, string> = {};
  if (!resolved.heirs.length) errors.family = resolved.faraid && !resolved.faraid.ok ? resolved.faraid.message : 'Add at least one heir.';
  if (resolved.customSum !== undefined && resolved.customSum !== 10_000n) errors.total = 'Custom shares must add up to 100%.';
  const bequest = bequestShare(draft.bequest);
  const heirPool = WAD - (bequest ?? 0n);
  const addresses = addressErrors('heir', resolved.heirs.map(({ address }) => address), owner);
  resolved.heirs.forEach((heir, index) => {
    if (addresses[`heir.${index}`]) errors[`${heir.id}.address`] = addresses[`heir.${index}`];
    if (heir.share <= 0n || (resolved.customSum !== undefined && heir.share > 10_000n)) {
      errors[`${heir.id}.percent`] = 'Enter 0.01 to 100 with up to two decimal places.';
    } else if (resolved.customSum === resolved.total && heirPool * heir.share / resolved.total < WAD / 10_000n) {
      errors[`${heir.id}.percent`] = 'Each heir must receive at least 0.01% of the full estate.';
    }
  });
  if (draft.bequest) {
    const address = addressErrors('bequest', [draft.bequest.address], owner)['bequest.0'];
    const recipient = addressFrom(draft.bequest.address);
    if (address) errors['bequest.address'] = address;
    else if (recipient && resolved.heirs.some((heir) => addressFrom(heir.address) === recipient)) {
      errors['bequest.address'] = 'Choose a bequest recipient outside the list of heirs.';
    }
    if (!bequest) errors['bequest.percent'] = 'Enter 0.01 to 33.33%, or use one third.';
  }
  return errors;
}

export function settingsErrors(draft: Draft, _demo: boolean, owner?: Address) {
  const errors = addressErrors('witness', draft.witnesses, owner);
  if (!periodSeconds(draft.wait, draft.waitUnit)) errors.wait = 'Choose a whole number between one minute and ten years.';
  if (!periodSeconds(draft.review, draft.reviewUnit)) errors.review = 'Choose a whole number between one minute and ten years.';
  return errors;
}

export function fundingError(draft: Draft, resolved: Resolved) {
  const amount = parseFunding(draft.funding);
  if (!amount) return 'Enter a positive ETH amount with up to 18 decimal places.';
  const bequest = bequestShare(draft.bequest);
  if (bequest && bequestAmount(amount, bequest) === 0n) return 'Increase the funding so the bequest receives a share.';
  if (availableShares(amount, resolved.heirs, bequest ?? undefined).some((share) => share === 0n)) return 'Increase the funding so every heir receives a share.';
  return undefined;
}

export function planInput(draft: Draft, resolved: Resolved): PlanInput {
  return {
    split: draft.mode,
    heirs: resolved.heirs.map(({ address, share, name, relation }) => ({ address: addressFrom(address)!, share, relation, name: name.trim() || undefined })),
    witnesses: draft.witnesses.map((value) => addressFrom(value)!),
    bequest: draft.bequest ? { recipient: addressFrom(draft.bequest.address)!, share: bequestShare(draft.bequest)! } : undefined,
    waitingPeriod: periodSeconds(draft.wait, draft.waitUnit)!,
    reviewPeriod: periodSeconds(draft.review, draft.reviewUnit)!,
    useSatellite: draft.useSatellite,
    faraid: draft.mode === 'faraid' ? {
      deceasedMale: draft.family.spouse !== 'husband',
      siblings: draft.family.brothers + draft.family.sisters,
    } : undefined,
    funding: parseFunding(draft.funding)!,
  };
}
