// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {AbstractCallback} from "@reactive/base/AbstractCallback.sol";
import {IPayable} from "@reactive/interfaces/IPayable.sol";
import {CallbackVault} from "./CallbackVault.sol";
import {Network} from "./Network.sol";
import {SatelliteVault} from "./SatelliteVault.sol";
import {SharesLib} from "./SharesLib.sol";

interface ISatelliteReserves {
    function depositTo(address recipient) external payable;
}

/// @notice Creates Unichain vaults at addresses Base can compute in advance. Reactive normally creates the vault
/// from the plan registered on Base; the owner can also create the same vault directly.
contract SatelliteFactory is AbstractCallback {
    /// @dev Transient slot holding the parameters of the vault under construction.
    bytes32 private constant PENDING_SLOT = keccak256("pusaka.satellite.pending");

    address public immutable reactiveSender;
    bytes32 public immutable vaultInitCodeHash;
    address[3] private _proofTokens;
    mapping(bytes32 planId => address) public vaults;

    event VaultCreated(address indexed vault, address indexed owner, bytes32 indexed planId, bytes32 distributionHash);

    error VaultIdUsed();
    error InvalidReactiveSender();
    error InvalidFunding();

    constructor(address reactiveSender_, address[3] memory unichainTokens)
        AbstractCallback(IPayable(payable(Network.UNICHAIN_PROXY)), reactiveSender_)
    {
        if (reactiveSender_ == address(0)) revert InvalidReactiveSender();
        Network.validateAllowlist(unichainTokens);
        reactiveSender = reactiveSender_;
        vaultInitCodeHash = keccak256(type(SatelliteVault).creationCode);
        _proofTokens = unichainTokens;
    }

    /// @notice Creates the vault directly. Reactive does this automatically for plans that ask for a Unichain
    /// vault; calling it with the plan's salt, split and tokens yields the same address, so it also works as a
    /// manual fallback. `msg.value` funds the estate, except `feeReserve`, which funds the vault's callback fees.
    function createVault(bytes32 salt, SharesLib.Config calldata shares, address[] calldata tokens, uint256 feeReserve)
        external
        payable
        returns (SatelliteVault vault)
    {
        if (feeReserve > msg.value) revert InvalidFunding();
        bytes32 id = Network.planId(msg.sender, salt);
        if (vaults[id] != address(0)) revert VaultIdUsed();
        (SharesLib.Distribution memory split,) = SharesLib.resolve(shares);
        vault = _create(msg.sender, id, split, tokens, msg.value - feeReserve);
        if (feeReserve != 0) vault.fundCallbacks{value: feeReserve}();
    }

    /// @notice Reactive callback: creates the vault a plan on Base asked for, with the split committed there.
    /// @param request `abi.encode(owner, split, tokens)` exactly as `PusakaRegistry.SatelliteRequested` logged it.
    function deployFor(address reactive, bytes32 planId, bytes calldata request)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive)
    {
        (address owner, SharesLib.Distribution memory split, address[] memory tokens) =
            abi.decode(request, (address, SharesLib.Distribution, address[]));
        // The owner may already have created the identical vault by hand.
        if (vaultAddress(planId, SharesLib.commitment(split), tokens).code.length != 0) return;
        _create(owner, planId, split, tokens, 0);
    }

    /// @notice Pre-funds the fees Reactive charges this factory for creating vaults.
    function fundCallbacks() external payable {
        ISatelliteReserves(address(_SERVICE_PROVIDER)).depositTo{value: msg.value}(address(this));
    }

    function coverDebt() external {
        _coverDebt();
    }

    /// @notice Parameters of the vault being constructed, read back by its constructor.
    function pendingVault() external view returns (bytes memory data) {
        bytes32 slot = PENDING_SLOT;
        assembly ("memory-safe") {
            let length := tload(slot)
            data := mload(0x40)
            mstore(data, length)
            let words := div(add(length, 31), 32)
            for { let i := 0 } lt(i, words) { i := add(i, 1) } {
                mstore(add(add(data, 32), mul(i, 32)), tload(add(slot, add(i, 1))))
            }
            mstore(0x40, add(add(data, 32), mul(words, 32)))
        }
    }

    function vaultAddress(bytes32 planId, bytes32 distributionHash, address[] memory tokens)
        public
        view
        returns (address)
    {
        return Network.create2Address(
            address(this), Network.satelliteSalt(planId, distributionHash, tokens), vaultInitCodeHash
        );
    }

    function proofTokens() external view returns (address[3] memory) {
        return _proofTokens;
    }

    function _create(
        address owner,
        bytes32 id,
        SharesLib.Distribution memory split,
        address[] memory tokens,
        uint256 value
    ) private returns (SatelliteVault vault) {
        Network.validateAssets(_proofTokens, tokens);
        bytes32 hash = SharesLib.commitment(split);
        _stash(abi.encode(CallbackVault.Params(owner, reactiveSender, id, split, tokens)));
        vault = new SatelliteVault{value: value, salt: Network.satelliteSalt(id, hash, tokens)}();
        _stash("");
        vaults[id] = address(vault);
        emit VaultCreated(address(vault), owner, id, hash);
    }

    function _stash(bytes memory data) private {
        bytes32 slot = PENDING_SLOT;
        assembly ("memory-safe") {
            let length := mload(data)
            tstore(slot, length)
            let words := div(add(length, 31), 32)
            for { let i := 0 } lt(i, words) { i := add(i, 1) } {
                tstore(add(slot, add(i, 1)), mload(add(add(data, 32), mul(i, 32))))
            }
        }
    }
}
