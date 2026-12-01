import {
  BaseError, UserRejectedRequestError, encodeAbiParameters, isAddressEqual, keccak256, parseEventLogs, toHex, zeroAddress,
  type Address, type Hash, type TransactionReceipt,
} from 'viem';
import { getConnection, getWalletClient, switchChain } from 'wagmi/actions';
import { planAbi, registryAbi, satelliteAbi, satelliteFactoryAbi } from './abi';
import { clients, networks, registry, satelliteFactory } from './chains';
import { logRanges } from './logRanges';
import { availableShares, WAD } from './math';
import type { Plan, PlanAction, PlanInput, PlanStatus, Relation, Vault, VaultNetwork } from './types';
import { walletConfig } from './wagmi';

const statusByIndex: PlanStatus[] = ['unknown', 'active', 'review', 'distributed', 'closed'];
const faraidRelations: Partial<Record<Relation, number>> = { husband: 0, wife: 1, son: 2, daughter: 3, father: 4, mother: 5 };
const anchorParameters = [{ type: 'address' }, { type: 'bytes32' }] as const;

function requiredRegistry() {
  if (!registry) throw new Error('A Base Sepolia registry address is required to load an on-chain plan.');
  return registry;
}

function requiredFactory() {
  if (!satelliteFactory) throw new Error('A Unichain Sepolia factory address is required to create a linked vault.');
  return satelliteFactory;
}

export const usesFixedFaraidShares = (input: PlanInput) =>
  input.split === 'faraid' && input.heirs.some(({ relation }) => relation === 'brother' || relation === 'sister');

export const newPlanSalt = () => toHex(crypto.getRandomValues(new Uint8Array(32)));
const planId = (owner: Address, salt: Hash) => keccak256(encodeAbiParameters(anchorParameters, [owner, salt]));

function sharesConfig(input: PlanInput) {
  const strategy = input.split === 'equal' ? 0 : input.split === 'custom' || usesFixedFaraidShares(input) ? 1 : 2;
  const shares = strategy === 1 ? availableShares(WAD, input.heirs) : [];
  return {
    strategy,
    heirs: input.heirs.map(({ address, relation }, index) => ({
      account: address,
      share: shares[index] ?? 0n,
      relation: relation ? faraidRelations[relation] ?? 0 : 0,
    })),
    bequest: { recipient: zeroAddress, share: 0n },
    faraid: { deceasedMale: input.faraid?.deceasedMale ?? true, siblings: input.faraid?.siblings ?? 0, otherRelatives: false, raddToSpouse: false },
  };
}

export async function readLatestPlan(account: Address) {
  const plan = await clients.base.readContract({ address: requiredRegistry(), abi: registryAbi, functionName: 'latestPlan', args: [account] });
  return plan === zeroAddress ? null : plan;
}

type Payments = NonNullable<Vault['payments']>;
const settledNativePayments = new Map<string, { paid: bigint; payments: Payments }>();

async function nativePayments(network: VaultNetwork, address: Address, homePayoutAt: bigint): Promise<{ paid: bigint; payments: Payments } | null> {
  const key = `${network}:${address}`;
  let settled = settledNativePayments.get(key);
  const client = clients[network];
  if (!settled) {
    const tip = await client.getBlockNumber();
    const hash = await findPayoutHash(network, address, tip, homePayoutAt);
    if (!hash) return null;
    const receipt = await client.getTransactionReceipt({ hash });
    const paidLogs = parseEventLogs({ abi: planAbi, eventName: 'AssetPaid', logs: receipt.logs });
    const payments: Payments = {};
    let paid = 0n;
    for (const event of paidLogs) {
      if (!isAddressEqual(event.address, address) || event.args.token !== zeroAddress) continue;
      paid += event.args.amount;
      payments[event.args.recipient.toLowerCase()] = { amount: event.args.amount, deferred: event.args.deferred };
    }
    settled = { paid, payments };
    settledNativePayments.set(key, settled);
  }
  const entries = await Promise.all(Object.entries(settled.payments).map(async ([recipient, payment]) => {
    if (!payment.deferred) return [recipient, payment] as const;
    const outstanding = await client.readContract({
      address, abi: planAbi, functionName: 'deferred', args: [zeroAddress, recipient as Address],
    }).catch(() => null);
    return [recipient, { ...payment, deferred: outstanding !== 0n }] as const;
  }));
  return { paid: settled.paid, payments: Object.fromEntries(entries) };
}

