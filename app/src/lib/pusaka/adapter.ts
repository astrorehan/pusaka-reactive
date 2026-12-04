import {
  BaseError, ContractFunctionRevertedError, ContractFunctionZeroDataError, UserRejectedRequestError,
  isAddressEqual, maxUint256, padHex, parseEventLogs, toEventSelector, toHex, zeroAddress,
  type Address, type Hash, type TransactionReceipt,
} from 'viem';
import { getConnection, getWalletClient, switchChain } from 'wagmi/actions';
import { erc20Abi, feeProviderAbi, planAbi, reactiveAbi, registryAbi, satelliteAbi } from './abi';
import { actionNetwork } from './actions';
import { callbackProxies, clients, networks, reactiveContract, registry } from './chains';
import { baseLogs } from './baseLogs';
import { logRanges } from './logRanges';
import { availableShares, MAX_BEQUEST_SHARE, WAD } from './math';
import { recordedLoops, recordedPlan } from './recordedDemo';
import type {
  Network, Plan, PlanAction, PlanInput, PlanStatus, ReactiveHealth, Relation, Vault, VaultNetwork, VaultToken,
} from './types';
import { walletConfig } from './wagmi';

const statusByIndex: PlanStatus[] = ['unknown', 'active', 'review', 'distributed', 'closed'];
const faraidRelations: Partial<Record<Relation, number>> = { husband: 0, wife: 1, son: 2, daughter: 3, father: 4, mother: 5 };
const cron100 = BigInt(toEventSelector('Cron100(uint256)'));
const cron1000 = BigInt(toEventSelector('Cron1000(uint256)'));
const cron10000 = BigInt(toEventSelector('Cron10000(uint256)'));
/** Vaults accept at most two ERC-20s (`Network.MAX_ASSET_TOKENS`). */
const MAX_VAULT_TOKENS = 2;
/** Gas Reactive requests for a payout callback (`PusakaReactive.PAYOUT_GAS`). */
const PAYOUT_GAS = 2_000_000n;
/**
 * The registration prepays this many payout-sized Base callbacks: the claim, the payout, and a few relayed
 * check-ins. Base Sepolia fees are tiny, so the floor dominates.
 */
const FEE_RESERVE_CALLBACKS = 10n;
const MIN_FEE_RESERVE = 200_000_000_000_000n; // 0.0002 ETH
const transferTopic = toEventSelector('Transfer(address,address,uint256)');
const anyTopic = '0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad';

function requiredRegistry() {
  if (!registry) throw new Error('A Base Sepolia registry address is required to load an on-chain plan.');
  return registry;
}

const usesFixedFaraidShares = (input: PlanInput) =>
  input.split === 'faraid' && input.heirs.some(({ relation }) => relation === 'brother' || relation === 'sister');

export const newPlanSalt = () => toHex(crypto.getRandomValues(new Uint8Array(32)));

function sharesConfig(input: PlanInput) {
  const bequest = input.bequest ?? { recipient: zeroAddress, share: 0n };
  if (input.bequest && (bequest.share <= 0n || bequest.share > MAX_BEQUEST_SHARE)) {
    throw new Error('Set the bequest to a positive share of up to one third.');
  }
  const strategy = input.split === 'equal' ? 0 : input.split === 'custom' || usesFixedFaraidShares(input) ? 1 : 2;
  const shares = strategy === 1 ? availableShares(WAD, input.heirs) : [];
  return {
    strategy,
    heirs: input.heirs.map(({ address, relation }, index) => ({
      account: address,
      share: shares[index] ?? 0n,
      relation: relation ? faraidRelations[relation] ?? 0 : 0,
    })),
    bequest,
    faraid: { deceasedMale: input.faraid?.deceasedMale ?? true, siblings: input.faraid?.siblings ?? 0, otherRelatives: false, raddToSpouse: false },
  };
}

export async function readLatestPlan(account: Address) {
  const plan = await clients.base.readContract({ address: requiredRegistry(), abi: registryAbi, functionName: 'latestPlan', args: [account] });
  return plan === zeroAddress ? null : plan;
}

async function readReactiveRouter() {
  const router = reactiveContract ?? await clients.base.readContract({ address: requiredRegistry(), abi: registryAbi, functionName: 'reactiveSender' });
  return router === zeroAddress ? null : router;
}

