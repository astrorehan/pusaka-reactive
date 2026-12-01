import {
  BaseError, UserRejectedRequestError, isAddressEqual, parseEventLogs, zeroAddress,
  type Address, type Hash, type TransactionReceipt,
} from 'viem';
import { getConnection, getWalletClient, switchChain } from 'wagmi/actions';
import { planAbi, registryAbi, satelliteAbi } from './abi';
import { clients, networks, registry } from './chains';
import type { Heir, Plan, PlanAction, PlanInput, PlanStatus, Vault, VaultNetwork } from './types';
import { walletConfig } from './wagmi';

const statusByIndex: PlanStatus[] = ['active', 'review', 'distributed', 'closed'];

function requiredRegistry() {
  if (!registry) throw new Error('A Base Sepolia registry address is required to load an on-chain plan.');
  return registry;
}

function shareList(accounts: readonly Address[], shares: readonly bigint[]): Heir[] {
  if (!accounts.length || accounts.length !== shares.length || shares.some((share) => share <= 0n)) {
    throw new Error('This contract returned an invalid list of heirs.');
  }
  return accounts.map((address, index) => ({ address, share: shares[index] }));
}

export async function readLivePlan(address: Address): Promise<Plan> {
  const base = clients.base;
  const blockNumber = await base.getBlockNumber();
  const registered = await base.readContract({
    address: requiredRegistry(), abi: registryAbi, functionName: 'isPlan', args: [address], blockNumber,
  });
  if (!registered) throw new Error('This address is missing from the Pusaka registry on Base Sepolia.');

  const contract = { address, abi: planAbi } as const;
  const [owner, heirs, contacts, wait, review, lastAlive, state, opened, satellite] = await base.multicall({
    allowFailure: false,
    blockNumber,
    contracts: [
      { ...contract, functionName: 'owner' },
      { ...contract, functionName: 'getHeirs' },
      { ...contract, functionName: 'getWitnesses' },
      { ...contract, functionName: 'waitingPeriod' },
      { ...contract, functionName: 'reviewPeriod' },
      { ...contract, functionName: 'lastAlive' },
      { ...contract, functionName: 'state' },
      { ...contract, functionName: 'claimOpenedAt' },
      { ...contract, functionName: 'satelliteVault' },
    ],
  });
  const status = statusByIndex[state] ?? 'unknown';
  const [confirmations, balance, paid, remote] = await Promise.all([
    base.multicall({
      allowFailure: false,
      blockNumber,
      contracts: contacts.map((contact) => ({ ...contract, functionName: 'hasConfirmed', args: [contact] }) as const),
    }),
    base.getBalance({ address, blockNumber }).catch(() => null),
    status === 'distributed' ? base.readContract({ ...contract, functionName: 'distributedAmount', blockNumber }).catch(() => null) : null,
    satellite === zeroAddress ? null : readSatellite(satellite),
  ]);

  return {
    id: address,
    owner,
    heirs: shareList(...heirs),
    witnesses: contacts.map((contact, index) => ({ address: contact, confirmed: confirmations[index] })),
    waitingPeriod: Number(wait),
    reviewPeriod: Number(review),
    lastAlive: Number(lastAlive),
    claimOpenedAt: opened === 0n ? null : Number(opened),
    status,
    vaults: [{ chain: 'base', address, balance, paid, paidOut: status === 'unknown' ? null : status === 'distributed' }, ...(remote ? [remote] : [])],
    demo: false,
  };
}

async function readSatellite(address: Address): Promise<Vault> {
  const client = clients.unichain;
  const contract = { address, abi: satelliteAbi } as const;
  const [balance, paidOut] = await Promise.all([
    client.getBalance({ address }).catch(() => null),
    client.readContract({ ...contract, functionName: 'paid' }).catch(() => null),
  ]);
  const paid = paidOut ? await client.readContract({ ...contract, functionName: 'distributedAmount' }).catch(() => null) : null;
  return { chain: 'unichain', address, balance, paid, paidOut };
}

async function assertSatellite(address: Address, owner: Address, heirs: Heir[]) {
  const contract = { address, abi: satelliteAbi } as const;
  const [vaultOwner, [accounts, shares], paid] = await clients.unichain.multicall({
    allowFailure: false,
    contracts: [
      { ...contract, functionName: 'owner' },
      { ...contract, functionName: 'getHeirs' },
      { ...contract, functionName: 'paid' },
    ],
  });
  if (paid || !isAddressEqual(owner, vaultOwner) || accounts.length !== heirs.length || shares.length !== heirs.length
    || heirs.some(({ address, share }, index) => !isAddressEqual(address, accounts[index]) || share !== shares[index])) {
    throw new Error('The Unichain vault must be unpaid and match your wallet, heir addresses, and share weights.');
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

export async function submitPlan(input: PlanInput, account: Address) {
  const [first, second, third] = input.witnesses;
  if (!first || !second || !third || input.witnesses.length !== 3) throw new Error('Choose exactly three trusted contacts.');
  if (input.satellite) await assertSatellite(input.satellite, account, input.heirs);
  const { request } = await clients.base.simulateContract({
    address: requiredRegistry(),
    abi: registryAbi,
    functionName: 'createPlan',
    args: [input.heirs.map((heir) => heir.address), input.heirs.map((heir) => heir.share), [first, second, third],
      BigInt(input.waitingPeriod), BigInt(input.reviewPeriod), input.satellite ?? zeroAddress],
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

export async function confirmPlan(hash: Hash, onReplacement?: (hash: Hash) => void) {
  const registryAddress = requiredRegistry();
  const receipt = await waitForTransaction('base', hash, onReplacement);
  const [registration] = parseEventLogs({
    abi: registryAbi,
    eventName: 'PlanRegistered',
    logs: receipt.logs.filter((log) => isAddressEqual(log.address, registryAddress)),
  });
  if (!registration || !isAddressEqual(registration.args.owner, receipt.from)) {
    throw new Error('The transaction was mined. The registry event could not be decoded. Check the transaction before trying again.');
  }
  return registration.args.plan;
}

export async function submitPlanAction(plan: Plan, action: PlanAction, account: Address) {
  const address = plan.vaults[0].address;
  const { request } = await clients.base.simulateContract({ address, abi: planAbi, functionName: action, account });
  const wallet = await walletFor('base', account);
  return wallet.writeContract({ ...request, chain: networks.base.chain });
}

export async function fundPlanVault(plan: Plan, network: VaultNetwork, amount: bigint, account: Address) {
  const current = await readLivePlan(plan.vaults[0].address);
  const vault = current.vaults.find(({ chain }) => chain === network);
  if (!vault || current.status !== 'active' || !isAddressEqual(current.owner, account)) {
    throw new Error('Only the owner can fund an active plan.');
  }
  if (network === 'unichain') await assertSatellite(vault.address, current.owner, current.heirs);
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
