// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Script, console2} from "forge-std/Script.sol";
import {Network} from "../src/Network.sol";
import {PlanDeployer} from "../src/PlanDeployer.sol";
import {PusakaReactive} from "../src/PusakaReactive.sol";
import {PusakaRegistry} from "../src/PusakaRegistry.sol";
import {SatelliteFactory} from "../src/SatelliteFactory.sol";
import {SatelliteVault} from "../src/SatelliteVault.sol";

abstract contract PusakaDeployScript is Script {
    address private constant WETH = 0x4200000000000000000000000000000000000006;
    address private constant BASE_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;
    address private constant UNICHAIN_USDC = 0x31d0220469e10c4E71834a79b1f276d740d3768F;

    error WrongChain(uint256 expected, uint256 actual);
    error TooManyProofTokens();

    function _keyFor(uint256 chainId) internal view returns (uint256) {
        if (block.chainid != chainId) revert WrongChain(chainId, block.chainid);
        return vm.envUint("DEPLOYER_PRIVATE_KEY");
    }

    /// @dev WETH and USDC count as proof of life and can be part of the estate on each chain.
    function _tokens(string memory name) internal view returns (address[3] memory values) {
        bool base = keccak256(bytes(name)) == keccak256("BASE_PROOF_TOKENS");
        address[] memory defaults = new address[](2);
        defaults[0] = WETH;
        defaults[1] = base ? BASE_USDC : UNICHAIN_USDC;
        address[] memory configured = vm.envOr(name, ",", defaults);
        if (configured.length > values.length) revert TooManyProofTokens();
        for (uint256 i; i < configured.length; ++i) {
            values[i] = configured[i];
        }
    }
}

contract DeployLasna is PusakaDeployScript {
    function run() external returns (PusakaReactive reactive) {
        uint256 key = _keyFor(Network.LASNA);
        uint256 endowment = vm.envOr("LASNA_ENDOWMENT", uint256(0.3 ether));
        vm.broadcast(key);
        reactive = new PusakaReactive{value: endowment}();
        console2.log("PusakaReactive", address(reactive));
        console2.log("Reactive owner", vm.addr(key));
        console2.log("Lasna system contract", address(reactive._SERVICE_PROVIDER()));
    }
}

contract DeployBase is PusakaDeployScript {
    function run() external returns (PusakaRegistry registry) {
        uint256 key = _keyFor(Network.BASE);
        address reactive = vm.envAddress("REACTIVE_ADDRESS");
        address factory = vm.envAddress("SATELLITE_FACTORY_ADDRESS");
        // Same compiler output as the Unichain deployment, so it matches `SatelliteFactory.vaultInitCodeHash()`.
        bytes32 initCodeHash = keccak256(type(SatelliteVault).creationCode);
        address[3] memory baseTokens = _tokens("BASE_PROOF_TOKENS");
        address[3] memory uniTokens = _tokens("UNICHAIN_PROOF_TOKENS");
        vm.startBroadcast(key);
        PlanDeployer deployer = new PlanDeployer();
        registry = new PusakaRegistry(reactive, deployer, factory, initCodeHash, baseTokens, uniTokens);
        vm.stopBroadcast();
        console2.log("Satellite init code hash");
        console2.logBytes32(initCodeHash);
        console2.log("PlanDeployer", address(deployer));
        console2.log("PusakaRegistry", address(registry));
        console2.log("Base Sepolia callback proxy", Network.BASE_PROXY);
    }
}

contract DeployUnichain is PusakaDeployScript {
    function run() external returns (SatelliteFactory factory) {
        uint256 key = _keyFor(Network.UNICHAIN);
        address reactive = vm.envAddress("REACTIVE_ADDRESS");
        address[3] memory uniTokens = _tokens("UNICHAIN_PROOF_TOKENS");
        // Pays Reactive's fees for the vaults it creates (about 0.000012 ETH each on Unichain Sepolia).
        uint256 feeReserve = vm.envOr("FACTORY_FEE_RESERVE", uint256(0.002 ether));
        vm.startBroadcast(key);
        factory = new SatelliteFactory(reactive, uniTokens);
        if (feeReserve != 0) factory.fundCallbacks{value: feeReserve}();
        vm.stopBroadcast();
        console2.log("SatelliteFactory", address(factory));
        console2.log("Satellite init code hash");
        console2.logBytes32(factory.vaultInitCodeHash());
        console2.log("Unichain Sepolia callback proxy", Network.UNICHAIN_PROXY);
    }
}

contract BindBaseRegistry is PusakaDeployScript {
    function run() external {
        uint256 key = _keyFor(Network.LASNA);
        address reactive = vm.envAddress("REACTIVE_ADDRESS");
        address registry = vm.envAddress("REGISTRY_ADDRESS");
        address factory = vm.envAddress("SATELLITE_FACTORY_ADDRESS");
        vm.broadcast(key);
        PusakaReactive(payable(reactive)).bindRegistry(registry, factory);
        console2.log("PusakaReactive", reactive);
        console2.log("Bound PusakaRegistry", registry);
        console2.log("Bound SatelliteFactory", factory);
    }
}