async function readTransferSubscriptions(router: Address, owner: Address) {
  const chains = [networks.base.chain.id, networks.unichain.chain.id];
  const [tokenLists, response] = await Promise.all([
    clients.base.multicall({
      allowFailure: false, deployless: true,
      contracts: chains.map((id) => ({
        address: requiredRegistry(), abi: registryAbi, functionName: 'proofTokens', args: [BigInt(id)],
      } as const)),
    }),
    fetch(`https://lasna-api.reactscan.net/contract/${router}/subscriptions`, { signal: AbortSignal.timeout(10_000) }),
  ]);
  if (!response.ok) throw new Error('Reactive subscription list unavailable.');
  // Reactscan returns both active and historical subscriptions for the requested router.
  const rows: {
    address: string; chain_id: number; origin_contract: string; active: boolean;
    topic_0: string; topic_1: string; topic_2: string; topic_3: string;
  }[] = await response.json();
  const ownerTopic = padHex(owner, { size: 32 }).toLowerCase();
  const filters = rows.filter((row) => row.active === true && row.address.toLowerCase() === router.toLowerCase()
    && row.topic_0.toLowerCase() === transferTopic && row.topic_1.toLowerCase() === ownerTopic
    && row.topic_2.toLowerCase() === anyTopic && row.topic_3.toLowerCase() === anyTopic);
  const expected = tokenLists.flatMap((tokens, index) => tokens.filter((token) => token !== zeroAddress)
    .map((token) => ({ chain: chains[index], token: token.toLowerCase() })));
  return expected.length > 0 && expected.every(({ chain, token }) =>
    filters.some((row) => row.chain_id === chain && row.origin_contract.toLowerCase() === token));
}

async function readMonitoredFees(network: Network, provider: Address, recipient: Address) {
  const [funds, budget] = await Promise.all([
    readFeeFunds(network, provider, recipient).catch(() => null),
    readFeeBudget(network, provider).catch(() => null),
  ]);
  return { funds, budget };
}

async function readFeeBudget(network: Network, address: Address) {
  const client = clients[network];
  const [price, [coefficient, extraGas]] = await Promise.all([
    client.getGasPrice(),
    client.multicall({ deployless: true, allowFailure: false, contracts: [
      { address, abi: feeProviderAbi, functionName: '_gasPriceCoeffPer1000' },
      { address, abi: feeProviderAbi, functionName: '_extraGas' },
    ] }),
  ]);
  // Lasna caps a reaction at 900k gas. Both destination payouts request PAYOUT_GAS in PusakaReactive.
  const gas = network === 'lasna' ? 900_000n : PAYOUT_GAS;
  return (price * coefficient * (gas + extraGas) + 999n) / 1000n;
}

async function readLasnaHealth(plan: Pick<Plan, 'owner' | 'vaults'>) {
  const router = await readReactiveRouter().catch(() => null);
  if (!router) return { router, registered: null, transferSubscriptions: null, cron: null, balance: null, funds: null, budget: null };

  const lasna = clients.lasna;
  const contract = { address: router, abi: reactiveAbi } as const;
  const [watched, transferSubscriptions, activeCron, balance, fees] = await Promise.all([
    lasna.readContract({ ...contract, functionName: 'watchedPlan', args: [plan.owner] }).catch(() => null),
    readTransferSubscriptions(router, plan.owner).catch(() => null),
    lasna.readContract({ ...contract, functionName: 'activeCron' }).catch(() => null),
    lasna.getBalance({ address: router }).catch(() => null),
    lasna.readContract({ ...contract, functionName: '_SERVICE_PROVIDER' })
      .then((provider) => readMonitoredFees('lasna', provider, router)).catch(() => null),
  ]);
  const home = plan.vaults.find(({ chain }) => chain === 'base');
  const registered = watched && home ? isAddressEqual(watched, home.address) : null;
  const cron: ReactiveHealth['cron'] = activeCron === cron100 ? 'Cron100' : activeCron === cron1000 ? 'Cron1000'
    : activeCron === cron10000 ? 'Cron10000' : activeCron === 0n ? 'inactive' : null;
  return { router, registered, transferSubscriptions, cron, balance, funds: fees?.funds ?? null, budget: fees?.budget ?? null };
}

