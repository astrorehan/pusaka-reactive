// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Network} from "./Network.sol";
import {SatelliteVault} from "./SatelliteVault.sol";
import {SharesLib} from "./SharesLib.sol";

contract SatelliteFactory {
    address public immutable reactiveSender;
    address[3] private _proofTokens;
    mapping(bytes32 planId => address) public vaults;

    event VaultCreated(
        address indexed vault, address indexed owner, bytes32 indexed planId, bytes32 distributionHash
    );

    error VaultIdUsed();
    error InvalidReactiveSender();

    constructor(address reactiveSender_, address[3] memory unichainTokens) {
        if (reactiveSender_ == address(0)) revert InvalidReactiveSender();
        Network.validateAllowlist(unichainTokens);
        reactiveSender = reactiveSender_;
        _proofTokens = unichainTokens;
    }

    function createVault(bytes32 salt, SharesLib.Config calldata shares, address[] calldata tokens)
        external
        payable
        returns (SatelliteVault vault)
    {
        bytes32 id = Network.planId(msg.sender, salt);
        if (vaults[id] != address(0)) revert VaultIdUsed();
        Network.validateAssets(_proofTokens, tokens);
        (SharesLib.Distribution memory split,) = SharesLib.resolve(shares);
        vault = new SatelliteVault{value: msg.value}(msg.sender, reactiveSender, id, split, tokens);
        vaults[id] = address(vault);
        emit VaultCreated(address(vault), msg.sender, id, vault.distributionHash());
    }

    function proofTokens() external view returns (address[3] memory) {
        return _proofTokens;
    }
}
