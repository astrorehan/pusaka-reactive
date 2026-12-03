// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {CallbackVault} from "./CallbackVault.sol";
import {Network} from "./Network.sol";

interface IVaultSource {
    /// @dev ABI-encoded `CallbackVault.Params` for the vault being created.
    function pendingVault() external view returns (bytes memory);
}

/// @notice The plan's vault on Unichain. `SatelliteFactory` creates it with CREATE2, so Base knows its address
/// before it exists; the constructor reads its parameters back from the factory to keep the init code fixed.
contract SatelliteVault is CallbackVault {
    enum Status {
        Pending,
        Distributed,
        Released
    }

    Status public status;
    mapping(uint64 nonce => bool) public withdrawalProcessed;

    event SatelliteDistributed(bytes32 indexed planId, bytes32 indexed distributionHash, uint64 at);
    event SatelliteReleased(bytes32 indexed planId);
    event SatelliteWithdrawal(uint64 indexed nonce, address indexed token, uint256 amount);
    /// @notice Owner activity on this chain. Reactive relays it to the home plan as proof of life.
    event OwnerActive(bytes32 indexed planId, uint64 at);

    constructor() payable CallbackVault(Network.UNICHAIN_PROXY, _pendingParams()) {}

    function payout(address reactive, bytes32 homePlanId, bytes32 homeDistributionHash)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive)
        nonReentrant
    {
        if (!_acceptsDeposits() || homePlanId != planId || homeDistributionHash != distributionHash) return;
        status = Status.Distributed;
        _distribute();
        emit SatelliteDistributed(planId, distributionHash, uint64(block.timestamp));
    }

    function release(address reactive, bytes32 homePlanId, bytes32 homeDistributionHash)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive)
    {
        if (!_acceptsDeposits() || homePlanId != planId || homeDistributionHash != distributionHash) return;
        status = Status.Released;
        emit SatelliteReleased(planId);
    }

    function withdrawFromHome(
        address reactive,
        bytes32 homePlanId,
        bytes32 homeDistributionHash,
        uint64 nonce,
        address token,
        uint256 amount
    ) external onlyServiceProvider onlyCallbackSender(reactive) nonReentrant {
        if (!_acceptsDeposits() || homePlanId != planId || homeDistributionHash != distributionHash) {
            return;
        }
        if (nonce == 0 || withdrawalProcessed[nonce] || !_supports(token)) return;
        withdrawalProcessed[nonce] = true;
        _send(token, payable(owner), amount);
        emit SatelliteWithdrawal(nonce, token, amount);
    }

    /// @notice Checks in from this chain. Reactive restarts the waiting period on the home plan.
    function checkIn() external onlyOwner {
        if (!_acceptsDeposits()) revert VaultClosed();
        _onOwnerActivity();
    }

    /// @notice After the home plan is cancelled, the released vault can be withdrawn locally.
    function withdraw(address token, uint256 amount) external onlyOwner nonReentrant {
        if (status != Status.Released) revert VaultClosed();
        if (!_supports(token)) revert AssetNotAllowed();
        _send(token, payable(owner), amount);
    }

    function _pendingParams() private view returns (Params memory) {
        return abi.decode(IVaultSource(msg.sender).pendingVault(), (Params));
    }

    function _acceptsDeposits() internal view override returns (bool) {
        return status == Status.Pending;
    }

    function _onOwnerActivity() internal override {
        emit OwnerActive(planId, uint64(block.timestamp));
    }
}
