// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {PusakaPlan} from "./PusakaPlan.sol";
import {SharesLib} from "./SharesLib.sol";

/// @notice Holds the plan bytecode so the registry stays under the contract size limit.
/// @dev Plans deployed here directly are not registered: the app and Reactive only follow `PusakaRegistry`.
contract PlanDeployer {
    function deploy(
        address owner,
        address reactiveSender,
        bytes32 planId,
        address satellite,
        PusakaPlan.Config calldata config,
        SharesLib.Distribution calldata split
    ) external payable returns (PusakaPlan) {
        return new PusakaPlan{value: msg.value}(owner, reactiveSender, planId, satellite, config, split);
    }
}