export async function readPlanMonitoring(plan: Pick<Plan, 'owner' | 'vaults'>): Promise<ReactiveHealth> {
  const [lasna, entries] = await Promise.all([
    readLasnaHealth(plan),
    Promise.all(plan.vaults.map(async ({ chain, address }) => ({
      chain, ...await readMonitoredFees(chain, callbackProxies[chain], address),
    }))),
  ]);
  const callbacks: ReactiveHealth['callbacks'] = {};
  const { budget, ...routerHealth } = lasna;
  const { registered, transferSubscriptions, cron, balance, funds } = routerHealth;
  const feeBudgets: ReactiveHealth['feeBudgets'] = {};
  const lowFunds: Network[] = [];
  for (const entry of entries) {
    if (entry.funds) callbacks[entry.chain] = entry.funds;
  }
  // Lasna may spend the router balance. Only dedicated fee reserves count toward destination payout budgets.
  const accounts = [
    { chain: 'lasna' as const, funds, budget, available: funds && balance !== null ? balance + funds.reserve : null },
    ...entries.map((entry) => ({ ...entry, available: entry.funds?.reserve ?? null })),
  ];
  for (const { chain, available, budget } of accounts) {
    if (budget !== null) feeBudgets[chain] = budget;
    if (available === 0n || (available !== null && budget !== null && available < budget)) lowFunds.push(chain);
  }
  let state: ReactiveHealth['state'] = 'healthy';
  if (accounts.some(({ funds }) => funds && funds.debt > 0n)) state = 'debt';
  else if (registered === false || transferSubscriptions === false || cron === 'inactive') state = 'inactive';
  else if (lowFunds.length) state = 'underfunded';
  else if (registered === null || transferSubscriptions === null || cron === null
    || accounts.some(({ available, budget }) => available === null || budget === null)) state = 'unknown';
  return { ...routerHealth, state, lastReadAt: Date.now(), callbacks, feeBudgets, lowFunds };
}

type Payments = NonNullable<Vault['payments']>;
type Settlement = { paid: bigint; payments: Payments; payoutHash: Hash };
const settledNativePayments = new Map<string, Settlement>();

async function nativePayments(network: VaultNetwork, address: Address, homePayoutAt: bigint, knownHash?: Hash): Promise<Settlement | null> {
  const key = `${network}:${address}`;
  let settled = settledNativePayments.get(key);
  const client = clients[network];
  if (!settled) {
    const hash = knownHash ?? await findPayoutHash(network, address, homePayoutAt);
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
    settled = { paid, payments, payoutHash: hash };
    settledNativePayments.set(key, settled);
  }
  const entries = await Promise.all(Object.entries(settled.payments).map(async ([recipient, payment]) => {
    if (!payment.deferred) return [recipient, payment] as const;
    const outstanding = await client.readContract({
      address, abi: planAbi, functionName: 'deferred', args: [zeroAddress, recipient as Address],
    }).catch(() => null);
    return [recipient, { ...payment, deferred: outstanding !== 0n }] as const;
  }));
  return { ...settled, payments: Object.fromEntries(entries) };
}

async function findPayoutHash(network: VaultNetwork, address: Address, homePayoutAt: bigint) {
  const tip = await clients[network].getBlockNumber();
  if (network === 'base') {
    const logs = parseEventLogs({ abi: planAbi, eventName: 'Distributed', strict: true, logs: await baseLogs(address, tip) });
    return logs.at(-1)?.transactionHash ?? null;
  }
  async function search(pages: ReturnType<typeof logRanges>) {
    const logs = (await Promise.all(pages.map((page) => clients.unichain.getContractEvents({
      address, abi: satelliteAbi, eventName: 'SatelliteDistributed', strict: true, ...page,
    })))).flat();
    return logs.at(-1)?.transactionHash ?? null;
  }
  const recent = await search(logRanges(network, tip));
  if (recent || homePayoutAt === 0n) return recent;

  // Read the old settlement near the on-chain payout timestamp when it falls outside the polling window.
  const since = homePayoutAt > 30n ? homePayoutAt - 30n : homePayoutAt;
  let first = 0n;
  let last = tip;
  while (first < last) {
    const middle = (first + last) / 2n;
    const block = await clients[network].getBlock({ blockNumber: middle });
    if (block.timestamp >= since) last = middle;
    else first = middle + 1n;
  }
  const end = first + 3_600n;
  return search(logRanges(network, end < tip ? end : tip, first));
}

