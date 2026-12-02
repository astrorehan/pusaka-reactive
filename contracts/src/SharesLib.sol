// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {FaraidLib} from "@faraid/FaraidLib.sol";
import {EstateLib} from "@faraid/EstateLib.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

library SharesLib {
    enum Strategy {
        Equal,
        Custom,
        Faraid
    }

    struct Heir {
        address account;
        uint256 share;
        FaraidLib.Relation relation;
    }

    struct Bequest {
        address recipient;
        uint256 share;
    }

    struct FaraidOptions {
        bool deceasedMale;
        uint8 siblings;
        bool otherRelatives;
        bool raddToSpouse;
    }

    struct Config {
        Strategy strategy;
        Heir[] heirs;
        Bequest bequest;
        FaraidOptions faraid;
    }

    struct Distribution {
        address[] heirs;
        uint256[] weights;
        uint256 scale;
        Bequest bequest;
    }

    uint256 internal constant WAD = 1e18;
    uint256 internal constant MIN_SHARE = 1e14;
    uint256 internal constant MAX_BEQUEST_SHARE = WAD / 3;
    uint256 internal constant MAX_HEIRS = 12;

    error InvalidHeirs();
    error InvalidShares();
    error InvalidBequest();
    error DustShare(address recipient);

    function resolve(Config memory config) internal pure returns (Distribution memory split, uint8 flags) {
        uint256 count = config.heirs.length;
        if (count > MAX_HEIRS) revert InvalidHeirs();
        split.heirs = new address[](count);
        split.weights = new uint256[](count);
        split.scale = WAD;
        split.bequest = config.bequest;

        if (config.bequest.recipient == address(0)) {
            if (config.bequest.share != 0) revert InvalidBequest();
        } else if (config.bequest.share < MIN_SHARE || config.bequest.share >= WAD) {
            revert InvalidBequest();
        }

        for (uint256 i; i < count; ++i) {
            address heir = config.heirs[i].account;
            if (heir == address(0) || heir == config.bequest.recipient) revert InvalidHeirs();
            for (uint256 j; j < i; ++j) {
                if (heir == split.heirs[j]) revert InvalidHeirs();
            }
            split.heirs[i] = heir;
        }

        if (config.strategy == Strategy.Faraid) {
            (split.weights, split.scale, flags) = _faraidWeights(config);
        } else {
            if (config.bequest.share > MAX_BEQUEST_SHARE) revert InvalidBequest();
            if (count == 0) revert InvalidHeirs();
            if (config.strategy == Strategy.Equal) {
                split.scale = count;
                for (uint256 i; i < count; ++i) {
                    split.weights[i] = 1;
                }
            } else {
                uint256 total = 0;
                for (uint256 i; i < count; ++i) {
                    uint256 share = config.heirs[i].share;
                    if (share > WAD) revert InvalidShares();
                    split.weights[i] = share;
                    total += share;
                }
                if (total != WAD) revert InvalidShares();
            }
        }

        uint256 heirPool = WAD - config.bequest.share;
        for (uint256 i; i < count; ++i) {
            if (Math.mulDiv(heirPool, split.weights[i], split.scale) < MIN_SHARE) {
                revert DustShare(split.heirs[i]);
            }
        }
    }

    /// @notice Heir shares of the remainder after the bequest, expressed in WAD.
    function wadShares(Distribution memory split) internal pure returns (uint256[] memory shares) {
        uint256 count = split.heirs.length;
        shares = new uint256[](count);
        uint256 remaining = WAD;
        for (uint256 i; i + 1 < count; ++i) {
            shares[i] = Math.mulDiv(WAD, split.weights[i], split.scale);
            remaining -= shares[i];
        }
        shares[count - 1] = remaining;
    }

    function commitment(Distribution memory split) internal pure returns (bytes32) {
        return keccak256(abi.encode(split));
    }

    /// @notice Pays the bequest first and assigns all unit rounding to the last heir.
    function amounts(Distribution memory split, uint256 balance)
        internal
        pure
        returns (uint256 bequestAmount, uint256[] memory heirAmounts)
    {
        uint256 count = split.heirs.length;
        FaraidLib.Frac[] memory heirs = new FaraidLib.Frac[](count);
        // EstateLib assigns residual units to index zero.
        heirs[0] = FaraidLib.Frac(split.weights[count - 1], split.scale);
        for (uint256 i = 1; i < count; ++i) {
            heirs[i] = FaraidLib.Frac(split.weights[i - 1], split.scale);
        }
        EstateLib.Plan memory plan = EstateLib.plan(balance, FaraidLib.zero(), _bequest(split.bequest), heirs);
        heirAmounts = new uint256[](count);
        for (uint256 i; i + 1 < count; ++i) {
            heirAmounts[i] = plan.heirAmounts[i + 1];
        }
        heirAmounts[count - 1] = plan.heirAmounts[0];
        if (plan.bequestAmounts.length != 0) bequestAmount = plan.bequestAmounts[0];
    }

    function _bequest(Bequest memory bequest) private pure returns (FaraidLib.Frac[] memory values) {
        values = new FaraidLib.Frac[](bequest.recipient == address(0) ? 0 : 1);
        if (values.length != 0) values[0] = FaraidLib.Frac(bequest.share, WAD);
    }

    function _faraidWeights(Config memory config)
        private
        pure
        returns (uint256[] memory weights, uint256 scale, uint8 flags)
    {
        FaraidLib.Family memory family;
        family.deceasedMale = config.faraid.deceasedMale;
        family.siblings = config.faraid.siblings;
        family.otherRelatives = config.faraid.otherRelatives;

        uint256 count = config.heirs.length;
        for (uint256 i; i < count; ++i) {
            FaraidLib.Relation relation = config.heirs[i].relation;
            if (relation == FaraidLib.Relation.Husband) {
                ++family.husband;
            } else if (relation == FaraidLib.Relation.Wife) {
                ++family.wives;
            } else if (relation == FaraidLib.Relation.Son) {
                ++family.sons;
            } else if (relation == FaraidLib.Relation.Daughter) {
                ++family.daughters;
            } else if (relation == FaraidLib.Relation.Father) {
                if (family.father) revert InvalidHeirs();
                family.father = true;
            } else {
                if (family.mother) revert InvalidHeirs();
                family.mother = true;
            }
        }

        FaraidLib.Result memory result = FaraidLib.compute(family, config.faraid.raddToSpouse);
        EstateLib.validate(FaraidLib.zero(), _bequest(config.bequest), family);

        FaraidLib.Frac[6] memory byRelation =
            [result.husband, result.wifeEach, result.sonEach, result.daughterEach, result.father, result.mother];
        scale = 1;
        for (uint256 i; i < count; ++i) {
            uint256 denominator = byRelation[uint256(config.heirs[i].relation)].den;
            scale = scale / FaraidLib.gcd(scale, denominator) * denominator;
        }

        weights = new uint256[](count);
        for (uint256 i; i < count; ++i) {
            FaraidLib.Frac memory share = byRelation[uint256(config.heirs[i].relation)];
            weights[i] = share.num * (scale / share.den);
        }
        flags = result.flags;
    }
}