async function findPayoutHash(network: VaultNetwork, address: Address, tip: bigint, homePayoutAt: bigint) {
  async function search(pages: ReturnType<typeof logRanges>) {
    const logs = network === 'base'
      ? (await Promise.all(pages.map((page) => clients.base.getContractEvents({
        address, abi: planAbi, eventName: 'Distributed', strict: true, ...page,
      })))).flat()
      : (await Promise.all(pages.map((page) => clients.unichain.getContractEvents({
        address, abi: satelliteAbi, eventName: 'SatelliteDistributed', strict: true, ...page,
      })))).flat();
    return logs.at(-1)?.transactionHash ?? null;
  }
  const recent = await search(logRanges(network, tip));
  if (recent || homePayoutAt === 0n) return recent;

  // Read the old settlement near the on-chain payout timestamp when it falls outside the polling window.
  const since = network === 'unichain' && homePayoutAt > 30n ? homePayoutAt - 30n : homePayoutAt;
  let first = 0n;
  let last = tip;
  while (first < last) {
    const middle = (first + last) / 2n;
    const block = await clients[network].getBlock({ blockNumber: middle });
    if (block.timestamp >= since) last = middle;
    else first = middle + 1n;
  }
  const end = first + (network === 'base' ? 100n : 3_600n);
  return search(logRanges(network, end < tip ? end : tip, first));
}

async function readWitnesses(address: Address, witnesses: Address[], revision: bigint, count: number, tip: bigint) {
  if (!count) return witnesses.map((witness) => ({ address: witness, confirmed: false }));
  const pages = await Promise.allSettled(logRanges('base', tip).map((page) =>
    clients.base.getContractEvents({ address, abi: planAbi, eventName: 'WitnessConfirmed', args: { revision }, strict: true, ...page }),
  ));
  const confirmed = new Set(pages.flatMap((page) => page.status === 'fulfilled' ? page.value.map((log) => log.args.witness.toLowerCase()) : []));
  return witnesses.map((witness) => ({
    address: witness,
    confirmed: confirmed.has(witness.toLowerCase()) ? true : confirmed.size >= count ? false : null,
  }));
}

export async function readLivePlan(address: Address): Promise<Plan> {
  const registryAddress = requiredRegistry();
  const base = clients.base;
  const blockNumber = await base.getBlockNumber();
  const contract = { address, abi: planAbi } as const;
  const contractId = await base.readContract({ ...contract, functionName: 'planId', blockNumber });
  const registered = await base.readContract({
    address: registryAddress, abi: registryAbi, functionName: 'plans', args: [contractId], blockNumber,
  });
  if (!isAddressEqual(registered, address)) throw new Error('This address is missing from the Pusaka registry on Base Sepolia.');

  const [owner, distribution, first, second, third, wait, review, summary, satellite] = await base.multicall({
    allowFailure: false,
    deployless: true,
    blockNumber,
    contracts: [
      { ...contract, functionName: 'owner' },
      { ...contract, functionName: 'distribution' },
      { ...contract, functionName: 'witnesses', args: [0n] },
      { ...contract, functionName: 'witnesses', args: [1n] },
      { ...contract, functionName: 'witnesses', args: [2n] },
      { ...contract, functionName: 'inactivityPeriod' },
      { ...contract, functionName: 'reviewPeriod' },
      { ...contract, functionName: 'summary' },
      { ...contract, functionName: 'satellite' },
    ],
  });
  const status = statusByIndex[summary.status] ?? 'unknown';
  const paidOut = status === 'unknown' ? null : status === 'distributed';
  const witnessRevision = status === 'distributed' ? summary.revision - 2n
    : status === 'review' || status === 'closed' ? summary.revision - 1n : summary.revision;
  const [witnesses, balance, settled, remote] = await Promise.all([
    readWitnesses(address, [first, second, third], witnessRevision, summary.witnessCount, blockNumber),
    base.getBalance({ address, blockNumber }).catch(() => null),
    paidOut ? nativePayments('base', address, summary.distributedAt).catch(() => null) : null,
    satellite === zeroAddress ? null : readSatellite(satellite, summary.distributedAt),
  ]);
  if (!distribution.heirs.length || distribution.heirs.length !== distribution.weights.length) {
    throw new Error('This contract returned an invalid list of heirs.');
  }

  return {
    id: address,
    owner,
    heirs: distribution.heirs.map((heir, index) => ({ address: heir, share: distribution.weights[index] })),
    witnesses,
    witnessCount: summary.witnessCount,
    waitingPeriod: Number(wait),
    reviewPeriod: Number(review),
    lastAlive: Number(summary.lastHeartbeat),
    claimOpenedAt: summary.triggeredAt === 0n ? null : Number(summary.triggeredAt),
    status,
    vaults: [{ chain: 'base', address, balance, paid: settled?.paid ?? null, paidOut, payments: settled?.payments }, ...(remote ? [remote] : [])],
    demo: false,
    bequestShare: distribution.bequest.share,
  };
}

