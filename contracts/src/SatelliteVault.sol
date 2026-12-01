// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {CallbackVault} from "./CallbackVault.sol";
import {SharesLib} from "./SharesLib.sol";
import {Network} from "./Network.sol";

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

    constructor(
        address owner_,
        address reactiveSender,
        bytes32 planId_,
        SharesLib.Distribution memory split,
        address[] memory tokens
    ) payable CallbackVault(Network.UNICHAIN_PROXY, reactiveSender, owner_, planId_, split, tokens) {}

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

    /// @notice After the home plan is cancelled, the released vault can be withdrawn locally.
    function withdraw(address token, uint256 amount) external onlyOwner nonReentrant {
        if (status != Status.Released) revert VaultClosed();
        if (!_supports(token)) revert AssetNotAllowed();
        _send(token, payable(owner), amount);
    }

    function _acceptsDeposits() internal view override returns (bool) {
        return status == Status.Pending;
    }
}
