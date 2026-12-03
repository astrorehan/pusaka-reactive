// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

library Network {
    uint256 internal constant BASE = 84532;
    uint256 internal constant UNICHAIN = 1301;
    uint256 internal constant LASNA = 5318007;

    address internal constant BASE_PROXY = 0x476F44b11F5C942c58f4c8E3d0300E5710743585;
    address internal constant UNICHAIN_PROXY = 0x775c9B990ADe401060B78D0e98684eEf8d2466C1;
    address internal constant CRON_EMITTER = 0x0000000000000000000000000000000000fffFfF;

    uint256 internal constant CRON_FAST = uint256(keccak256("Cron100(uint256)"));
    uint256 internal constant CRON_SLOW = uint256(keccak256("Cron1000(uint256)"));
    uint256 internal constant CRON_IDLE = uint256(keccak256("Cron10000(uint256)"));
    uint256 internal constant MAX_ASSET_TOKENS = 2;

    error InvalidTokens();

    function allowed(address[3] memory tokens, address token) internal pure returns (bool) {
        return token != address(0) && (token == tokens[0] || token == tokens[1] || token == tokens[2]);
    }

    function validateAllowlist(address[3] memory tokens) internal pure {
        for (uint256 i; i < tokens.length; ++i) {
            if (tokens[i] == address(0)) continue;
            for (uint256 j; j < i; ++j) {
                if (tokens[i] == tokens[j]) revert InvalidTokens();
            }
        }
    }

    function validateAssets(address[3] memory allowlist, address[] memory assets) internal view {
        validateListed(allowlist, assets);
        for (uint256 i; i < assets.length; ++i) {
            if (assets[i].code.length == 0) revert InvalidTokens();
        }
    }

    /// @dev Allowlist checks only, for tokens that live on another chain.
    function validateListed(address[3] memory allowlist, address[] memory assets) internal pure {
        if (assets.length > MAX_ASSET_TOKENS) revert InvalidTokens();
        for (uint256 i; i < assets.length; ++i) {
            address token = assets[i];
            if (!allowed(allowlist, token)) revert InvalidTokens();
            for (uint256 j; j < i; ++j) {
                if (token == assets[j]) revert InvalidTokens();
            }
        }
    }

    function planId(address owner, bytes32 salt) internal pure returns (bytes32) {
        return keccak256(abi.encode(owner, salt));
    }

    /// @dev The vault's CREATE2 salt binds the plan, its split and its tokens, so a vault at the expected address
    /// always pays out the split committed on Base.
    function satelliteSalt(bytes32 planId_, bytes32 distributionHash, address[] memory tokens)
        internal
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(planId_, distributionHash, tokens));
    }

    function create2Address(address deployer, bytes32 salt, bytes32 initCodeHash) internal pure returns (address) {
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), deployer, salt, initCodeHash)))));
    }
}