async function readSatellite(address: Address, homePayoutAt: bigint): Promise<Vault> {
  const client = clients.unichain;
  const [balance, status] = await Promise.all([
    client.getBalance({ address }).catch(() => null),
    client.readContract({ address, abi: satelliteAbi, functionName: 'status' }).catch(() => null),
  ]);
  const settled = status === 1 ? await nativePayments('unichain', address, homePayoutAt).catch(() => null) : null;
  return { chain: 'unichain', address, balance, paid: settled?.paid ?? null, paidOut: status === null ? null : status === 1, payments: settled?.payments };
}

export async function readPreparedVault(account: Address, salt: Hash) {
  const address = await clients.unichain.readContract({
    address: requiredFactory(), abi: satelliteFactoryAbi, functionName: 'vaults', args: [planId(account, salt)],
  });
  return address === zeroAddress ? null : address;
}

async function assertSatellite(address: Address, owner: Address, salt: Hash, input: PlanInput) {
  const contract = { address, abi: satelliteAbi } as const;
  const [actualOwner, id, hash, status, [, , , expectedHash], registrySender, factorySender] = await Promise.all([
    clients.unichain.readContract({ ...contract, functionName: 'owner' }),
    clients.unichain.readContract({ ...contract, functionName: 'planId' }),
    clients.unichain.readContract({ ...contract, functionName: 'distributionHash' }),
    clients.unichain.readContract({ ...contract, functionName: 'status' }),
    clients.base.readContract({
      address: requiredRegistry(), abi: registryAbi, functionName: 'previewDistribution', args: [sharesConfig(input)],
    }),
    clients.base.readContract({ address: requiredRegistry(), abi: registryAbi, functionName: 'reactiveSender' }),
    clients.unichain.readContract({ address: requiredFactory(), abi: satelliteFactoryAbi, functionName: 'reactiveSender' }),
  ]);
  if (status !== 0 || !isAddressEqual(owner, actualOwner) || id !== planId(owner, salt) || hash !== expectedHash
    || !isAddressEqual(registrySender, factorySender)) {
    throw new Error('The Unichain vault must match this owner, plan ID, share split and Reactive contract.');
  }
}

async function walletFor(network: VaultNetwork, account: Address) {
  const chainId = networks[network].chain.id;
  const active = getConnection(walletConfig);
  if (!active.address || !isAddressEqual(active.address, account)) {
    throw new Error('Reconnect the wallet you selected for this transaction.');
  }
  if (active.chainId !== chainId) await switchChain(walletConfig, { chainId });
  const wallet = await getWalletClient(walletConfig, { chainId });
  if (!isAddressEqual(wallet.account.address, account)) throw new Error('Your active wallet address changed. Review the transaction again.');
  return wallet;
}

export async function submitSatellite(input: PlanInput, account: Address, salt: Hash) {
  const { request } = await clients.unichain.simulateContract({
    address: requiredFactory(),
    abi: satelliteFactoryAbi,
    functionName: 'createVault',
    args: [salt, sharesConfig(input), []],
    account,
  });
  const wallet = await walletFor('unichain', account);
  return wallet.writeContract({ ...request, chain: networks.unichain.chain });
}