async function readWitnesses(address: Address, witnesses: Address[], revision: bigint, count: number, tip: bigint) {
  if (!count) return witnesses.map((witness) => ({ address: witness, confirmed: false }));
  const logs = await baseLogs(address, tip).catch(() => []);
  const events = parseEventLogs({ abi: planAbi, eventName: 'WitnessConfirmed', args: { revision }, strict: true, logs });
  const confirmed = new Set(events.map((log) => log.args.witness.toLowerCase()));
  return witnesses.map((witness) => ({
    address: witness,
    confirmed: confirmed.has(witness.toLowerCase()) ? true : confirmed.size >= count ? false : null,
  }));
}

export class PlanNotFound extends Error {}

async function readFeeFunds(network: Network, provider: Address, recipient: Address, blockNumber?: bigint) {
  const account = { address: provider, abi: feeProviderAbi, args: [recipient] } as const;
  const [reserve, debt] = await clients[network].multicall({
    allowFailure: false, deployless: true, blockNumber,
    contracts: [{ ...account, functionName: 'reserves' }, { ...account, functionName: 'debt' }],
  });
  return { reserve, debt };
}

function callbackFunds(network: VaultNetwork, address: Address, blockNumber?: bigint) {
  return readFeeFunds(network, callbackProxies[network], address, blockNumber);
}

export async function readLivePlan(address: Address): Promise<Plan> {
  const registryAddress = requiredRegistry();
  const base = clients.base;
  const block = await base.getBlock({ blockTag: 'latest' });
  const blockNumber = block.number;
  const contract = { address, abi: planAbi } as const;
  const contractId = await base.readContract({ ...contract, functionName: 'planId', blockNumber }).catch((error: unknown) => {
    if (error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionZeroDataError || cause instanceof ContractFunctionRevertedError)) {
      throw new PlanNotFound('This address does not point to a Pusaka plan on Base Sepolia.');
    }
    throw error;
  });
  const registered = await base.readContract({
    address: registryAddress, abi: registryAbi, functionName: 'plans', args: [contractId], blockNumber,
  });
  if (!isAddressEqual(registered, address)) throw new PlanNotFound('This address is missing from the Pusaka registry on Base Sepolia.');

  const [owner, distribution, first, second, third, wait, review, summary, satellite, tokens] = await base.multicall({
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
      { ...contract, functionName: 'vaultTokens' },
    ],
  });
  const status = statusByIndex[summary.status] ?? 'unknown';
  const homeState = status === 'distributed' ? 'paid' : status === 'closed' ? 'released' : status === 'unknown' ? 'unknown' : 'open';
  const witnessRevision = status === 'distributed' ? summary.revision - 2n
    : status === 'review' || status === 'closed' ? summary.revision - 1n : summary.revision;
  const knownPayouts = isAddressEqual(address, recordedPlan) && summary.distributedAt === BigInt(recordedLoops.payout.callback.timestamp)
    ? recordedLoops : null;
  const [witnesses, balance, settled, remote, fees, homeTokens] = await Promise.all([
    readWitnesses(address, [first, second, third], witnessRevision, summary.witnessCount, blockNumber),
    base.getBalance({ address, blockNumber }).catch(() => null),
    homeState === 'paid' ? nativePayments('base', address, summary.distributedAt, knownPayouts?.payout.callback.hash).catch(() => null) : null,
    satellite === zeroAddress ? null : readSatellite(satellite, owner, summary.distributedAt, knownPayouts?.satellite.callback.hash),
    callbackFunds('base', address, blockNumber).catch(() => undefined),
    readVaultTokens('base', address, owner, tokens).catch(() => undefined),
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
    observedAt: Number(block.timestamp),
    deadline: Number(summary.deadline),
    claimOpenedAt: summary.triggeredAt === 0n ? null : Number(summary.triggeredAt),
    reviewEndsAt: summary.reviewEndsAt === 0n ? undefined : Number(summary.reviewEndsAt),
    claimReason: summary.claimReason === 1 ? 'inactivity' : summary.claimReason === 2 ? 'contacts' : undefined,
    status,
    vaults: [
      { chain: 'base', address, balance, state: homeState, paid: null, callbackFunds: fees, tokens: homeTokens, ...settled },
      ...(remote ? [remote] : []),
    ],
    demo: false,
    bequest: distribution.bequest.share > 0n ? distribution.bequest : undefined,
  };
}

