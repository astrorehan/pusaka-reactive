// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Script, console2} from "forge-std/Script.sol";
import {Network} from "../src/Network.sol";
import {PusakaReactive} from "../src/PusakaReactive.sol";
import {PusakaRegistry} from "../src/PusakaRegistry.sol";
import {SatelliteFactory} from "../src/SatelliteFactory.sol";

abstract contract PusakaDeployScript is Script {
    address private constant WETH = 0x4200000000000000000000000000000000000006;

    error WrongChain(uint256 expected, uint256 actual);
    error TooManyProofTokens();

    function _keyFor(uint256 chainId) internal view returns (uint256) {
        if (block.chainid != chainId) revert WrongChain(chainId, block.chainid);
        return vm.envUint("DEPLOYER_PRIVATE_KEY");
    }

    function _tokens(string memory name) internal view returns (address[3] memory values) {
        address[] memory defaults = new address[](1);
        defaults[0] = WETH;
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
        address[3] memory baseTokens = _tokens("BASE_PROOF_TOKENS");
        address[3] memory uniTokens = _tokens("UNICHAIN_PROOF_TOKENS");
        vm.broadcast(key);
        registry = new PusakaRegistry(reactive, baseTokens, uniTokens);
        console2.log("PusakaRegistry", address(registry));
        console2.log("Base Sepolia callback proxy", Network.BASE_PROXY);
    }
}

contract DeployUnichain is PusakaDeployScript {
    function run() external returns (SatelliteFactory factory) {
        uint256 key = _keyFor(Network.UNICHAIN);
        address reactive = vm.envAddress("REACTIVE_ADDRESS");
        address[3] memory uniTokens = _tokens("UNICHAIN_PROOF_TOKENS");
        vm.broadcast(key);
        factory = new SatelliteFactory(reactive, uniTokens);
        console2.log("SatelliteFactory", address(factory));
        console2.log("Unichain Sepolia callback proxy", Network.UNICHAIN_PROXY);
    }
}

contract BindBaseRegistry is PusakaDeployScript {
    function run() external {
        uint256 key = _keyFor(Network.LASNA);
        address reactive = vm.envAddress("REACTIVE_ADDRESS");
        address registry = vm.envAddress("REGISTRY_ADDRESS");
        vm.broadcast(key);
        PusakaReactive(payable(reactive)).bindRegistry(registry);
        console2.log("PusakaReactive", reactive);
        console2.log("Bound PusakaRegistry", registry);
    }
}