export async function submitPlan(input: PlanInput, account: Address, salt: Hash, vault: Address | null) {
  const [first, second, third] = input.witnesses;
  if (!first || !second || !third || input.witnesses.length !== 3) throw new Error('Choose exactly three trusted contacts.');
  if (vault) await assertSatellite(vault, account, salt, input);
  const { request } = await clients.base.simulateContract({
    address: requiredRegistry(),
    abi: registryAbi,
    functionName: 'createPlan',
    args: [{
      shares: sharesConfig(input),
      witnesses: [first, second, third],
      inactivityPeriod: BigInt(input.waitingPeriod),
      reviewPeriod: BigInt(input.reviewPeriod),
      tokens: [],
    }, salt, vault ?? zeroAddress],
    account,
    value: input.funding,
  });
  const wallet = await walletFor('base', account);
  return wallet.writeContract({ ...request, chain: networks.base.chain });
}

export class FailedTransaction extends Error {}

export async function waitForTransaction(network: VaultNetwork, hash: Hash, onReplacement?: (hash: Hash) => void): Promise<TransactionReceipt> {
  let stopped = false;
  const receipt = await clients[network].waitForTransactionReceipt({
    hash,
    timeout: 40_000,
    onReplaced(replacement) {
      stopped = replacement.reason !== 'repriced';
      if (!stopped) onReplacement?.(replacement.transaction.hash);
    },
  });
  if (stopped) throw new FailedTransaction('The wallet replaced this transaction.');
  if (receipt.status !== 'success') throw new FailedTransaction('The network reverted this transaction.');
  return receipt;
}

export async function confirmSatellite(hash: Hash, onReplacement?: (hash: Hash) => void) {
  const factory = requiredFactory();
  const receipt = await waitForTransaction('unichain', hash, onReplacement);
  const [creation] = parseEventLogs({
    abi: satelliteFactoryAbi, eventName: 'VaultCreated', logs: receipt.logs.filter((log) => isAddressEqual(log.address, factory)),
  });
  if (!creation || !isAddressEqual(creation.args.owner, receipt.from)) {
    throw new Error('The transaction was mined. The vault event could not be decoded. Check the transaction before trying again.');
  }
  return creation.args.vault;
}

export async function confirmPlan(hash: Hash, onReplacement?: (hash: Hash) => void) {
  const registryAddress = requiredRegistry();
  const receipt = await waitForTransaction('base', hash, onReplacement);
  const [registration] = parseEventLogs({
    abi: registryAbi, eventName: 'PlanRegistered', logs: receipt.logs.filter((log) => isAddressEqual(log.address, registryAddress)),
  });
  if (!registration || !isAddressEqual(registration.args.owner, receipt.from)) {
    throw new Error('The transaction was mined. The registry event could not be decoded. Check the transaction before trying again.');
  }
  return registration.args.plan;
}

export async function submitPlanAction(plan: Plan, action: PlanAction, account: Address) {
  const functionName = action === 'confirmClaim' ? 'confirmWitness' : 'checkIn';
  const address = plan.vaults[0].address;
  const { request } = await clients.base.simulateContract({ address, abi: planAbi, functionName, account });
  const wallet = await walletFor('base', account);
  return wallet.writeContract({ ...request, chain: networks.base.chain });
}

export async function fundPlanVault(plan: Plan, network: VaultNetwork, amount: bigint, account: Address, fees: boolean) {
  const current = await readLivePlan(plan.vaults[0].address);
  const vault = current.vaults.find(({ chain }) => chain === network);
  const open = current.status === 'active' || current.status === 'review' || (fees && network === 'unichain' && current.status === 'distributed');
  if (!vault || !open || vault.paidOut || !isAddressEqual(current.owner, account)) {
    throw new Error('Only the owner can fund a vault with an open payout.');
  }
  if (fees) {
    const { request } = await clients[network].simulateContract({
      address: vault.address, abi: planAbi, functionName: 'fundCallbacks', account, value: amount,
    });
    const wallet = await walletFor(network, account);
    return wallet.writeContract({ ...request, chain: networks[network].chain });
  }
  await clients[network].estimateGas({ account, to: vault.address, value: amount });
  const wallet = await walletFor(network, account);
  return wallet.sendTransaction({ chain: networks[network].chain, to: vault.address, value: amount });
}

export function transactionError(error: unknown) {
  if (error instanceof BaseError) {
    if (error.walk((cause) => cause instanceof UserRejectedRequestError)) return 'The request was declined in your wallet.';
    return error.shortMessage;
  }
  if (error instanceof Error) return error.message;
  return 'The request could not be completed. Try again.';
}