async function readSatellite(address: Address, owner: Address, homePayoutAt: bigint, knownPayoutHash?: Hash): Promise<Vault> {
  const client = clients.unichain;
  const code = await client.getCode({ address }).catch(() => null);
  const [balance, fees] = await Promise.all([
    client.getBalance({ address }).catch(() => null),
    callbackFunds('unichain', address).catch(() => undefined),
  ]);
  if (code === undefined || code === '0x') {
    // Registered on Base; Reactive has not created the vault yet. The CREATE2 address is already final.
    const tokens = await registrationTokens(true)
      .then(({ unichain }) => readVaultTokens('unichain', address, owner, unichain)).catch(() => undefined);
    return { chain: 'unichain', address, balance, state: 'pending', paid: null, callbackFunds: fees, tokens };
  }
  const [status, tokens] = await Promise.all([
    client.readContract({ address, abi: satelliteAbi, functionName: 'status' }).catch(() => null),
    client.readContract({ address, abi: satelliteAbi, functionName: 'vaultTokens' })
      .then((list) => readVaultTokens('unichain', address, owner, list)).catch(() => undefined),
  ]);
  const settled = status === 1 ? await nativePayments('unichain', address, homePayoutAt, knownPayoutHash).catch(() => null) : null;
  const state = status === 0 ? 'open' : status === 1 ? 'paid' : status === 2 ? 'released' : 'unknown';
  return { chain: 'unichain', address, balance, state, paid: null, callbackFunds: fees, tokens, ...settled };
}

const tokenInfo = new Map<string, { symbol: string; decimals: number }>();

/** Vault holdings plus what the payout can collect from the owner's wallet (`pledged` = min(allowance, balance)). */
async function readVaultTokens(network: VaultNetwork, vault: Address, owner: Address, tokens: readonly Address[]): Promise<VaultToken[]> {
  const client = clients[network];
  return Promise.all(tokens.map(async (address) => {
    const key = `${network}:${address.toLowerCase()}`;
    const contract = { address, abi: erc20Abi } as const;
    const [symbol, decimals, balance, allowance, wallet] = await client.multicall({
      allowFailure: true, deployless: true,
      contracts: [
        { ...contract, functionName: 'symbol' },
        { ...contract, functionName: 'decimals' },
        { ...contract, functionName: 'balanceOf', args: [vault] },
        { ...contract, functionName: 'allowance', args: [owner, vault] },
        { ...contract, functionName: 'balanceOf', args: [owner] },
      ],
    });
    const known = tokenInfo.get(key);
    const info = known ?? {
      symbol: symbol.status === 'success' ? symbol.result : `${address.slice(0, 6)}…`,
      decimals: decimals.status === 'success' ? decimals.result : 18,
    };
    if (!known && symbol.status === 'success' && decimals.status === 'success') tokenInfo.set(key, info);
    const allowed = allowance.status === 'success' ? allowance.result : null;
    const held = wallet.status === 'success' ? wallet.result : null;
    return {
      address, ...info,
      balance: balance.status === 'success' ? balance.result : null,
      allowance: allowed,
      pledged: allowed === null || held === null ? null : allowed < held ? allowed : held,
    };
  }));
}

/** The app gives each vault every allowlisted token, up to the contract limit of two. */
async function registrationTokens(useSatellite: boolean) {
  const registryAddress = requiredRegistry();
  const [base, unichain] = await clients.base.multicall({
    allowFailure: false, deployless: true,
    contracts: [networks.base.chain.id, networks.unichain.chain.id].map((id) => ({
      address: registryAddress, abi: registryAbi, functionName: 'proofTokens', args: [BigInt(id)],
    } as const)),
  });
  const pick = (list: readonly Address[]) => list.filter((token) => token !== zeroAddress).slice(0, MAX_VAULT_TOKENS);
  return { base: pick(base), unichain: useSatellite ? pick(unichain) : [] };
}

