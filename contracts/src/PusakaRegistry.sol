// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Network} from "./Network.sol";
import {PusakaPlan} from "./PusakaPlan.sol";
import {SharesLib} from "./SharesLib.sol";

contract PusakaRegistry {
    uint64 public constant MIN_INACTIVITY_PERIOD = 60 seconds;
    uint64 public constant MIN_REVIEW_PERIOD = 60 seconds;

    address public immutable reactiveSender;

    address[3] private _baseTokens;
    address[3] private _unichainTokens;
    mapping(bytes32 planId => address) public plans;
    mapping(address owner => address) public latestPlan;

    event PlanRegistered(
        address indexed plan,
        address indexed owner,
        bytes32 indexed planId,
        uint64 inactivityPeriod,
        uint64 reviewPeriod,
        uint64 deadline,
        address satellite,
        bytes32 distributionHash,
        address[3] baseTokens,
        address[3] unichainTokens
    );

    error ActivePlanExists();
    error PlanIdUsed();
    error InvalidReactiveSender();
    error InvalidPeriods();

    constructor(address reactiveSender_, address[3] memory baseTokens, address[3] memory unichainTokens) {
        if (reactiveSender_ == address(0)) revert InvalidReactiveSender();
        Network.validateAllowlist(baseTokens);
        Network.validateAllowlist(unichainTokens);
        reactiveSender = reactiveSender_;
        _baseTokens = baseTokens;
        _unichainTokens = unichainTokens;
    }

    function createPlan(PusakaPlan.Config calldata config, bytes32 salt, address satellite)
        external
        payable
        returns (PusakaPlan plan)
    {
        if (config.inactivityPeriod < MIN_INACTIVITY_PERIOD || config.reviewPeriod < MIN_REVIEW_PERIOD) {
            revert InvalidPeriods();
        }
        address previous = latestPlan[msg.sender];
        if (previous != address(0)) {
            PusakaPlan.Status current = PusakaPlan(payable(previous)).status();
            if (current == PusakaPlan.Status.Active || current == PusakaPlan.Status.Triggered) {
                revert ActivePlanExists();
            }
        }
        bytes32 id = Network.planId(msg.sender, salt);
        if (plans[id] != address(0)) revert PlanIdUsed();

        Network.validateAssets(_baseTokens, config.tokens);
        (SharesLib.Distribution memory split,) = SharesLib.resolve(config.shares);
        plan = new PusakaPlan{value: msg.value}(msg.sender, reactiveSender, id, satellite, config, split);
        plans[id] = address(plan);
        latestPlan[msg.sender] = address(plan);
        emit PlanRegistered(
            address(plan),
            msg.sender,
            id,
            config.inactivityPeriod,
            config.reviewPeriod,
            plan.deadline(),
            satellite,
            plan.distributionHash(),
            _baseTokens,
            _unichainTokens
        );
    }

    function proofTokens(uint256 chainId) external view returns (address[3] memory tokens) {
        if (chainId == Network.BASE) return _baseTokens;
        if (chainId == Network.UNICHAIN) return _unichainTokens;
    }

    function previewDistribution(SharesLib.Config calldata shares)
        external
        pure
        returns (
            SharesLib.Distribution memory split,
            uint256[] memory heirSharesWad,
            uint8 faraidFlags,
            bytes32 distributionHash
        )
    {
        (split, faraidFlags) = SharesLib.resolve(shares);
        heirSharesWad = SharesLib.wadShares(split);
        distributionHash = SharesLib.commitment(split);
    }
}
