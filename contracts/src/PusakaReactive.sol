// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {AbstractReactive} from "@reactive/base/AbstractReactive.sol";
import {ISystemContract} from "@reactive/interfaces/ISystemContract.sol";
import {Heap} from "@openzeppelin/contracts/utils/structs/Heap.sol";
import {Network} from "./Network.sol";
import {PusakaPlan} from "./PusakaPlan.sol";
import {PusakaRegistry} from "./PusakaRegistry.sol";
import {SatelliteFactory} from "./SatelliteFactory.sol";
import {SatelliteVault} from "./SatelliteVault.sol";

contract PusakaReactive is AbstractReactive {
    using Heap for Heap.Uint256Heap;

    enum TerminalRequestState {
        NotQueued,
        PostRejected,
        PostAccepted
    }

    /// @notice Heartbeat callbacks are spaced by 1/20 of the plan's waiting time, between these bounds.
    uint64 public constant MIN_HEARTBEAT_INTERVAL = 1 minutes;
    uint64 public constant MAX_HEARTBEAT_INTERVAL = 1 days;
    /// @dev Cron100 (~2 min) near a due action, Cron1000 (~18 min) within hours, Cron10000 (~3 h) otherwise.
    uint64 private constant FAST_WINDOW = 20 minutes;
    uint64 private constant SLOW_WINDOW = 8 hours;
    uint64 private constant RETRY_DELAY = 2 minutes;
    uint64 private constant CALLBACK_GAS = 1_000_000;
    uint64 private constant PAYOUT_GAS = 2_000_000;
    /// @dev A 12-heir vault takes about 2.5M gas to create on Unichain Sepolia; fees follow gas used.
    uint64 private constant SATELLITE_GAS = 4_000_000;
    uint256 private constant SUBSCRIPTION_GAS = 45_000;
    uint256 private constant REQUEST_GAS = 75_000;
    uint256 private constant CRON_WORK_LIMIT = 3;

    uint256 private immutable REGISTERED = uint256(PusakaRegistry.PlanRegistered.selector);
    uint256 private immutable SATELLITE_REQUESTED = uint256(PusakaRegistry.SatelliteRequested.selector);
    uint256 private immutable HEARTBEAT = uint256(PusakaPlan.Heartbeat.selector);
    uint256 private immutable OPENED = uint256(PusakaPlan.ClaimOpened.selector);
    uint256 private immutable DISTRIBUTED = uint256(PusakaPlan.Distributed.selector);
    uint256 private immutable CANCELLED = uint256(PusakaPlan.PlanCancelled.selector);
    uint256 private immutable SYNCED = uint256(PusakaPlan.PlanSynced.selector);
    uint256 private immutable WITHDRAWAL = uint256(PusakaPlan.SatelliteWithdrawalRequested.selector);
    uint256 private immutable OWNER_ACTIVE = uint256(SatelliteVault.OwnerActive.selector);
    uint256 private constant TRANSFER = uint256(keccak256("Transfer(address,address,uint256)"));

    struct Watch {
        address owner;
        uint64 revision;
        PusakaPlan.Status status;
        bool syncNext;
        address satellite;
        uint64 inactivityPeriod;
        bytes32 planId;
        bytes32 distributionHash;
        uint64 reviewPeriod;
        uint64 deadline;
        uint64 triggeredAt;
        uint64 reviewEndsAt;
        uint64 queuedAt;
        uint64 retryAt;
    }

    struct Activity {
        uint64 observedAt;
        uint64 requestedAt;
        uint64 chainId;
        bytes32 txHash;
    }

    // Wide words let react() reject noncanonical ABI values without a decoding revert.
    struct Registration {
        uint256 inactivityPeriod;
        uint256 reviewPeriod;
        uint256 deadline;
        uint256 satellite;
        bytes32 distributionHash;
        uint256[3] baseTokens;
        uint256[3] unichainTokens;
    }

    address public immutable owner;
    address public registry;
    address public satelliteFactory;
    uint256 public activeCron;
    uint256 public livePlans;
    mapping(address plan => Watch) public watches;
    mapping(address account => address) public watchedPlan;
    mapping(bytes32 planId => address) public planById;

    address[3] private _baseTokens;
    address[3] private _unichainTokens;
    bool private _haveTokens;
    mapping(address => uint256) private _latestRegistration;
    mapping(address => Activity) private _activity;
    mapping(address => mapping(uint256 => uint256)) private _lastTransfer;
    mapping(address => mapping(uint64 => bool)) private _withdrawalQueued;
    mapping(address => TerminalRequestState) private _terminalRequest;
    Heap.Uint256Heap private _queue;

    event RegistryBound(address indexed registry, address indexed satelliteFactory);
    event CronChanged(uint256 indexed topic);
    event CallbackQueued(address indexed plan, address indexed recipient, bytes4 indexed selector, uint256 chainId);
    event CallbackRequestFailed(address indexed plan, address indexed recipient, bytes4 indexed selector);
    event HeartbeatQueued(
        address indexed plan, uint256 indexed originChainId, bytes32 indexed originTxHash, uint64 observedAt
    );
    event SubscriptionFailed(uint256 indexed chainId, address indexed emitter, uint256 indexed topic0, bool subscribe);

    error NotOwner();
    error InvalidRegistry();
    error InvalidRecipient();
    error ActivePlans();
    error NoSatelliteAction();
    error RequestFailed();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor() payable {
        owner = msg.sender;
    }

    function bindRegistry(address registry_, address satelliteFactory_) external onlyOwner {
        if (registry_ == address(0) || satelliteFactory_ == address(0) || registry != address(0)) {
            revert InvalidRegistry();
        }
        registry = registry_;
        satelliteFactory = satelliteFactory_;
        SYSTEM.subscribe(Network.BASE, registry_, REGISTERED, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        SYSTEM.subscribe(
            Network.BASE, registry_, SATELLITE_REQUESTED, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE
        );
        emit RegistryBound(registry_, satelliteFactory_);
    }

    function coverDebt() external {
        _coverDebt();
    }

    function withdraw(address payable recipient, uint256 amount) external onlyOwner {
        if (recipient == address(0)) revert InvalidRecipient();
        if (livePlans != 0) revert ActivePlans();
        _pay(recipient, amount);
    }

    /// @notice Repairs subscriptions after a failed system call. Anyone can call it: identical subscriptions are
    /// idempotent on Omni and only registered plans are touched.
    function repairSubscriptions(address plan) external {
        Watch storage watch = watches[plan];
        if (watch.owner != address(0)) {
            _planSubscriptions(plan, watch.satellite != address(0), _isLive(watch));
            _tokenSubscriptions(watch.owner, watchedPlan[watch.owner] != address(0));
        }
        _updateCron();
    }

    /// @notice Queues a terminal satellite callback again after the destination's fee debt has cleared.
    function retrySatellite(address plan) external {
        Watch storage watch = watches[plan];
        if (
            watch.satellite == address(0) || _isLive(watch)
                || _terminalRequest[plan] == TerminalRequestState.PostAccepted
        ) revert NoSatelliteAction();
        if (!_sendTerminal(plan, watch)) revert RequestFailed();
    }

    function react(LogRecord calldata log) external override onlySystem {
        uint256 topic = log.topic0;
        if (topic == REGISTERED || topic == SATELLITE_REQUESTED) {
            if (log.chainId == Network.BASE && log.contractAddress == registry && registry != address(0)) {
                if (topic == REGISTERED) _register(log);
                else _createSatellite(log);
            }
        } else if (topic == TRANSFER) {
            _outgoingTransfer(log);
        } else if (topic == OWNER_ACTIVE) {
            _satelliteActivity(log);
        } else if (topic == Network.CRON_FAST || topic == Network.CRON_SLOW || topic == Network.CRON_IDLE) {
            // Lasna indexes the tick number. Scheduling uses only local block.timestamp.
            if (topic == activeCron && log.chainId == Network.LASNA && log.contractAddress == Network.CRON_EMITTER) {
                _tick();
            }
        } else if (log.chainId == Network.BASE) {
            Watch storage watch = watches[log.contractAddress];
            if (_isLive(watch)) _planEvent(log, watch);
        }
    }

    function _register(LogRecord calldata log) private {
        if (log.opCode != 4 || log.data.length != 11 * 32 || log.topic3 == 0) return;
        if (!_isAddress(log.topic1) || !_isAddress(log.topic2)) return;
        address plan = address(uint160(log.topic1));
        address account = address(uint160(log.topic2));
        if (plan == address(0) || account == address(0) || watches[plan].owner != address(0)) return;
        if (log.blockNumber > type(uint64).max || log.logIndex > type(uint64).max) return;

        Registration memory entry = abi.decode(log.data, (Registration));
        if (
            entry.inactivityPeriod == 0 || entry.inactivityPeriod > type(uint64).max || entry.reviewPeriod == 0
                || entry.reviewPeriod > type(uint64).max || entry.deadline == 0 || entry.deadline > type(uint64).max
                || !_isAddress(entry.satellite)
        ) return;
        if (!_haveTokens && !_storeAllowlist(entry)) return;

        Watch storage watch = watches[plan];
        watch.owner = account;
        watch.revision = 1;
        watch.status = PusakaPlan.Status.Active;
        watch.satellite = address(uint160(entry.satellite));
        watch.planId = bytes32(log.topic3);
        planById[watch.planId] = plan;
        watch.distributionHash = entry.distributionHash;
        watch.inactivityPeriod = uint64(entry.inactivityPeriod);
        watch.reviewPeriod = uint64(entry.reviewPeriod);
        watch.deadline = uint64(entry.deadline);
        ++livePlans;
        _scheduleEarlier(plan, watch, watch.deadline);

        uint256 order = (log.blockNumber << 64) | log.logIndex;
        bool subscribeOwner = false;
        if (order >= _latestRegistration[account]) {
            subscribeOwner = watchedPlan[account] == address(0);
            watchedPlan[account] = plan;
            _latestRegistration[account] = order;
        }
        _updateCron();
        _planSubscriptions(plan, watch.satellite != address(0), true);
        if (subscribeOwner) _tokenSubscriptions(account, true);
    }

    /// @dev Forwards the registry's request to the Unichain factory unchanged; the factory decodes and validates it.
    function _createSatellite(LogRecord calldata log) private {
        if (log.opCode != 2 || log.topic1 == 0) return;
        bytes32 id = bytes32(log.topic1);
        bytes memory payload = abi.encodeCall(SatelliteFactory.deployFor, (address(0), id, log.data));
        _post(planById[id], Network.UNICHAIN, satelliteFactory, SATELLITE_GAS, payload);
    }

    function _storeAllowlist(Registration memory entry) private returns (bool) {
        for (uint256 i; i < 3; ++i) {
            if (!_isAddress(entry.baseTokens[i]) || !_isAddress(entry.unichainTokens[i])) return false;
        }
        for (uint256 i; i < 3; ++i) {
            _baseTokens[i] = address(uint160(entry.baseTokens[i]));
            _unichainTokens[i] = address(uint160(entry.unichainTokens[i]));
        }
        _haveTokens = true;
        return true;
    }

    function _outgoingTransfer(LogRecord calldata log) private {
        if (log.opCode != 3 || log.data.length != 32 || !_isAddress(log.topic1) || !_isAddress(log.topic2)) return;
        if (log.topic1 == 0 || abi.decode(log.data, (uint256)) == 0) return;
        if (log.chainId == Network.BASE) {
            if (!Network.allowed(_baseTokens, log.contractAddress)) return;
        } else if (log.chainId == Network.UNICHAIN) {
            if (!Network.allowed(_unichainTokens, log.contractAddress)) return;
        } else {
            return;
        }

        address plan = watchedPlan[address(uint160(log.topic1))];
        if (plan == address(0)) return;
        // Deposits into the plan's own vaults are reported by the vaults; payout collection is not activity.
        address to = address(uint160(log.topic2));
        if (to == plan || to == watches[plan].satellite) return;
        _recordActivity(plan, log);
    }

    /// @dev A deposit or check-in on the linked Unichain vault, relayed to the home plan as proof of life.
    function _satelliteActivity(LogRecord calldata log) private {
        if (log.chainId != Network.UNICHAIN || log.opCode != 2 || log.data.length != 32) return;
        address plan = planById[bytes32(log.topic1)];
        if (plan == address(0) || watches[plan].satellite != log.contractAddress || !_isLive(watches[plan])) return;
        _recordActivity(plan, log);
    }

    function _recordActivity(address plan, LogRecord calldata log) private {
        if (log.blockNumber > type(uint64).max || log.logIndex > type(uint64).max) return;
        uint256 position = ((log.blockNumber << 64) | log.logIndex) + 1;
        if (position <= _lastTransfer[plan][log.chainId]) return;
        _lastTransfer[plan][log.chainId] = position;

        Watch storage watch = watches[plan];
        Activity storage activity = _activity[plan];
        activity.observedAt = uint64(block.timestamp);
        activity.chainId = uint64(log.chainId);
        activity.txHash = bytes32(log.txHash);
        _relayHeartbeat(plan, watch, activity);
    }

    function _relayHeartbeat(address plan, Watch storage watch, Activity storage activity) private {
        if (activity.observedAt == 0 || activity.observedAt <= activity.requestedAt) return;
        bool firstProofDuringReview = watch.status == PusakaPlan.Status.Triggered
            && activity.observedAt >= watch.triggeredAt && activity.requestedAt < watch.triggeredAt;
        if (
            !firstProofDuringReview && activity.requestedAt != 0
                && block.timestamp < uint256(activity.requestedAt) + _heartbeatInterval(watch.inactivityPeriod)
        ) return;
        bytes memory payload =
            abi.encodeCall(PusakaPlan.heartbeat, (address(0), activity.observedAt, activity.chainId, activity.txHash));
        if (_post(plan, Network.BASE, plan, CALLBACK_GAS, payload)) {
            activity.requestedAt = uint64(block.timestamp);
            emit HeartbeatQueued(plan, activity.chainId, activity.txHash, activity.observedAt);
        }
    }

    function _planEvent(LogRecord calldata log, Watch storage watch) private {
        uint256 topic = log.topic0;
        if (topic == WITHDRAWAL) {
            _withdrawSatellite(log, watch);
            return;
        }
        if (log.opCode != 2 || log.topic1 <= watch.revision || log.topic1 > type(uint64).max) return;

        address plan = log.contractAddress;
        uint64 revision = uint64(log.topic1);
        if (topic == HEARTBEAT && log.data.length == 128) {
            (uint256 at, uint256 deadline_,,) = abi.decode(log.data, (uint256, uint256, uint256, bytes32));
            if (!_validEnd(at, deadline_, watch.inactivityPeriod)) return;
            _setActive(plan, watch, revision, uint64(deadline_));
        } else if (topic == OPENED && log.data.length == 96) {
            (uint256 at, uint256 reviewEndsAt, uint256 reason) = abi.decode(log.data, (uint256, uint256, uint256));
            if (!_validEnd(at, reviewEndsAt, watch.reviewPeriod) || (reason != 1 && reason != 2)) return;
            _setTriggered(plan, watch, revision, uint64(at), uint64(reviewEndsAt));
        } else if (topic == DISTRIBUTED && log.data.length == 64) {
            (uint256 at, bytes32 hash) = abi.decode(log.data, (uint256, bytes32));
            if (at == 0 || at > type(uint64).max || hash != watch.distributionHash) return;
            _close(plan, watch, revision, PusakaPlan.Status.Distributed);
        } else if (topic == CANCELLED && log.data.length == 32) {
            uint256 at = abi.decode(log.data, (uint256));
            if (at == 0 || at > type(uint64).max) return;
            _close(plan, watch, revision, PusakaPlan.Status.Cancelled);
        } else if (topic == SYNCED && log.data.length == 128) {
            _sync(log.data, plan, watch, revision);
        }
    }

    function _sync(bytes calldata data, address plan, Watch storage watch, uint64 revision) private {
        (uint256 status, uint256 deadline_, uint256 at, uint256 reviewEndsAt) =
            abi.decode(data, (uint256, uint256, uint256, uint256));
        if (status == uint256(PusakaPlan.Status.Active) && deadline_ != 0 && deadline_ <= type(uint64).max) {
            _setActive(plan, watch, revision, uint64(deadline_));
        } else if (status == uint256(PusakaPlan.Status.Triggered) && _validEnd(at, reviewEndsAt, watch.reviewPeriod)) {
            _setTriggered(plan, watch, revision, uint64(at), uint64(reviewEndsAt));
        } else if (status == uint256(PusakaPlan.Status.Distributed)) {
            _close(plan, watch, revision, PusakaPlan.Status.Distributed);
        } else if (status == uint256(PusakaPlan.Status.Cancelled)) {
            _close(plan, watch, revision, PusakaPlan.Status.Cancelled);
        }
    }

    function _setActive(address plan, Watch storage watch, uint64 revision, uint64 deadline_) private {
        watch.status = PusakaPlan.Status.Active;
        watch.revision = revision;
        watch.deadline = deadline_;
        watch.triggeredAt = 0;
        watch.reviewEndsAt = 0;
        watch.retryAt = 0;
        watch.syncNext = false;
        _scheduleEarlier(plan, watch, deadline_);
        _updateCron();
    }

    function _setTriggered(address plan, Watch storage watch, uint64 revision, uint64 at, uint64 reviewEndsAt) private {
        watch.status = PusakaPlan.Status.Triggered;
        watch.revision = revision;
        watch.triggeredAt = at;
        watch.reviewEndsAt = reviewEndsAt;
        watch.retryAt = 0;
        watch.syncNext = false;
        _scheduleEarlier(plan, watch, reviewEndsAt);
        _relayHeartbeat(plan, watch, _activity[plan]);
        _updateCron();
    }

    function _withdrawSatellite(LogRecord calldata log, Watch storage watch) private {
        if (watch.satellite == address(0) || log.opCode != 3 || log.data.length != 32 || !_isAddress(log.topic2)) {
            return;
        }
        if (log.topic1 == 0 || log.topic1 > type(uint64).max) return;
        address plan = log.contractAddress;
        uint64 nonce = uint64(log.topic1);
        if (_withdrawalQueued[plan][nonce]) return;
        uint256 amount = abi.decode(log.data, (uint256));
        if (amount == 0) return;

        bytes memory payload = abi.encodeCall(
            SatelliteVault.withdrawFromHome,
            (address(0), watch.planId, watch.distributionHash, nonce, address(uint160(log.topic2)), amount)
        );
        if (_post(plan, Network.UNICHAIN, watch.satellite, CALLBACK_GAS, payload)) {
            _withdrawalQueued[plan][nonce] = true;
        }
    }

    function _close(address plan, Watch storage watch, uint64 revision, PusakaPlan.Status status) private {
        watch.status = status;
        watch.revision = revision;
        watch.queuedAt = 0;
        --livePlans;
        if (livePlans == 0) _queue.clear();
        bool unsubscribeOwner = watchedPlan[watch.owner] == plan;
        if (unsubscribeOwner) delete watchedPlan[watch.owner];
        if (watch.satellite != address(0) && _terminalRequest[plan] != TerminalRequestState.PostAccepted) {
            _sendTerminal(plan, watch);
        }
        _updateCron();
        _planSubscriptions(plan, watch.satellite != address(0), false);
        if (unsubscribeOwner) _tokenSubscriptions(watch.owner, false);
    }

    function _sendTerminal(address plan, Watch storage watch) private returns (bool) {
        if (_terminalRequest[plan] == TerminalRequestState.PostAccepted) return false;
        bool distributed = watch.status == PusakaPlan.Status.Distributed;
        bytes memory payload = distributed
            ? abi.encodeCall(SatelliteVault.payout, (address(0), watch.planId, watch.distributionHash))
            : abi.encodeCall(SatelliteVault.release, (address(0), watch.planId, watch.distributionHash));
        bool queued = _post(plan, Network.UNICHAIN, watch.satellite, distributed ? PAYOUT_GAS : CALLBACK_GAS, payload);
        _terminalRequest[plan] = queued ? TerminalRequestState.PostAccepted : TerminalRequestState.PostRejected;
        return queued;
    }

    function _tick() private {
        for (uint256 i; i < CRON_WORK_LIMIT && _queue.length() != 0 && gasleft() > 245_000; ++i) {
            uint256 entry = _queue.peek();
            uint64 queuedAt = uint64(entry >> 160);
            if (queuedAt > block.timestamp) break;
            address plan = address(uint160(entry));
            Watch storage watch = watches[plan];
            if (watch.queuedAt != queuedAt) {
                _queue.pop();
                continue;
            }

            bool active = watch.status == PusakaPlan.Status.Active;
            uint64 next = active ? watch.deadline : watch.reviewEndsAt;
            if (active) {
                Activity storage activity = _activity[plan];
                if (activity.observedAt != 0) {
                    uint64 activityDeadline = _endTime(activity.observedAt, watch.inactivityPeriod);
                    if (activityDeadline > next) next = activityDeadline;
                }
            }
            if (watch.retryAt > next) next = watch.retryAt;

            if (next <= block.timestamp) {
                _runDueAction(plan, watch, active);
                watch.retryAt = _endTime(uint64(block.timestamp), RETRY_DELAY);
                next = watch.retryAt;
            }
            watch.queuedAt = next;
            _queue.replace(_queueKey(plan, next));
        }
        _updateCron();
    }

    function _runDueAction(address plan, Watch storage watch, bool active) private {
        if (watch.syncNext) {
            bytes memory sync = abi.encodeCall(PusakaPlan.syncPlan, (address(0), watch.revision));
            if (_post(plan, Network.BASE, plan, CALLBACK_GAS, sync)) watch.syncNext = false;
            return;
        }
        bytes memory action = active
            ? abi.encodeCall(PusakaPlan.triggerByInactivity, (address(0), watch.revision))
            : abi.encodeCall(PusakaPlan.finalize, (address(0), watch.revision));
        if (_post(plan, Network.BASE, plan, active ? CALLBACK_GAS : PAYOUT_GAS, action)) watch.syncNext = true;
    }

    /// @dev When a deadline moves later, defer the heap write until the original slot is reached.
    function _scheduleEarlier(address plan, Watch storage watch, uint64 at) private {
        if (watch.queuedAt != 0 && at >= watch.queuedAt) return;
        watch.queuedAt = at;
        _queue.insert(_queueKey(plan, at));
    }

    function _updateCron() private {
        uint256 nextTopic = 0;
        if (_queue.length() != 0) {
            uint256 next = _queue.peek() >> 160;
            nextTopic = next <= block.timestamp + FAST_WINDOW
                ? Network.CRON_FAST
                : next <= block.timestamp + SLOW_WINDOW ? Network.CRON_SLOW : Network.CRON_IDLE;
        }
        uint256 previous = activeCron;
        if (previous == nextTopic) return;
        if (previous != 0 && !_subscription(false, Network.LASNA, Network.CRON_EMITTER, previous, REACTIVE_IGNORE)) {
            return;
        }
        activeCron = 0;
        if (nextTopic != 0 && _subscription(true, Network.LASNA, Network.CRON_EMITTER, nextTopic, REACTIVE_IGNORE)) {
            activeCron = nextTopic;
        } else if (
            nextTopic != 0 && previous != 0
                && _subscription(true, Network.LASNA, Network.CRON_EMITTER, previous, REACTIVE_IGNORE)
        ) {
            activeCron = previous;
        }
        emit CronChanged(activeCron);
    }

    function _planSubscriptions(address plan, bool hasSatellite, bool subscribe) private {
        _subscription(subscribe, Network.BASE, plan, HEARTBEAT, REACTIVE_IGNORE);
        _subscription(subscribe, Network.BASE, plan, OPENED, REACTIVE_IGNORE);
        _subscription(subscribe, Network.BASE, plan, DISTRIBUTED, REACTIVE_IGNORE);
        _subscription(subscribe, Network.BASE, plan, CANCELLED, REACTIVE_IGNORE);
        _subscription(subscribe, Network.BASE, plan, SYNCED, REACTIVE_IGNORE);
        if (hasSatellite) {
            Watch storage watch = watches[plan];
            _subscription(subscribe, Network.BASE, plan, WITHDRAWAL, REACTIVE_IGNORE);
            _subscription(subscribe, Network.UNICHAIN, watch.satellite, OWNER_ACTIVE, uint256(watch.planId));
        }
    }

    function _tokenSubscriptions(address account, bool subscribe) private {
        uint256 from = uint256(uint160(account));
        for (uint256 i; i < 3; ++i) {
            address base = _baseTokens[i];
            address uni = _unichainTokens[i];
            if (base != address(0)) _subscription(subscribe, Network.BASE, base, TRANSFER, from);
            if (uni != address(0)) _subscription(subscribe, Network.UNICHAIN, uni, TRANSFER, from);
        }
    }

    function _subscription(bool subscribe, uint256 chainId, address emitter, uint256 topic0, uint256 topic1)
        private
        returns (bool)
    {
        // Leave room to report failures even if every system call exhausts its forwarded gas.
        if (gasleft() > SUBSCRIPTION_GAS + 40_000) {
            if (subscribe) {
                try SYSTEM.subscribe{gas: SUBSCRIPTION_GAS}(
                    chainId, emitter, topic0, topic1, REACTIVE_IGNORE, REACTIVE_IGNORE
                ) {
                    return true;
                } catch {}
            } else {
                try SYSTEM.unsubscribe{gas: SUBSCRIPTION_GAS}(
                    chainId, emitter, topic0, topic1, REACTIVE_IGNORE, REACTIVE_IGNORE
                ) {
                    return true;
                } catch {}
            }
        }
        emit SubscriptionFailed(chainId, emitter, topic0, subscribe);
        return false;
    }

    function _post(address plan, uint256 chainId, address to, uint64 gasLimit, bytes memory payload)
        private
        returns (bool)
    {
        bytes4 selector = bytes4(payload);
        ISystemContract.CallbackConfiguration_V_1_0 memory request =
            ISystemContract.CallbackConfiguration_V_1_0(chainId, to, gasLimit, payload);
        try SYSTEM.requestCallbackV_1_0{gas: REQUEST_GAS}(request) {
            emit CallbackQueued(plan, to, selector, chainId);
            return true;
        } catch {
            emit CallbackRequestFailed(plan, to, selector);
            return false;
        }
    }

    function _heartbeatInterval(uint64 inactivityPeriod) private pure returns (uint256) {
        uint256 interval = inactivityPeriod / 20;
        if (interval < MIN_HEARTBEAT_INTERVAL) return MIN_HEARTBEAT_INTERVAL;
        return interval > MAX_HEARTBEAT_INTERVAL ? MAX_HEARTBEAT_INTERVAL : interval;
    }

    function _queueKey(address plan, uint64 at) private pure returns (uint256) {
        return (uint256(at) << 160) | uint160(plan);
    }

    function _isLive(Watch storage watch) private view returns (bool) {
        return watch.status == PusakaPlan.Status.Active || watch.status == PusakaPlan.Status.Triggered;
    }

    function _isAddress(uint256 word) private pure returns (bool) {
        return word <= type(uint160).max;
    }

    function _validEnd(uint256 at, uint256 end, uint64 period) private pure returns (bool) {
        return at != 0 && at <= type(uint64).max && end == _endTime(uint64(at), period);
    }

    function _endTime(uint64 start, uint64 period) private pure returns (uint64) {
        uint256 end = uint256(start) + period;
        return end > type(uint64).max ? type(uint64).max : uint64(end);
    }
}
