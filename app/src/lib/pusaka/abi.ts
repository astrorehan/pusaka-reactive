import { parseAbi } from 'viem';

// ABI subset used by the app, synchronized with the Foundry exports in contracts/abi/.
const shareTypes = [
  'struct ShareHeir { address account; uint256 share; uint8 relation; }',
  'struct Bequest { address recipient; uint256 share; }',
  'struct FaraidOptions { bool deceasedMale; uint8 siblings; bool otherRelatives; bool raddToSpouse; }',
  'struct SharesConfig { uint8 strategy; ShareHeir[] heirs; Bequest bequest; FaraidOptions faraid; }',
  'struct Distribution { address[] heirs; uint256[] weights; uint256 scale; Bequest bequest; }',
] as const;

const commonVault = [
  'function owner() view returns (address)',
  'function planId() view returns (bytes32)',
  'function distributionHash() view returns (bytes32)',
  'function distribution() view returns (Distribution)',
  'function fundCallbacks() payable',
  'function depositToken(address token, uint256 amount)',
  'function vaultTokens() view returns (address[])',
  'function pledged(address token) view returns (uint256)',
  'event OwnerAssetsCollected(address indexed token, uint256 amount)',
  'function withdraw(address token, uint256 amount)',
  'function deferred(address token, address recipient) view returns (uint256)',
  'function withdrawDeferred(address token, address to)',
  'event AssetPaid(address indexed token, address indexed recipient, uint256 amount, bool deferred)',
  'error NotOwner()',
  'error VaultClosed()',
  'error NativeTransferFailed()',
  'error NothingToWithdraw()',
] as const;

export const registryAbi = parseAbi([
  ...shareTypes,
  'struct PlanConfig { SharesConfig shares; address[3] witnesses; uint64 inactivityPeriod; uint64 reviewPeriod; address[] tokens; }',
  'function createPlan(PlanConfig config, bytes32 salt, bool withSatellite, address[] satelliteTokens, uint256 feeReserve) payable returns (address plan)',
  'function satelliteFactory() view returns (address)',
  'function satelliteAddress(bytes32 planId, bytes32 distributionHash, address[] unichainTokens) view returns (address)',
  'function latestPlan(address owner) view returns (address)',
  'function plans(bytes32 planId) view returns (address)',
  'function reactiveSender() view returns (address)',
  'function proofTokens(uint256 chainId) view returns (address[3])',
  'function MIN_INACTIVITY_PERIOD() view returns (uint64)',
  'function MIN_REVIEW_PERIOD() view returns (uint64)',
  'function previewDistribution(SharesConfig shares) pure returns (Distribution split, uint256[] heirSharesWad, uint8 faraidFlags, bytes32 distributionHash)',
  'event PlanRegistered(address indexed plan, address indexed owner, bytes32 indexed planId, uint64 inactivityPeriod, uint64 reviewPeriod, uint64 deadline, address satellite, bytes32 distributionHash, address[3] baseTokens, address[3] unichainTokens)',
  'event SatelliteRequested(bytes32 indexed planId, address owner, Distribution split, address[] unichainTokens)',
  'event HeirListed(address indexed plan, address indexed recipient)',
  'event ContactListed(address indexed plan, address indexed contact)',
  'error InvalidFunding()',
  'error InvalidTokens()',
  'error ActivePlanExists()',
  'error DustShare(address recipient)',
  'error InvalidPeriods()',
]);

export const planAbi = parseAbi([
  ...shareTypes,
  ...commonVault,
  'struct Summary { uint8 status; uint8 claimReason; uint64 revision; uint64 lastHeartbeat; uint64 deadline; uint64 triggeredAt; uint64 reviewEndsAt; uint64 distributedAt; uint8 witnessCount; }',
  'function summary() view returns (Summary result)',
  'function inactivityPeriod() view returns (uint64)',
  'function reviewPeriod() view returns (uint64)',
  'function satellite() view returns (address)',
  'function witnesses(uint256) view returns (address)',
  'function checkIn()',
  'function confirmWitness()',
  'function cancel()',
  'function requestSatelliteWithdrawal(address token, uint256 amount)',
  'function triggerByInactivity(address reactive, uint64 revision)',
  'function finalize(address reactive, uint64 revision)',
  'function triggerPublic()',
  'function finalizePublic()',
  'event PlanCreated(address indexed owner, bytes32 indexed distributionHash, uint64 deadline)',
  'event Heartbeat(uint64 indexed revision, uint64 at, uint64 deadline, uint256 originChainId, bytes32 originTxHash)',
  'event ClaimOpened(uint64 indexed revision, uint64 triggeredAt, uint64 reviewEndsAt, uint8 reason)',
  'event ClaimCancelled(uint64 indexed revision, uint64 at)',
  'event WitnessConfirmed(address indexed witness, uint64 indexed revision, uint8 count)',
  'event Distributed(uint64 indexed revision, uint64 at, bytes32 distributionHash)',
  'event SatelliteWithdrawalRequested(uint64 indexed nonce, address indexed token, uint256 amount)',
  'error WrongStatus()',
  'error ReviewClosed()',
  'error NotWitness()',
  'error AlreadyConfirmed()',
]);

export const satelliteFactoryAbi = parseAbi([
  ...shareTypes,
  'function createVault(bytes32 salt, SharesConfig shares, address[] tokens, uint256 feeReserve) payable returns (address vault)',
  'function vaultAddress(bytes32 planId, bytes32 distributionHash, address[] tokens) view returns (address)',
  'function vaults(bytes32 planId) view returns (address)',
  'function reactiveSender() view returns (address)',
  'event VaultCreated(address indexed vault, address indexed owner, bytes32 indexed planId, bytes32 distributionHash)',
]);

export const satelliteAbi = parseAbi([
  ...shareTypes,
  ...commonVault,
  'function status() view returns (uint8)',
  'function payout(address reactive, bytes32 homePlanId, bytes32 homeDistributionHash)',
  'function withdrawalProcessed(uint64 nonce) view returns (bool)',
  'function checkIn()',
  'event OwnerActive(bytes32 indexed planId, uint64 at)',
  'event SatelliteDistributed(bytes32 indexed planId, bytes32 indexed distributionHash, uint64 at)',
  'event SatelliteWithdrawal(uint64 indexed nonce, address indexed token, uint256 amount)',
]);

export const feeProviderAbi = parseAbi([
  'function reserves(address recipient) view returns (uint256)',
  'function debt(address recipient) view returns (uint256)',
  'function _gasPriceCoeffPer1000() view returns (uint256)',
  'function _extraGas() view returns (uint256)',
  'function depositTo(address recipient) payable',
]);

export const callbackProxyAbi = feeProviderAbi;

export const reactiveAbi = parseAbi([
  'struct LogRecord { uint256 chainId; address contractAddress; uint256 topic0; uint256 topic1; uint256 topic2; uint256 topic3; bytes data; uint256 blockNumber; uint256 opCode; uint256 blockHash; uint256 txHash; uint256 logIndex; }',
  'function react(LogRecord log)',
  'function _SERVICE_PROVIDER() view returns (address)',
  'function activeCron() view returns (uint256)',
  'function watchedPlan(address owner) view returns (address)',
  'function retrySatellite(address plan)',
  'function repairSubscriptions(address plan)',
  'function satelliteFactory() view returns (address)',
  'event CallbackQueued(address indexed plan, address indexed recipient, bytes4 indexed selector, uint256 chainId)',
  'event HeartbeatQueued(address indexed plan, uint256 indexed originChainId, bytes32 indexed originTxHash, uint64 observedAt)',
]);

export const erc20Abi = parseAbi([
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);
