// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {CallbackVault} from "./CallbackVault.sol";
import {SharesLib} from "./SharesLib.sol";
import {Network} from "./Network.sol";

contract PusakaPlan is CallbackVault {
    enum Status {
        None,
        Active,
        Triggered,
        Distributed,
        Cancelled
    }

    enum ClaimReason {
        None,
        Inactivity,
        Witnesses
    }

    struct Config {
        SharesLib.Config shares;
        address[3] witnesses;
        uint64 inactivityPeriod;
        uint64 reviewPeriod;
        address[] tokens;
    }

    struct Summary {
        Status status;
        ClaimReason claimReason;
        uint64 revision;
        uint64 lastHeartbeat;
        uint64 deadline;
        uint64 triggeredAt;
        uint64 reviewEndsAt;
        uint64 distributedAt;
        uint8 witnessCount;
    }

    uint64 public immutable inactivityPeriod;
    uint64 public immutable reviewPeriod;
    address public immutable satellite;

    address[3] public witnesses;
    Summary private _summary;
    uint8 private _confirmedWitnesses;
    uint64 private _withdrawalNonce;

    event PlanCreated(address indexed owner, bytes32 indexed distributionHash, uint64 deadline);
    event Heartbeat(uint64 indexed revision, uint64 at, uint64 deadline, uint256 originChainId, bytes32 originTxHash);
    event WitnessConfirmed(address indexed witness, uint64 indexed revision, uint8 count);
    event ClaimOpened(uint64 indexed revision, uint64 triggeredAt, uint64 reviewEndsAt, ClaimReason reason);
    event ClaimCancelled(uint64 indexed revision, uint64 at);
    event Distributed(uint64 indexed revision, uint64 at, bytes32 distributionHash);
    event PlanCancelled(uint64 indexed revision, uint64 at);
    event PlanSynced(uint64 indexed revision, Status status, uint64 deadline, uint64 triggeredAt, uint64 reviewEndsAt);
    event SatelliteWithdrawalRequested(uint64 indexed nonce, address indexed token, uint256 amount);

    error WrongStatus();
    error ReviewClosed();
    error InvalidPeriods();
    error InvalidWitnesses();
    error NotWitness();
    error AlreadyConfirmed();
    error NoSatellite();

    constructor(
        address owner_,
        address reactiveSender,
        bytes32 planId_,
        address satellite_,
        Config memory config,
        SharesLib.Distribution memory split
    )
        payable
        CallbackVault(Network.BASE_PROXY, CallbackVault.Params(owner_, reactiveSender, planId_, split, config.tokens))
    {
        if (config.inactivityPeriod == 0 || config.reviewPeriod == 0) revert InvalidPeriods();
        for (uint256 i; i < config.witnesses.length; ++i) {
            if (config.witnesses[i] == address(0) || config.witnesses[i] == owner_) revert InvalidWitnesses();
            for (uint256 j; j < i; ++j) {
                if (config.witnesses[i] == config.witnesses[j]) revert InvalidWitnesses();
            }
        }
        inactivityPeriod = config.inactivityPeriod;
        reviewPeriod = config.reviewPeriod;
        satellite = satellite_;
        witnesses = config.witnesses;

        uint64 now_ = uint64(block.timestamp);
        _summary.status = Status.Active;
        _summary.revision = 1;
        _summary.lastHeartbeat = now_;
        emit PlanCreated(owner_, distributionHash, deadline());
    }

    function summary() external view returns (Summary memory result) {
        result = _summary;
        result.deadline = deadline();
    }

    function status() external view returns (Status) {
        return _summary.status;
    }

    function deadline() public view returns (uint64) {
        return _endTime(_summary.lastHeartbeat, inactivityPeriod);
    }

    function checkIn() external onlyOwner {
        if (!_acceptsDeposits()) revert WrongStatus();
        if (_summary.status == Status.Triggered && block.timestamp >= _summary.reviewEndsAt) revert ReviewClosed();
        _recordHeartbeat(0, bytes32(0));
    }

    function heartbeat(address reactive, uint64 observedAt, uint256 originChainId, bytes32 originTxHash)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive)
    {
        if (!_acceptsDeposits() || observedAt <= _summary.lastHeartbeat || observedAt > block.timestamp) {
            return;
        }
        if (originChainId != Network.BASE && originChainId != Network.UNICHAIN) return;

        if (_summary.status == Status.Triggered) {
            if (block.timestamp >= _summary.reviewEndsAt) return;
            if (observedAt < _summary.triggeredAt) {
                // An inactivity claim can be based on a still-pending confirmation of recent activity.
                if (_summary.claimReason != ClaimReason.Inactivity) return;
                if (_endTime(observedAt, inactivityPeriod) <= _summary.triggeredAt) return;
            }
        } else if (_endTime(observedAt, inactivityPeriod) <= block.timestamp) {
            return;
        }
        _recordHeartbeat(originChainId, originTxHash);
    }

    function confirmWitness() external {
        if (_summary.status != Status.Active) revert WrongStatus();
        uint8 bit = 0;
        for (uint8 i; i < witnesses.length; ++i) {
            if (witnesses[i] == msg.sender) bit = uint8(1) << i;
        }
        if (bit == 0) revert NotWitness();
        if (_confirmedWitnesses & bit != 0) revert AlreadyConfirmed();
        _confirmedWitnesses |= bit;
        uint8 count = ++_summary.witnessCount;
        emit WitnessConfirmed(msg.sender, _summary.revision, count);
        if (count == 2) _openClaim(ClaimReason.Witnesses);
    }

    function triggerByInactivity(address reactive, uint64 revision)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive)
    {
        if (revision != _summary.revision) return;
        _triggerByInactivity();
    }

    /// @notice Opens an inactivity claim once an active plan's deadline has arrived.
    function triggerPublic() external nonReentrant {
        _triggerByInactivity();
    }

    function finalize(address reactive, uint64 revision)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive)
        nonReentrant
    {
        if (revision != _summary.revision) return;
        _finalize();
    }

    /// @notice Distributes a triggered plan once the review period has ended.
    function finalizePublic() external nonReentrant {
        _finalize();
    }

    /// @notice Restates the current revision if a lifecycle event missed delivery to Lasna.
    function syncPlan(address reactive, uint64 knownRevision)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive)
    {
        Summary storage current = _summary;
        if (knownRevision >= current.revision) return;
        emit PlanSynced(current.revision, current.status, deadline(), current.triggeredAt, current.reviewEndsAt);
    }

    function cancel() external onlyOwner {
        if (_summary.status != Status.Active) revert WrongStatus();
        _summary.status = Status.Cancelled;
        emit PlanCancelled(++_summary.revision, uint64(block.timestamp));
    }

    /// @notice Withdraws to the owner while active or after the owner cancels the plan.
    function withdraw(address token, uint256 amount) external onlyOwner nonReentrant {
        Status current = _summary.status;
        if (current != Status.Active && current != Status.Cancelled) revert WrongStatus();
        if (!_supports(token)) revert AssetNotAllowed();
        if (current == Status.Active) _recordHeartbeat(0, bytes32(0));
        _send(token, payable(owner), amount);
    }

    /// @notice Authorizes a withdrawal from the satellite on the home chain while active.
    function requestSatelliteWithdrawal(address token, uint256 amount) external onlyOwner {
        if (_summary.status != Status.Active) revert WrongStatus();
        if (satellite == address(0)) revert NoSatellite();
        _recordHeartbeat(0, bytes32(0));
        emit SatelliteWithdrawalRequested(++_withdrawalNonce, token, amount);
    }

    function _triggerByInactivity() private {
        if (_summary.status != Status.Active || block.timestamp < deadline()) return;
        _openClaim(ClaimReason.Inactivity);
    }

    function _finalize() private {
        if (_summary.status != Status.Triggered || block.timestamp < _summary.reviewEndsAt) return;
        _summary.status = Status.Distributed;
        uint64 now_ = uint64(block.timestamp);
        _summary.distributedAt = now_;
        _distribute();
        emit Distributed(++_summary.revision, now_, distributionHash);
    }

    function _recordHeartbeat(uint256 originChainId, bytes32 originTxHash) private {
        uint64 now_ = uint64(block.timestamp);
        uint64 revision = ++_summary.revision;
        if (_summary.status == Status.Triggered) emit ClaimCancelled(revision, now_);
        _summary.status = Status.Active;
        _summary.claimReason = ClaimReason.None;
        _summary.lastHeartbeat = now_;
        _summary.triggeredAt = 0;
        _summary.reviewEndsAt = 0;
        _summary.witnessCount = 0;
        _confirmedWitnesses = 0;
        emit Heartbeat(revision, now_, deadline(), originChainId, originTxHash);
    }

    function _openClaim(ClaimReason reason) private {
        uint64 now_ = uint64(block.timestamp);
        _summary.status = Status.Triggered;
        _summary.claimReason = reason;
        _summary.triggeredAt = now_;
        uint64 reviewEndsAt = _endTime(now_, reviewPeriod);
        _summary.reviewEndsAt = reviewEndsAt;
        emit ClaimOpened(++_summary.revision, now_, reviewEndsAt, reason);
    }

    function _acceptsDeposits() internal view override returns (bool) {
        return _summary.status == Status.Active || _summary.status == Status.Triggered;
    }

    /// @dev An owner deposit works like a check-in, including stopping a claim under review.
    function _onOwnerActivity() internal override {
        Status current = _summary.status;
        if (current == Status.Active || (current == Status.Triggered && block.timestamp < _summary.reviewEndsAt)) {
            _recordHeartbeat(0, bytes32(0));
        }
    }

    function _endTime(uint64 start, uint64 period) private pure returns (uint64) {
        uint256 end = uint256(start) + period;
        return end > type(uint64).max ? type(uint64).max : uint64(end);
    }
}
