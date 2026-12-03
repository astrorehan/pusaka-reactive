// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Network} from "./Network.sol";
import {PlanDeployer} from "./PlanDeployer.sol";
import {PusakaPlan} from "./PusakaPlan.sol";
import {SharesLib} from "./SharesLib.sol";

contract PusakaRegistry {
    uint64 public constant MIN_INACTIVITY_PERIOD = 60 seconds;
    uint64 public constant MIN_REVIEW_PERIOD = 60 seconds;

    address public immutable reactiveSender;
    PlanDeployer public immutable deployer;
    /// @notice `SatelliteFactory` on Unichain and the hash of its vault init code, used to predict vault addresses.
    address public immutable satelliteFactory;
    bytes32 public immutable satelliteInitCodeHash;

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

    /// @notice Asks Reactive to create the plan's Unichain vault with the same split. `satellite` in
    /// `PlanRegistered` is the address it will have.
    event SatelliteRequested(
        bytes32 indexed planId, address owner, SharesLib.Distribution split, address[] unichainTokens
    );

    /// @notice Lets heirs and the bequest recipient find the plans that pay them.
    event HeirListed(address indexed plan, address indexed recipient);
    /// @notice Lets trusted contacts find the plans they watch over.
    event ContactListed(address indexed plan, address indexed contact);

    error ActivePlanExists();
    error PlanIdUsed();
    error InvalidReactiveSender();
    error InvalidPeriods();
    error InvalidFunding();

    constructor(
        address reactiveSender_,
        PlanDeployer deployer_,
        address satelliteFactory_,
        bytes32 satelliteInitCodeHash_,
        address[3] memory baseTokens,
        address[3] memory unichainTokens
    ) {
        if (
            reactiveSender_ == address(0) || address(deployer_) == address(0) || satelliteFactory_ == address(0)
                || satelliteInitCodeHash_ == bytes32(0)
        ) {
            revert InvalidReactiveSender();
        }
        deployer = deployer_;
        satelliteFactory = satelliteFactory_;
        satelliteInitCodeHash = satelliteInitCodeHash_;
        Network.validateAllowlist(baseTokens);
        Network.validateAllowlist(unichainTokens);
        reactiveSender = reactiveSender_;
        _baseTokens = baseTokens;
        _unichainTokens = unichainTokens;
    }

    /// @notice Registers a plan. `msg.value` funds the estate, except `feeReserve`, which goes to the plan's
    /// callback fee reserve so one transaction leaves the plan ready to run. With `withSatellite`, Reactive also
    /// creates the plan's Unichain vault for `satelliteTokens`; its address is fixed here, before it exists.
    function createPlan(
        PusakaPlan.Config calldata config,
        bytes32 salt,
        bool withSatellite,
        address[] calldata satelliteTokens,
        uint256 feeReserve
    ) external payable returns (PusakaPlan plan) {
        if (feeReserve > msg.value) revert InvalidFunding();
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
        address satellite;
        if (withSatellite) {
            Network.validateListed(_unichainTokens, satelliteTokens);
            satellite = satelliteAddress(id, SharesLib.commitment(split), satelliteTokens);
        } else if (satelliteTokens.length != 0) {
            revert Network.InvalidTokens();
        }
        plan = deployer.deploy{value: msg.value - feeReserve}(msg.sender, reactiveSender, id, satellite, config, split);
        if (feeReserve != 0) plan.fundCallbacks{value: feeReserve}();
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
        if (withSatellite) emit SatelliteRequested(id, msg.sender, split, satelliteTokens);
        for (uint256 i; i < split.heirs.length; ++i) {
            emit HeirListed(address(plan), split.heirs[i]);
        }
        if (split.bequest.recipient != address(0)) emit HeirListed(address(plan), split.bequest.recipient);
        for (uint256 i; i < config.witnesses.length; ++i) {
            emit ContactListed(address(plan), config.witnesses[i]);
        }
    }

    /// @notice Address of the Unichain vault for a plan, whether or not it has been created yet.
    function satelliteAddress(bytes32 planId, bytes32 distributionHash, address[] memory unichainTokens)
        public
        view
        returns (address)
    {
        return Network.create2Address(
            satelliteFactory, Network.satelliteSalt(planId, distributionHash, unichainTokens), satelliteInitCodeHash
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
