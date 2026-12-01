import { parseAbi } from 'viem';

// Provisional interfaces. Reconcile the signatures, state values and event fields with contracts/abi before deployment.
export const registryAbi = parseAbi([
  'function isPlan(address plan) view returns (bool)',
  'function createPlan(address[] heirs, uint256[] shares, address[3] witnesses, uint64 waitingPeriod, uint64 reviewPeriod, address satelliteVault) payable returns (address plan)',
  'event PlanRegistered(address indexed plan, address indexed owner, address satelliteVault, uint64 waitingPeriod, uint64 reviewPeriod)',
]);

export const planAbi = parseAbi([
  'function owner() view returns (address)',
  'function getHeirs() view returns (address[] accounts, uint256[] shares)',
  'function getWitnesses() view returns (address[3])',
  'function hasConfirmed(address witness) view returns (bool)',
  'function waitingPeriod() view returns (uint64)',
  'function reviewPeriod() view returns (uint64)',
  'function lastAlive() view returns (uint64)',
  'function state() view returns (uint8)',
  'function claimOpenedAt() view returns (uint64)',
  'function satelliteVault() view returns (address)',
  'function distributedAmount() view returns (uint256)',
  'function checkIn()',
  'function confirmClaim()',
  'function cancelClaim()',
  'function withdraw()',
  'event Heartbeat(uint64 timestamp, bool automatic)',
  'event ClaimOpened(uint64 timestamp, bool byContacts)',
  'event ClaimCancelled(uint64 timestamp)',
  'event Distributed(uint256 amount)',
]);

export const satelliteAbi = parseAbi([
  'function owner() view returns (address)',
  'function getHeirs() view returns (address[] accounts, uint256[] shares)',
  'function paid() view returns (bool)',
  'function distributedAmount() view returns (uint256)',
  'function payout(address reactiveSender)',
  'event PaidOut(uint256 amount)',
]);