/** The fee reserve a vault starts with, given what one payout callback costs: what "fully prepaid" means. */
export function feeReserveTarget(budget: bigint) {
  const reserve = budget * FEE_RESERVE_CALLBACKS;
  return reserve > MIN_FEE_RESERVE ? reserve : MIN_FEE_RESERVE;
}

/** ETH added to the registration for the plan's Base callback fees, so Reactive is prepaid from the start. */
export async function recommendedFeeReserve() {
  return feeReserveTarget(await readFeeBudget('base', callbackProxies.base).catch(() => 0n));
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

async function simulatePlanRegistration(input: PlanInput, account: Address, salt: Hash) {
  const [first, second, third] = input.witnesses;
  if (!first || !second || !third || input.witnesses.length !== 3) throw new Error('Choose exactly three trusted contacts.');
  const [tokens, feeReserve] = await Promise.all([
    registrationTokens(input.useSatellite),
    input.feeReserve ?? recommendedFeeReserve(),
  ]);
  return clients.base.simulateContract({
    address: requiredRegistry(),
    abi: registryAbi,
    functionName: 'createPlan',
    args: [{
      shares: sharesConfig(input),
      witnesses: [first, second, third],
      inactivityPeriod: BigInt(input.waitingPeriod),
      reviewPeriod: BigInt(input.reviewPeriod),
      tokens: tokens.base,
    }, salt, input.useSatellite, tokens.unichain, feeReserve],
    account,
    value: input.funding + feeReserve,
  });
}

/**
 * Registers the plan in one Base transaction. With `useSatellite`, the registry also fixes the Unichain vault
 * address and Reactive creates that vault, so the owner never signs on Unichain during setup.
 */
export async function submitPlan(input: PlanInput, account: Address, salt: Hash) {
  const { request } = await simulatePlanRegistration(input, account, salt);
  const wallet = await walletFor('base', account);
  return wallet.writeContract({ ...request, chain: networks.base.chain });
}

export class FailedTransaction extends Error {}

export async function waitForTransaction(network: VaultNetwork, hash: Hash, onReplacement?: (hash: Hash) => void): Promise<TransactionReceipt> {
  let stopped = false;
  const receipt = await clients[network].waitForTransactionReceipt({
    hash,
    // Smart accounts (EIP-7702) can wait on a relayer before the transaction reaches a block.
    timeout: 90_000,
    onReplaced(replacement) {
      stopped = replacement.reason !== 'repriced';
      if (!stopped) onReplacement?.(replacement.transaction.hash);
    },
  });
  if (stopped) throw new FailedTransaction('The wallet replaced this transaction.');
  if (receipt.status !== 'success') throw new FailedTransaction('The network reverted this transaction.');
  return receipt;
}

/**
 * `owner` is the wallet that signed. A smart account (EIP-7702) can have a relayer send the transaction, so the
 * receipt's sender is not always the owner.
 */
export async function confirmPlan(hash: Hash, owner: Address | undefined, onReplacement?: (hash: Hash) => void) {
  const registryAddress = requiredRegistry();
  const receipt = await waitForTransaction('base', hash, onReplacement);
  const [registration] = parseEventLogs({
    abi: registryAbi, eventName: 'PlanRegistered', logs: receipt.logs.filter((log) => isAddressEqual(log.address, registryAddress)),
  });
  if (!registration) {
    throw new Error('The transaction was mined. The registry event could not be decoded. Check the transaction before trying again.');
  }
  if (!isAddressEqual(registration.args.owner, owner ?? receipt.from)) {
    throw new Error('The transaction registered a plan for a different wallet. Reconnect the wallet that signed and open My plan.');
  }
  const address = await clients.base.readContract({
    address: registryAddress, abi: registryAbi, functionName: 'plans', args: [registration.args.planId], blockNumber: receipt.blockNumber,
  });
  if (!isAddressEqual(address, registration.args.plan)) throw new Error('The confirmed registration does not match the registry. Check the transaction on Base Sepolia.');
  const satellite = registration.args.satellite === zeroAddress ? null : registration.args.satellite;
  return { address, hash: receipt.transactionHash, satellite };
}

const planFunctions = {
  checkIn: 'checkIn', confirmClaim: 'confirmWitness', cancelPlan: 'cancel', finalizePayout: 'finalizePublic', openClaim: 'triggerPublic',
} as const;

export async function confirmPlanPayout(plan: Plan, hash: Hash, onReplacement?: (hash: Hash) => void) {
  const receipt = await waitForTransaction('base', hash, onReplacement);
  const address = plan.vaults[0].address;
  const payout = parseEventLogs({ abi: planAbi, eventName: 'Distributed', logs: receipt.logs });
  if (payout.some((event) => isAddressEqual(event.address, address))) return receipt;

  const summary = await clients.base.readContract({ address, abi: planAbi, functionName: 'summary', blockNumber: receipt.blockNumber });
  if (statusByIndex[summary.status] !== 'distributed') {
    throw new FailedTransaction('The plan did not distribute. Refresh the plan and check the review period before trying again.');
  }
  return receipt;
}

export async function submitPlanAction(plan: Plan, action: PlanAction, account: Address, amount?: bigint, recipient?: Address) {
  const home = plan.vaults[0].address;
  if (typeof action === 'string') {
    const { request } = await clients.base.simulateContract({ address: home, abi: planAbi, functionName: planFunctions[action], account });
    const wallet = await walletFor('base', account);
    return wallet.writeContract({ ...request, chain: networks.base.chain });
  }

  const vault = plan.vaults.find(({ chain }) => chain === action.chain);
  if (!vault) throw new Error('This plan has no vault on the selected chain.');
  const network = actionNetwork(plan, action);
  const client = clients[network];
  const chain = networks[network].chain;
  const address = action.chain === network ? vault.address : home;
  const contract = { address, abi: network === 'base' ? planAbi : satelliteAbi, account } as const;
  if (action.kind === 'recover') {
    if (!recipient) throw new Error('Enter a receiving address.');
    const { request } = await client.simulateContract({ ...contract, functionName: 'withdrawDeferred', args: [zeroAddress, recipient] });
    const wallet = await walletFor(network, account);
    return wallet.writeContract({ ...request, chain });
  }

  if (!isAddressEqual(plan.owner, account)) throw new Error('Connect the plan owner’s wallet for this action.');
  if (action.kind === 'checkIn') {
    if (vault.chain !== 'unichain' || vault.state !== 'open') throw new Error('The Unichain vault is not ready for a check-in yet.');
    const { request } = await clients.unichain.simulateContract({ address: vault.address, abi: satelliteAbi, functionName: 'checkIn', account });
    const wallet = await walletFor('unichain', account);
    return wallet.writeContract({ ...request, chain: networks.unichain.chain });
  }
  if (action.kind === 'pledge' || action.kind === 'revoke') {
    const token = action.token;
    if (!token || !vault.tokens?.some(({ address: listed }) => isAddressEqual(listed, token))) {
      throw new Error('This vault does not accept that token.');
    }
    // The token stays in the wallet; the vault can only pull it during the payout.
    const allowance = action.kind === 'revoke' ? 0n : amount && amount > 0n ? amount : maxUint256;
    const { request } = await client.simulateContract({
      address: token, abi: erc20Abi, functionName: 'approve', args: [vault.address, allowance], account,
    });
    const wallet = await walletFor(network, account);
    return wallet.writeContract({ ...request, chain });
  }

  if (amount === undefined || amount <= 0n) throw new Error('Enter a positive amount.');
  if (action.kind === 'deposit') {
    const balance = await client.getBalance({ address });
    if (availableShares(balance + amount, plan.heirs, plan.bequest?.share).some((share) => share === 0n)) {
      throw new Error('Increase the deposit so every heir receives a share.');
    }
    await client.estimateGas({ account, to: address, value: amount });
    const wallet = await walletFor(network, account);
    return wallet.sendTransaction({ chain, to: address, value: amount });
  }
  if (network !== action.chain) return submitSatelliteWithdrawal(home, vault.address, account, amount);
  if (action.kind === 'fees' && vault.state === 'pending') {
    // Fee reserves are keyed by address at the proxy, so the vault can be prepaid before Reactive creates it.
    const { request } = await client.simulateContract({
      address: callbackProxies[network], abi: feeProviderAbi, functionName: 'depositTo', args: [vault.address], value: amount, account,
    });
    const wallet = await walletFor(network, account);
    return wallet.writeContract({ ...request, chain });
  }
  if (action.kind === 'fees') {
    const { request } = await client.simulateContract({ ...contract, functionName: 'fundCallbacks', value: amount });
    const wallet = await walletFor(network, account);
    return wallet.writeContract({ ...request, chain });
  }
  const balance = await client.getBalance({ address });
  if (amount > balance) throw new Error('The withdrawal exceeds the current vault balance.');
  const { request } = await client.simulateContract({ ...contract, functionName: 'withdraw', args: [zeroAddress, amount] });
  const wallet = await walletFor(network, account);
  return wallet.writeContract({ ...request, chain });
}

async function submitSatelliteWithdrawal(home: Address, satellite: Address, account: Address, amount: bigint) {
  const balance = await clients.unichain.getBalance({ address: satellite });
  if (amount > balance) throw new Error('The withdrawal exceeds the current Unichain vault balance.');
  const { request } = await clients.base.simulateContract({
    address: home, abi: planAbi, functionName: 'requestSatelliteWithdrawal', args: [zeroAddress, amount], account,
  });
  const wallet = await walletFor('base', account);
  return wallet.writeContract({ ...request, chain: networks.base.chain });
}

export function satelliteWithdrawalNonce(home: Address, receipt: TransactionReceipt) {
  const [event] = parseEventLogs({
    abi: planAbi, eventName: 'SatelliteWithdrawalRequested', logs: receipt.logs.filter((log) => isAddressEqual(log.address, home)),
  });
  return event?.args.nonce;
}

export async function readSatelliteWithdrawal(address: Address, nonce: bigint) {
  const client = clients.unichain;
  const delivered = await client.readContract({ address, abi: satelliteAbi, functionName: 'withdrawalProcessed', args: [nonce] });
  if (!delivered) return { delivered };
  const tip = await client.getBlockNumber();
  const pages = await Promise.allSettled(logRanges('unichain', tip).map((page) =>
    client.getContractEvents({ address, abi: satelliteAbi, eventName: 'SatelliteWithdrawal', args: { nonce }, strict: true, ...page }),
  ));
  const event = pages.flatMap((page) => page.status === 'fulfilled' ? page.value : [])[0];
  return { delivered, hash: event?.transactionHash };
}

const contractMessages: Record<string, string> = {
  ActivePlanExists: 'This wallet already has a plan in progress. Open My plan to manage it.',
  DustShare: 'Each heir must receive at least 0.01% of the full estate. Adjust the split or bequest.',
  NotOwner: 'Connect the plan owner’s wallet for this action.',
  WrongStatus: 'The plan state changed. Refresh the plan before trying again.',
  ReviewClosed: 'The review period has ended.',
  InvalidPeriods: 'The waiting time and review period must each be at least one minute.',
  NotWitness: 'Connect a wallet listed as a trusted contact.',
  AlreadyConfirmed: 'This contact already confirmed the current claim.',
  VaultClosed: 'The vault can’t accept this action in its current state.',
  NativeTransferFailed: 'The receiving address could not accept ETH. Check the amount and receiving address.',
  NothingToWithdraw: 'This address has no deferred ETH to withdraw.',
  InvalidFunding: 'The fee reserve is larger than the amount sent. Refresh the page and try again.',
  InvalidTokens: 'This build lists a token the registry does not accept. Refresh the page and try again.',
};

export function transactionError(error: unknown) {
  if (error instanceof BaseError) {
    if (error.walk((cause) => cause instanceof UserRejectedRequestError)) return 'The request was declined in your wallet.';
    const reverted = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError) {
      return contractMessages[reverted.data?.errorName ?? ''] ?? 'The contract refused this transaction. Refresh the plan and check the details.';
    }
    if (/0x[\da-f]+/i.test(error.shortMessage)) return 'The network could not complete the request. Check your wallet and try again.';
    return error.shortMessage;
  }
  if (error instanceof Error) return error.message;
  return 'The request could not be completed. Try again.';
}
