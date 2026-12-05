// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Test} from "forge-std/Test.sol";
import {Vm} from "forge-std/Vm.sol";
import {IReactive} from "@reactive/interfaces/IReactive.sol";
import {AbstractCallback} from "@reactive/base/AbstractCallback.sol";
import {AbstractPayer} from "@reactive/base/AbstractPayer.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {FaraidLib} from "@faraid/FaraidLib.sol";
import {CallbackVault} from "../src/CallbackVault.sol";
import {Network} from "../src/Network.sol";
import {SharesLib} from "../src/SharesLib.sol";
import {PusakaPlan} from "../src/PusakaPlan.sol";
import {PusakaRegistry} from "../src/PusakaRegistry.sol";
import {PlanDeployer} from "../src/PlanDeployer.sol";
import {PusakaReactive} from "../src/PusakaReactive.sol";
import {SatelliteVault} from "../src/SatelliteVault.sol";
import {SatelliteFactory} from "../src/SatelliteFactory.sol";
import {MockSystem, MockCallbackProxy, MockToken} from "./ReactiveMocks.sol";

contract RefusingHeir {
    receive() external payable {
        revert();
    }

    function recover(CallbackVault vault, address payable recipient) external {
        vault.withdrawDeferred(address(0), recipient);
    }
}

contract ReentrantHeir {
    receive() external payable {
        (bool finalized, bytes memory finalizeError) = msg.sender.call(abi.encodeCall(PusakaPlan.finalizePublic, ()));
        require(!finalized && bytes4(finalizeError) == ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        (bool triggered, bytes memory triggerError) = msg.sender.call(abi.encodeCall(PusakaPlan.triggerPublic, ()));
        require(!triggered && bytes4(triggerError) == ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }
}

contract ReactiveFlowTest is Test {
    struct Request {
        uint256 chainId;
        address recipient;
        uint64 gasLimit;
        bytes payload;
    }

    address private constant SYSTEM = 0x8888888888888888888888888888888888888888;
    uint256 private constant ANY = 0xa65f96fc951c35ead38878e0f0b7a3c744a6f5ccc1476b313353ce31712313ad;
    bytes32 private constant TRANSFER = keccak256("Transfer(address,address,uint256)");
    address private constant OWNER = address(0x1000);
    address private constant WITNESS_1 = address(0x1001);
    address private constant WITNESS_2 = address(0x1002);
    address private constant WITNESS_3 = address(0x1003);
    address private constant HEIR_1 = address(0x2000);
    address private constant HEIR_2 = address(0x2001);
    address private constant BEQUEST = address(0x2002);
    address private constant KEEPER = address(0x3000);
    bytes32 private constant SALT = keccak256("family plan");

    MockSystem private system;
    PusakaReactive private reactive;
    PusakaRegistry private registry;
    SatelliteFactory private satelliteFactory;
    MockToken private base;
    MockToken private uni;
    MockToken private secondBase;
    MockToken private unlisted;
    uint256 private originPosition;

    function setUp() public {
        vm.warp(1_000_000);
        vm.deal(OWNER, 10 ether);
        vm.deal(address(this), 10 ether);
        vm.etch(SYSTEM, address(new MockSystem()).code);
        bytes memory proxyCode = address(new MockCallbackProxy()).code;
        vm.etch(Network.BASE_PROXY, proxyCode);
        vm.etch(Network.UNICHAIN_PROXY, proxyCode);
        system = MockSystem(payable(SYSTEM));

        base = new MockToken();
        secondBase = new MockToken();
        uni = new MockToken();
        unlisted = new MockToken();
        address[3] memory baseTokens = [address(base), address(secondBase), address(new MockToken())];
        address[3] memory uniTokens = [address(uni), address(new MockToken()), address(new MockToken())];

        reactive = new PusakaReactive{value: 0.3 ether}();
        satelliteFactory = new SatelliteFactory(address(reactive), uniTokens);
        registry = new PusakaRegistry(
            address(reactive),
            new PlanDeployer(),
            address(satelliteFactory),
            satelliteFactory.vaultInitCodeHash(),
            baseTokens,
            uniTokens
        );
        reactive.bindRegistry(address(registry), address(satelliteFactory));
    }

    function test_FourLoopsDistributeEtherAndTokensAcrossChains() public {
        PusakaPlan.Config memory config = _config();
        SatelliteVault satellite = _satellite(config.shares, 2 ether + 23);
        PusakaPlan plan = _create(OWNER, config, address(satellite), 1 ether + 11);
        base.mint(address(plan), 101);
        uni.mint(address(satellite), 53);
        assertEq(plan.distributionHash(), satellite.distributionHash());
        assertEq(plan.planId(), satellite.planId());
        assertTrue(_subscribed(Network.BASE, address(registry), PusakaRegistry.PlanRegistered.selector, ANY));
        assertTrue(_subscribed(Network.BASE, address(base), TRANSFER, uint160(OWNER)));
        assertTrue(_subscribed(Network.UNICHAIN, address(uni), TRANSFER, uint160(OWNER)));
        assertFalse(_subscribed(Network.BASE, address(0), TRANSFER, uint160(OWNER)));
        assertEq(reactive.activeCron(), Network.CRON_FAST);

        uint64 previousDeadline = plan.deadline();
        vm.warp(block.timestamp + 30);
        IReactive.LogRecord memory log = _transfer(uni, Network.UNICHAIN, OWNER, address(0x2003), 5);
        Request memory heartbeat = _onlyRequest(_dispatch(log), address(plan), PusakaPlan.heartbeat.selector);
        Vm.Log[] memory homeEvents = _deliver(heartbeat);
        assertGt(plan.deadline(), previousDeadline);
        (,,, bytes32 proofHash) =
            abi.decode(_find(homeEvents, PusakaPlan.Heartbeat.selector).data, (uint64, uint64, uint256, bytes32));
        assertEq(proofHash, bytes32(log.txHash));
        _dispatch(_record(homeEvents, PusakaPlan.Heartbeat.selector, Network.BASE));

        vm.warp(plan.deadline() - 1);
        assertEq(_cron().length, 0);
        vm.warp(plan.deadline());
        Request memory trigger = _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
        _dispatch(_record(_deliver(trigger), PusakaPlan.ClaimOpened.selector, Network.BASE));
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Triggered));

        vm.warp(plan.summary().reviewEndsAt - 1);
        assertEq(_cron().length, 0);
        vm.warp(plan.summary().reviewEndsAt);
        Request memory finalize = _onlyRequest(_cron(), address(plan), PusakaPlan.finalize.selector);
        homeEvents = _deliver(finalize);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Distributed));
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Pending));
        _assertPaid(base, 20, 20, 61);
        uint256 homeBequest = uint256(1 ether + 11) / 5;
        uint256 homeHeir = (1 ether + 11 - homeBequest) / 4;
        assertEq(BEQUEST.balance, homeBequest);
        assertEq(HEIR_1.balance, homeHeir);
        assertEq(HEIR_2.balance, 1 ether + 11 - homeBequest - homeHeir);

        Request memory payout = _onlyRequest(
            _dispatch(_record(homeEvents, PusakaPlan.Distributed.selector, Network.BASE)),
            address(satellite),
            SatelliteVault.payout.selector
        );
        assertEq(payout.chainId, Network.UNICHAIN);
        _deliver(payout);
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Distributed));
        _assertPaid(uni, 10, 10, 33);
        uint256 uniBequest = uint256(2 ether + 23) / 5;
        uint256 uniHeir = (2 ether + 23 - uniBequest) / 4;
        assertEq(BEQUEST.balance, homeBequest + uniBequest);
        assertEq(HEIR_1.balance, homeHeir + uniHeir);
        assertEq(address(plan).balance + address(satellite).balance, 0);
        _deliver(finalize);
        _deliver(payout);
        _assertPaid(uni, 10, 10, 33);
        assertEq(reactive.activeCron(), 0);
        assertFalse(_subscribed(Network.UNICHAIN, address(uni), TRANSFER, uint160(OWNER)));
    }

    function test_IgnoresIncomingUnlistedZeroValueAndReplayedTransfers() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        vm.warp(block.timestamp + 30);
        assertEq(_dispatch(_transfer(base, Network.BASE, HEIR_1, OWNER, 1)).length, 0);
        assertEq(_dispatch(_transfer(unlisted, Network.BASE, OWNER, HEIR_1, 1)).length, 0);
        assertEq(_dispatch(_transfer(base, Network.UNICHAIN, OWNER, HEIR_1, 1)).length, 0);
        assertEq(_dispatch(_transfer(base, Network.BASE, OWNER, HEIR_1, 0)).length, 0);

        IReactive.LogRecord memory log = _transfer(base, Network.BASE, OWNER, HEIR_1, 1);
        assertEq(_dispatch(log).length, 1);
        vm.warp(block.timestamp + 5);
        assertEq(_dispatch(_transfer(base, Network.BASE, OWNER, HEIR_2, 1)).length, 0);
        uint64 due = plan.deadline();
        vm.warp(due);
        assertEq(_dispatch(log).length, 0);
        assertEq(_cron().length, 0, "the rate-limited outgoing proof still delays an inactivity claim");
        vm.warp(due + 35);
        _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
    }

    function test_WitnessClaimCanBeCancelledByOwnerAndConfirmationsReset() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        vm.expectRevert(PusakaPlan.NotWitness.selector);
        plan.confirmWitness();
        vm.prank(WITNESS_1);
        plan.confirmWitness();
        vm.prank(WITNESS_1);
        vm.expectRevert(PusakaPlan.AlreadyConfirmed.selector);
        plan.confirmWitness();
        vm.prank(WITNESS_2);
        plan.confirmWitness();
        assertEq(uint8(plan.summary().claimReason), uint8(PusakaPlan.ClaimReason.Witnesses));
        vm.warp(block.timestamp + 5);
        vm.recordLogs();
        vm.prank(OWNER);
        plan.checkIn();
        Vm.Log[] memory events = vm.getRecordedLogs();
        _find(events, PusakaPlan.ClaimCancelled.selector);
        _dispatch(_record(events, PusakaPlan.Heartbeat.selector, Network.BASE));
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Active));
        assertEq(plan.summary().witnessCount, 0);
        vm.prank(WITNESS_1);
        plan.confirmWitness();
        assertEq(plan.summary().witnessCount, 1);
    }

    function test_ProofDuringReviewBypassesPriorHeartbeatThrottleOnce() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        vm.warp(block.timestamp + 20);
        Request memory beforeClaim = _onlyRequest(
            _dispatch(_transfer(base, Network.BASE, OWNER, HEIR_2, 1)), address(plan), PusakaPlan.heartbeat.selector
        );
        _dispatch(_record(_deliver(beforeClaim), PusakaPlan.Heartbeat.selector, Network.BASE));
        vm.warp(block.timestamp + 1);
        vm.prank(WITNESS_1);
        plan.confirmWitness();
        vm.recordLogs();
        vm.prank(WITNESS_3);
        plan.confirmWitness();
        _dispatch(_record(vm.getRecordedLogs(), PusakaPlan.ClaimOpened.selector, Network.BASE));

        vm.warp(block.timestamp + 1);
        Request memory duringReview = _onlyRequest(
            _dispatch(_transfer(uni, Network.UNICHAIN, OWNER, HEIR_1, 1)), address(plan), PusakaPlan.heartbeat.selector
        );
        Vm.Log[] memory events = _deliver(duringReview);
        _find(events, PusakaPlan.ClaimCancelled.selector);
        _dispatch(_record(events, PusakaPlan.Heartbeat.selector, Network.BASE));
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Active));
    }

    function test_EarlyLateRepeatedAndWrongRevisionCallbacksAreNoOps() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 1 ether);
        uint64 originalRevision = plan.summary().revision;
        _asProxy(PusakaPlan.triggerByInactivity.selector, address(plan), originalRevision);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Active));

        vm.warp(plan.deadline());
        _asProxy(PusakaPlan.triggerByInactivity.selector, address(plan), originalRevision + 1);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Active));
        _asProxy(PusakaPlan.triggerByInactivity.selector, address(plan), originalRevision);
        _asProxy(PusakaPlan.triggerByInactivity.selector, address(plan), originalRevision);
        uint64 claimRevision = plan.summary().revision;
        assertEq(claimRevision, originalRevision + 1);
        _asProxy(PusakaPlan.finalize.selector, address(plan), claimRevision);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Triggered));

        vm.warp(plan.summary().reviewEndsAt);
        vm.prank(Network.BASE_PROXY);
        plan.heartbeat(address(reactive), uint64(block.timestamp - 1), Network.BASE, bytes32(uint256(1)));
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Triggered));
        _asProxy(PusakaPlan.finalize.selector, address(plan), claimRevision - 1);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Triggered));
        _asProxy(PusakaPlan.finalize.selector, address(plan), claimRevision);
        uint256 paid = HEIR_1.balance;
        _asProxy(PusakaPlan.finalize.selector, address(plan), claimRevision);
        assertEq(HEIR_1.balance, paid);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Distributed));
    }

    function test_PublicLifecycleMatchesCallbackTimingAndClosesLinkedPlan() public {
        PusakaPlan.Config memory config = _config();
        SatelliteVault satellite = _satellite(config.shares, 1 ether);
        PusakaPlan plan = _create(OWNER, config, address(satellite), 1 ether);
        uint64 deadline = plan.deadline();

        vm.warp(deadline - 1);
        vm.startPrank(KEEPER);
        plan.triggerPublic();
        plan.finalizePublic();
        vm.stopPrank();
        assertEq(plan.summary().revision, 1);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Active));

        vm.warp(deadline);
        vm.recordLogs();
        vm.startPrank(KEEPER);
        plan.triggerPublic();
        plan.triggerPublic();
        vm.stopPrank();
        IReactive.LogRecord memory opened = _record(vm.getRecordedLogs(), PusakaPlan.ClaimOpened.selector, Network.BASE);
        assertEq(opened.topic1, 2);
        (uint64 triggeredAt, uint64 reviewEndsAt, PusakaPlan.ClaimReason reason) =
            abi.decode(opened.data, (uint64, uint64, PusakaPlan.ClaimReason));
        assertEq(triggeredAt, deadline);
        assertEq(reviewEndsAt, deadline + config.reviewPeriod);
        assertEq(uint8(reason), uint8(PusakaPlan.ClaimReason.Inactivity));
        _dispatch(opened);
        _asProxy(PusakaPlan.triggerByInactivity.selector, address(plan), 1);

        vm.warp(reviewEndsAt - 1);
        vm.prank(KEEPER);
        plan.finalizePublic();
        assertEq(plan.summary().revision, 2);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Triggered));

        vm.warp(reviewEndsAt);
        vm.recordLogs();
        vm.startPrank(KEEPER);
        plan.finalizePublic();
        plan.finalizePublic();
        plan.triggerPublic();
        vm.stopPrank();
        IReactive.LogRecord memory distributed =
            _record(vm.getRecordedLogs(), PusakaPlan.Distributed.selector, Network.BASE);
        assertEq(distributed.topic1, 3);
        (uint64 distributedAt, bytes32 distributionHash) = abi.decode(distributed.data, (uint64, bytes32));
        assertEq(distributedAt, reviewEndsAt);
        assertEq(distributionHash, plan.distributionHash());
        _asProxy(PusakaPlan.finalize.selector, address(plan), 2);
        assertEq(plan.summary().revision, 3);
        assertEq(HEIR_1.balance, 0.2 ether);

        Request memory payout = _onlyRequest(_dispatch(distributed), address(satellite), SatelliteVault.payout.selector);
        assertEq(_dispatch(distributed).length, 0);
        assertEq(reactive.watchedPlan(OWNER), address(0));
        assertEq(reactive.livePlans(), 0);
        _assertCron(0);
        _deliver(payout);
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Distributed));
        assertEq(HEIR_1.balance, 0.4 ether);
    }

    function test_PublicLifecycleRejectsReentrancyDuringPayout() public {
        PusakaPlan.Config memory config = _config();
        ReentrantHeir heir = new ReentrantHeir();
        config.shares.heirs[0].account = address(heir);
        PusakaPlan plan = _create(OWNER, config, address(0), 1 ether);

        vm.warp(plan.deadline());
        vm.prank(KEEPER);
        plan.triggerPublic();
        vm.warp(plan.summary().reviewEndsAt);
        vm.prank(KEEPER);
        plan.finalizePublic();
        assertEq(address(heir).balance, 0.2 ether);
        assertEq(plan.summary().revision, 3);
    }

    function test_RegistryRequiresBothPeriodsToBeAtLeastOneMinute() public {
        PusakaPlan.Config memory config = _config();
        config.inactivityPeriod = 59 seconds;
        config.reviewPeriod = 60 seconds;
        vm.prank(OWNER);
        vm.expectRevert(PusakaRegistry.InvalidPeriods.selector);
        registry.createPlan(config, SALT, false, new address[](0), 0);

        config.inactivityPeriod = 60 seconds;
        config.reviewPeriod = 59 seconds;
        vm.prank(OWNER);
        vm.expectRevert(PusakaRegistry.InvalidPeriods.selector);
        registry.createPlan(config, SALT, false, new address[](0), 0);

        config.reviewPeriod = 60 seconds;
        PusakaPlan plan = _create(OWNER, config, address(0), 0);
        assertEq(plan.inactivityPeriod(), 60 seconds);
        assertEq(plan.reviewPeriod(), 60 seconds);
    }

    function test_OnlyTheProxyAndExpectedReactiveSenderCanCall() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, address(this), Network.BASE_PROXY));
        plan.triggerByInactivity(address(reactive), 1);
        vm.prank(Network.BASE_PROXY);
        vm.expectRevert(
            abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, OWNER, address(reactive))
        );
        plan.triggerByInactivity(OWNER, 1);

        vm.expectRevert(abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, address(this), SYSTEM));
        reactive.react(_cronLog(Network.CRON_FAST));
    }

    function test_WithdrawSatelliteRequiresHomeApprovalAndCancellationReleasesIt() public {
        PusakaPlan.Config memory config = _config();
        SatelliteVault satellite = _satellite(config.shares, 1 ether);
        PusakaPlan plan = _create(OWNER, config, address(satellite), 1 ether);
        vm.prank(OWNER);
        vm.expectRevert(CallbackVault.VaultClosed.selector);
        satellite.withdraw(address(0), 1 wei);

        vm.recordLogs();
        vm.prank(OWNER);
        plan.requestSatelliteWithdrawal(address(0), 0.4 ether);
        Request memory withdrawal = _onlyRequest(
            _dispatch(_record(vm.getRecordedLogs(), PusakaPlan.SatelliteWithdrawalRequested.selector, Network.BASE)),
            address(satellite),
            SatelliteVault.withdrawFromHome.selector
        );
        _deliver(withdrawal);
        _deliver(withdrawal);
        assertEq(address(satellite).balance, 0.6 ether);

        vm.recordLogs();
        vm.prank(OWNER);
        plan.cancel();
        Request memory release = _onlyRequest(
            _dispatch(_record(vm.getRecordedLogs(), PusakaPlan.PlanCancelled.selector, Network.BASE)),
            address(satellite),
            SatelliteVault.release.selector
        );
        vm.recordLogs();
        vm.prank(KEEPER);
        vm.expectRevert(PusakaReactive.NoSatelliteAction.selector);
        reactive.retrySatellite(address(plan));
        assertEq(vm.getRecordedLogs().length, 0);
        _deliver(release);
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Released));
        vm.prank(OWNER);
        satellite.withdraw(address(0), 0.6 ether);
        vm.prank(OWNER);
        plan.withdraw(address(0), 1 ether);
        assertEq(address(satellite).balance + address(plan).balance, 0);
    }

    function test_SatelliteRequiresBothPlanIdAndDistributionCommitment() public {
        SatelliteVault satellite = _satellite(_config().shares, 1 ether);
        vm.startPrank(Network.UNICHAIN_PROXY);
        satellite.payout(address(reactive), bytes32(0), satellite.distributionHash());
        satellite.payout(address(reactive), satellite.planId(), bytes32(0));
        vm.stopPrank();
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Pending));
        assertEq(address(satellite).balance, 1 ether);
    }

    function test_AnyoneCanRetryTerminalSatellitePayoutWithoutPayingTwice() public {
        PusakaPlan.Config memory config = _config();
        SatelliteVault satellite = _satellite(config.shares, 1 ether);
        PusakaPlan plan = _create(OWNER, config, address(satellite), 0);

        vm.prank(KEEPER);
        vm.expectRevert(PusakaReactive.NoSatelliteAction.selector);
        reactive.retrySatellite(address(plan));

        vm.warp(plan.deadline());
        plan.triggerPublic();
        vm.warp(plan.summary().reviewEndsAt);
        vm.recordLogs();
        plan.finalizePublic();
        IReactive.LogRecord memory distributed =
            _record(vm.getRecordedLogs(), PusakaPlan.Distributed.selector, Network.BASE);
        system.setRejectRequests(true);
        assertEq(_dispatch(distributed).length, 0);
        assertEq(reactive.livePlans(), 0);
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Pending));
        vm.prank(KEEPER);
        vm.expectRevert(PusakaReactive.RequestFailed.selector);
        reactive.retrySatellite(address(plan));

        system.setRejectRequests(false);
        vm.expectEmit(true, true, true, true, address(reactive));
        emit PusakaReactive.CallbackQueued(
            address(plan), address(satellite), SatelliteVault.payout.selector, Network.UNICHAIN
        );
        vm.prank(KEEPER);
        reactive.retrySatellite(address(plan));

        vm.recordLogs();
        vm.prank(KEEPER);
        vm.expectRevert(PusakaReactive.NoSatelliteAction.selector);
        reactive.retrySatellite(address(plan));
        assertEq(vm.getRecordedLogs().length, 0);

        vm.startPrank(Network.UNICHAIN_PROXY);
        satellite.payout(address(reactive), plan.planId(), plan.distributionHash());
        satellite.payout(address(reactive), plan.planId(), plan.distributionHash());
        satellite.release(address(reactive), plan.planId(), plan.distributionHash());
        vm.stopPrank();
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Distributed));
        assertEq(HEIR_1.balance, 0.2 ether);
        assertEq(HEIR_2.balance, 0.6 ether);
    }

    function test_TheProxyKeepsFeeDepositsSeparateAndCanCollectDebt() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 1 ether);
        MockCallbackProxy proxy = MockCallbackProxy(payable(Network.BASE_PROXY));
        plan.fundCallbacks{value: 0.05 ether}();
        assertEq(proxy.reserves(address(plan)), 0.05 ether);
        assertEq(address(plan).balance, 1 ether);
        proxy.setDebt(address(plan), 0.01 ether);
        plan.coverDebt();
        assertEq(proxy.debt(address(plan)), 0);
        assertEq(address(plan).balance, 0.99 ether);
        proxy.charge(address(plan), 0.01 ether);
        assertEq(proxy.debt(address(plan)), 0);
        assertEq(address(plan).balance, 0.98 ether);

        vm.prank(OWNER);
        vm.expectRevert(PusakaReactive.NotOwner.selector);
        reactive.withdraw(payable(OWNER), 1 wei);
        vm.expectRevert(PusakaReactive.ActivePlans.selector);
        reactive.withdraw(payable(OWNER), 1 wei);
        vm.recordLogs();
        vm.prank(OWNER);
        plan.cancel();
        _dispatch(_record(vm.getRecordedLogs(), PusakaPlan.PlanCancelled.selector, Network.BASE));
        reactive.withdraw(payable(OWNER), 0.3 ether);
        assertEq(address(reactive).balance, 0);
    }

    function test_OneCronSwitchesFromSlowToFastAndUnsubscribesWhenIdle() public {
        PusakaPlan.Config memory config = _config();
        config.inactivityPeriod = 1 hours;
        PusakaPlan plan = _create(OWNER, config, address(0), 0);
        _assertCron(Network.CRON_SLOW);
        vm.warp(plan.deadline() - 10 minutes);
        assertEq(_cron().length, 0);
        _assertCron(Network.CRON_FAST);
        vm.recordLogs();
        vm.prank(OWNER);
        plan.cancel();
        _dispatch(_record(vm.getRecordedLogs(), PusakaPlan.PlanCancelled.selector, Network.BASE));
        _assertCron(0);
    }

    function test_CronWorkSpansTicksWhenManyPlansAreDue() public {
        PusakaPlan.Config memory config = _config();
        for (uint160 i; i < 7; ++i) {
            _create(address(0x3000 + i), config, address(0), 0);
        }
        assertEq(reactive.livePlans(), 7);
        vm.warp(block.timestamp + config.inactivityPeriod);
        assertEq(_cron().length, 3);
        assertEq(_cron().length, 3);
        assertEq(_cron().length, 1);
        assertEq(_cron().length, 0);
    }

    function test_CronMatchesTheLasnaEmitterAndCurrentTopic() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        vm.warp(plan.deadline());
        IReactive.LogRecord memory wrongEmitter = _cronLog(Network.CRON_FAST);
        wrongEmitter.contractAddress = address(base);
        IReactive.LogRecord memory wrongChain = _cronLog(Network.CRON_FAST);
        wrongChain.chainId = Network.BASE;
        assertEq(_dispatch(wrongEmitter).length, 0);
        assertEq(_dispatch(wrongChain).length, 0);
        assertEq(_dispatch(_cronLog(Network.CRON_SLOW)).length, 0);
        _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
    }

    function test_FailingSystemCallsDoNotRevertReactAndCanBeRetried() public {
        PusakaPlan.Config memory config = _config();
        config.inactivityPeriod = 1 hours;
        PusakaPlan plan = _create(OWNER, config, address(0), 0);
        _assertCron(Network.CRON_SLOW);
        system.setRejectedTopic(Network.CRON_FAST);
        vm.warp(plan.deadline() - 5 minutes);
        assertEq(_cron().length, 0);
        _assertCron(Network.CRON_SLOW);
        system.setRejectedTopic(0);
        reactive.repairSubscriptions(address(plan));
        _assertCron(Network.CRON_FAST);

        vm.warp(plan.deadline());
        system.setRejectRequests(true);
        assertEq(_cron().length, 0);
        system.setRejectRequests(false);
        vm.warp(block.timestamp + 2 minutes);
        _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
    }

    function test_MissedClaimAndDistributionEventsRecoverThroughCron() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 1 ether);
        vm.prank(WITNESS_1);
        plan.confirmWitness();
        vm.prank(WITNESS_2);
        plan.confirmWitness();

        vm.warp(plan.deadline());
        Request memory staleTrigger = _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
        assertEq(_deliver(staleTrigger).length, 0);

        vm.warp(vm.getBlockTimestamp() + 2 minutes);
        Request memory sync = _onlyRequest(_cron(), address(plan), PusakaPlan.syncPlan.selector);
        _dispatch(_record(_deliver(sync), PusakaPlan.PlanSynced.selector, Network.BASE));
        Request memory finalize = _onlyRequest(_cron(), address(plan), PusakaPlan.finalize.selector);
        _deliver(finalize);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Distributed));
        assertEq(reactive.livePlans(), 1);

        vm.warp(vm.getBlockTimestamp() + 2 minutes);
        sync = _onlyRequest(_cron(), address(plan), PusakaPlan.syncPlan.selector);
        _dispatch(_record(_deliver(sync), PusakaPlan.PlanSynced.selector, Network.BASE));
        assertEq(reactive.livePlans(), 0);
        _assertCron(0);
    }

    function test_RegistrationSurvivesSubscriptionCallsThatExhaustTheirGas() public {
        PusakaPlan.Config memory config = _config();
        SatelliteVault satellite = _satellite(config.shares, 0);
        system.setBurnSubscriptions(true);
        PusakaPlan plan = _create(OWNER, config, address(satellite), 0);
        assertEq(reactive.activeCron(), 0);
        assertFalse(_subscribed(Network.BASE, address(base), TRANSFER, uint160(OWNER)));

        system.setBurnSubscriptions(false);
        reactive.repairSubscriptions(address(plan));
        _assertCron(Network.CRON_FAST);
        assertTrue(_subscribed(Network.BASE, address(base), TRANSFER, uint160(OWNER)));
    }

    function test_MaximumVaultPaysWithinCallbackGasAndDefersFailedEtherPush() public {
        PusakaPlan.Config memory config = _config();
        config.shares.strategy = SharesLib.Strategy.Equal;
        config.shares.heirs = new SharesLib.Heir[](12);
        RefusingHeir refusing = new RefusingHeir();
        config.shares.heirs[0].account = address(refusing);
        for (uint160 i = 1; i < 12; ++i) {
            config.shares.heirs[i].account = address(0x4000 + i);
        }
        config.tokens = new address[](2);
        config.tokens[0] = address(base);
        config.tokens[1] = address(secondBase);
        PusakaPlan plan = _create(OWNER, config, address(0), 1 ether);
        base.mint(address(plan), 120);
        secondBase.mint(address(plan), 120);

        vm.warp(plan.deadline());
        Request memory trigger = _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
        _dispatch(_record(_deliver(trigger), PusakaPlan.ClaimOpened.selector, Network.BASE));
        vm.warp(plan.summary().reviewEndsAt);
        _deliver(_onlyRequest(_cron(), address(plan), PusakaPlan.finalize.selector));
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Distributed));
        assertEq(base.balanceOf(address(refusing)), 8);
        assertEq(secondBase.balanceOf(address(refusing)), 8);
        uint256 deferred = plan.deferred(address(0), address(refusing));
        assertGt(deferred, 0);
        assertEq(address(plan).balance, deferred);
        refusing.recover(plan, payable(HEIR_1));
        assertEq(HEIR_1.balance, deferred);
        assertEq(address(plan).balance, 0);
    }

    function test_FakeRegistryAndUnknownPlanCannotQueueCallbacks() public {
        vm.recordLogs();
        vm.prank(OWNER);
        PusakaPlan plan = registry.createPlan(_config(), SALT, false, new address[](0), 0);
        IReactive.LogRecord memory log =
            _record(vm.getRecordedLogs(), PusakaRegistry.PlanRegistered.selector, Network.BASE);
        log.contractAddress = address(unlisted);
        assertEq(_dispatch(log).length, 0);
        assertEq(reactive.livePlans(), 0);
        vm.recordLogs();
        vm.prank(OWNER);
        plan.checkIn();
        assertEq(_dispatch(_record(vm.getRecordedLogs(), PusakaPlan.Heartbeat.selector, Network.BASE)).length, 0);
        assertEq(reactive.livePlans(), 0);
    }

    function testFuzz_ReactDoesNotRevertOnGarbage(
        uint8 route,
        uint256 topic1,
        uint256 topic2,
        uint256 topic3,
        uint256 opCode,
        bytes memory data
    ) public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        bytes32[8] memory routes = [
            PusakaRegistry.PlanRegistered.selector,
            PusakaPlan.Heartbeat.selector,
            PusakaPlan.ClaimOpened.selector,
            PusakaPlan.Distributed.selector,
            PusakaPlan.PlanCancelled.selector,
            TRANSFER,
            bytes32(Network.CRON_FAST),
            PusakaRegistry.SatelliteRequested.selector
        ];
        uint8 index = route % uint8(routes.length);
        address emitter = address(plan);
        if (index == 0 || index == 7) emitter = address(registry);
        if (index == 5) emitter = address(base);
        if (index == 6) emitter = Network.CRON_EMITTER;
        IReactive.LogRecord memory log;
        log.chainId = index == 6 ? Network.LASNA : Network.BASE;
        log.contractAddress = emitter;
        log.topic0 = uint256(routes[index]);
        log.topic1 = topic1;
        log.topic2 = topic2;
        log.topic3 = topic3;
        log.opCode = opCode % 5;
        log.data = data;
        _dispatch(log);
    }

    function test_OneTransactionPerChainFundsTheEstateAndTheFeeReserve() public {
        PusakaPlan.Config memory config = _config();
        address[] memory tokens = new address[](1);
        tokens[0] = address(uni);
        vm.prank(OWNER);
        vm.expectRevert(SatelliteFactory.InvalidFunding.selector);
        satelliteFactory.createVault{value: 1 ether}(SALT, config.shares, tokens, 1 ether + 1);
        vm.prank(OWNER);
        SatelliteVault satellite = satelliteFactory.createVault{value: 1 ether}(SALT, config.shares, tokens, 0.02 ether);
        assertEq(address(satellite).balance, 0.98 ether);
        assertEq(MockCallbackProxy(payable(Network.UNICHAIN_PROXY)).reserves(address(satellite)), 0.02 ether);

        vm.prank(OWNER);
        vm.expectRevert(PusakaRegistry.InvalidFunding.selector);
        registry.createPlan{value: 0.5 ether}(config, SALT, true, tokens, 0.6 ether);
        vm.recordLogs();
        vm.prank(OWNER);
        PusakaPlan plan = registry.createPlan{value: 1.05 ether}(config, SALT, true, tokens, 0.05 ether);
        assertEq(plan.satellite(), address(satellite), "the hand-made vault is the one Base expects");
        _dispatch(_record(vm.getRecordedLogs(), PusakaRegistry.PlanRegistered.selector, Network.BASE));
        assertEq(address(plan).balance, 1 ether);
        assertEq(MockCallbackProxy(payable(Network.BASE_PROXY)).reserves(address(plan)), 0.05 ether);
        assertEq(plan.summary().revision, 1, "the registry's fee deposit is not owner activity");
    }

    function test_PayoutCollectsPledgedWalletTokensOnBothChains() public {
        PusakaPlan.Config memory config = _config();
        SatelliteVault satellite = _satellite(config.shares, 0);
        PusakaPlan plan = _create(OWNER, config, address(satellite), 0);
        base.mint(OWNER, 100);
        uni.mint(OWNER, 60);
        vm.startPrank(OWNER);
        base.approve(address(plan), type(uint256).max);
        uni.approve(address(satellite), 30);
        vm.stopPrank();
        assertEq(plan.pledged(address(base)), 100);
        assertEq(satellite.pledged(address(uni)), 30);
        assertEq(plan.pledged(address(unlisted)), 0);

        vm.warp(plan.deadline());
        _dispatch(
            _record(
                _deliver(_onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector)),
                PusakaPlan.ClaimOpened.selector,
                Network.BASE
            )
        );
        vm.warp(plan.summary().reviewEndsAt);
        Vm.Log[] memory events = _deliver(_onlyRequest(_cron(), address(plan), PusakaPlan.finalize.selector));
        (uint256 collected) = abi.decode(_find(events, CallbackVault.OwnerAssetsCollected.selector).data, (uint256));
        assertEq(collected, 100);
        _assertPaid(base, 20, 20, 60);
        assertEq(base.balanceOf(OWNER), 0);

        IReactive.LogRecord memory collection = _record(events, TRANSFER, Network.BASE);
        assertEq(address(uint160(collection.topic1)), OWNER);
        assertEq(address(uint160(collection.topic2)), address(plan));
        assertEq(_dispatch(collection).length, 0, "collecting the estate is not proof of life");

        Request memory payout = _onlyRequest(
            _dispatch(_record(events, PusakaPlan.Distributed.selector, Network.BASE)),
            address(satellite),
            SatelliteVault.payout.selector
        );
        _deliver(payout);
        _assertPaid(uni, 6, 6, 18);
        assertEq(uni.balanceOf(OWNER), 30, "only the pledged allowance leaves the wallet");
    }

    function test_RevokedOrFailingPledgeNeverBlocksThePayout() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 1 ether);
        base.mint(OWNER, 100);
        vm.prank(OWNER);
        base.approve(address(plan), 100);
        vm.prank(OWNER);
        base.transfer(address(0xdead), 100);
        assertEq(plan.pledged(address(base)), 0);

        vm.warp(plan.deadline());
        plan.triggerPublic();
        vm.warp(plan.summary().reviewEndsAt);
        plan.finalizePublic();
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Distributed));
        assertEq(HEIR_1.balance, 0.2 ether);
        vm.expectRevert(CallbackVault.NotSelf.selector);
        plan.collectFromOwner(address(base));
    }

    function test_OwnerDepositIsACheckInAndStopsAClaim() public {
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        vm.warp(block.timestamp + 30);
        (bool ok,) = address(plan).call{value: 1 ether}("");
        assertTrue(ok);
        assertEq(plan.summary().revision, 1, "deposits from others prove nothing");

        vm.prank(OWNER);
        (ok,) = address(plan).call{value: 1 ether}("");
        assertTrue(ok);
        assertEq(plan.summary().lastHeartbeat, block.timestamp);

        vm.warp(plan.deadline());
        plan.triggerPublic();
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Triggered));
        vm.recordLogs();
        vm.prank(OWNER);
        (ok,) = address(plan).call{value: 1 wei}("");
        assertTrue(ok);
        _find(vm.getRecordedLogs(), PusakaPlan.ClaimCancelled.selector);
        assertEq(uint8(plan.status()), uint8(PusakaPlan.Status.Active));
    }

    function test_UnichainCheckInRestartsTheHomeWaitingPeriod() public {
        PusakaPlan.Config memory config = _config();
        SatelliteVault satellite = _satellite(config.shares, 1 ether);
        PusakaPlan plan = _create(OWNER, config, address(satellite), 1 ether);
        assertTrue(
            _subscribed(
                Network.UNICHAIN, address(satellite), SatelliteVault.OwnerActive.selector, uint256(plan.planId())
            )
        );
        vm.expectRevert(CallbackVault.NotOwner.selector);
        satellite.checkIn();

        uint64 previous = plan.deadline();
        vm.warp(block.timestamp + 40);
        vm.recordLogs();
        vm.prank(OWNER);
        satellite.checkIn();
        IReactive.LogRecord memory activity =
            _record(vm.getRecordedLogs(), SatelliteVault.OwnerActive.selector, Network.UNICHAIN);

        IReactive.LogRecord memory forged = abi.decode(abi.encode(activity), (IReactive.LogRecord));
        forged.contractAddress = address(uni);
        assertEq(_dispatch(forged).length, 0);
        IReactive.LogRecord memory wrongChain = abi.decode(abi.encode(activity), (IReactive.LogRecord));
        wrongChain.chainId = Network.BASE;
        assertEq(_dispatch(wrongChain).length, 0);

        Request memory heartbeat = _onlyRequest(_dispatch(activity), address(plan), PusakaPlan.heartbeat.selector);
        Vm.Log[] memory events = _deliver(heartbeat);
        assertGt(plan.deadline(), previous);
        (,, uint256 originChainId,) =
            abi.decode(_find(events, PusakaPlan.Heartbeat.selector).data, (uint64, uint64, uint256, bytes32));
        assertEq(originChainId, Network.UNICHAIN);
        assertEq(_dispatch(activity).length, 0, "replays are ignored");

        vm.warp(vm.getBlockTimestamp() + 90);
        vm.recordLogs();
        vm.prank(OWNER);
        (bool ok,) = address(satellite).call{value: 0.1 ether}("");
        assertTrue(ok);
        _onlyRequest(
            _dispatch(_record(vm.getRecordedLogs(), SatelliteVault.OwnerActive.selector, Network.UNICHAIN)),
            address(plan),
            PusakaPlan.heartbeat.selector
        );

        vm.recordLogs();
        vm.prank(OWNER);
        plan.cancel();
        _dispatch(_record(vm.getRecordedLogs(), PusakaPlan.PlanCancelled.selector, Network.BASE));
        assertFalse(
            _subscribed(
                Network.UNICHAIN, address(satellite), SatelliteVault.OwnerActive.selector, uint256(plan.planId())
            )
        );
    }

    function test_LongPlansIdleOnCron10000UntilTheDeadlineNears() public {
        PusakaPlan.Config memory config = _config();
        config.inactivityPeriod = 180 days;
        PusakaPlan plan = _create(OWNER, config, address(0), 0);
        _assertCron(Network.CRON_IDLE);
        vm.warp(plan.deadline() - 9 hours);
        assertEq(_cron().length, 0);
        _assertCron(Network.CRON_IDLE);
        vm.warp(plan.deadline() - 7 hours);
        assertEq(_cron().length, 0);
        _assertCron(Network.CRON_SLOW);
        vm.warp(plan.deadline() - 10 minutes);
        assertEq(_cron().length, 0);
        _assertCron(Network.CRON_FAST);
        vm.warp(plan.deadline());
        _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
    }

    function test_HeartbeatSpacingScalesWithTheWaitingTime() public {
        PusakaPlan.Config memory config = _config();
        config.inactivityPeriod = 20 days;
        PusakaPlan plan = _create(OWNER, config, address(0), 0);
        vm.warp(block.timestamp + 1 hours);
        _onlyRequest(
            _dispatch(_transfer(base, Network.BASE, OWNER, HEIR_1, 1)), address(plan), PusakaPlan.heartbeat.selector
        );
        vm.warp(vm.getBlockTimestamp() + 23 hours);
        assertEq(_dispatch(_transfer(base, Network.BASE, OWNER, HEIR_1, 1)).length, 0, "one relay per day for 20 days");
        vm.warp(vm.getBlockTimestamp() + 1 hours);
        _onlyRequest(
            _dispatch(_transfer(base, Network.BASE, OWNER, HEIR_1, 1)), address(plan), PusakaPlan.heartbeat.selector
        );
    }

    function test_AnyoneCanRepairSubscriptions() public {
        system.setBurnSubscriptions(true);
        PusakaPlan plan = _create(OWNER, _config(), address(0), 0);
        assertFalse(_subscribed(Network.BASE, address(base), TRANSFER, uint160(OWNER)));
        system.setBurnSubscriptions(false);
        vm.prank(KEEPER);
        reactive.repairSubscriptions(address(plan));
        assertTrue(_subscribed(Network.BASE, address(base), TRANSFER, uint160(OWNER)));
        _assertCron(Network.CRON_FAST);
    }

    function test_RegistryListsEveryRecipientAndContact() public {
        vm.recordLogs();
        vm.prank(OWNER);
        PusakaPlan plan = registry.createPlan(_config(), SALT, false, new address[](0), 0);
        Vm.Log[] memory events = vm.getRecordedLogs();
        address[] memory recipients = new address[](3);
        address[] memory contacts = new address[](3);
        uint256 r;
        uint256 c;
        for (uint256 i; i < events.length; ++i) {
            bytes32 topic = events[i].topics[0];
            if (topic != PusakaRegistry.HeirListed.selector && topic != PusakaRegistry.ContactListed.selector) {
                continue;
            }
            assertEq(address(uint160(uint256(events[i].topics[1]))), address(plan));
            address who = address(uint160(uint256(events[i].topics[2])));
            if (topic == PusakaRegistry.HeirListed.selector) recipients[r++] = who;
            else contacts[c++] = who;
        }
        assertEq(r, 3);
        assertEq(c, 3);
        assertEq(recipients[0], HEIR_1);
        assertEq(recipients[1], HEIR_2);
        assertEq(recipients[2], BEQUEST);
        assertEq(contacts[0], WITNESS_1);
        assertEq(contacts[2], WITNESS_3);
    }

    function test_MaximumVaultCollectsPledgesWithinCallbackGas() public {
        PusakaPlan.Config memory config = _config();
        config.shares.strategy = SharesLib.Strategy.Equal;
        config.shares.heirs = new SharesLib.Heir[](12);
        for (uint160 i; i < 12; ++i) {
            config.shares.heirs[i].account = address(0x4000 + i);
        }
        config.tokens = new address[](2);
        config.tokens[0] = address(base);
        config.tokens[1] = address(secondBase);
        PusakaPlan plan = _create(OWNER, config, address(0), 1 ether);
        base.mint(address(plan), 60);
        base.mint(OWNER, 1200);
        secondBase.mint(OWNER, 1200);
        vm.startPrank(OWNER);
        base.approve(address(plan), type(uint256).max);
        secondBase.approve(address(plan), type(uint256).max);
        vm.stopPrank();

        vm.warp(plan.deadline());
        Request memory trigger = _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
        _dispatch(_record(_deliver(trigger), PusakaPlan.ClaimOpened.selector, Network.BASE));
        vm.warp(plan.summary().reviewEndsAt);
        _deliver(_onlyRequest(_cron(), address(plan), PusakaPlan.finalize.selector));
        for (uint160 i; i < 12; ++i) {
            address heir = address(0x4000 + i);
            assertEq(plan.deferred(address(0), heir) + plan.deferred(address(base), heir), 0);
            assertEq(base.balanceOf(heir), 84);
            assertEq(secondBase.balanceOf(heir), 80);
        }
        assertEq(base.balanceOf(BEQUEST), 252);
        assertEq(secondBase.balanceOf(BEQUEST), 240);
        assertEq(base.balanceOf(OWNER) + secondBase.balanceOf(OWNER), 0);
    }

    function test_ReactiveCreatesTheUnichainVaultFromOneBaseTransaction() public {
        vm.recordLogs();
        vm.prank(OWNER);
        PusakaPlan plan = registry.createPlan{value: 1 ether}(_config(), SALT, true, _uniTokens(), 0);
        Vm.Log[] memory created = vm.getRecordedLogs();
        address expected = plan.satellite();
        assertTrue(expected != address(0));
        assertEq(expected.code.length, 0);
        assertEq(expected, satelliteFactory.vaultAddress(plan.planId(), plan.distributionHash(), _uniTokens()));
        // Deploy.s.sol computes the hash on Base the same way.
        assertEq(satelliteFactory.vaultInitCodeHash(), keccak256(type(SatelliteVault).creationCode));

        // The address can be funded before the vault exists; the vault keeps the balance when it is created.
        vm.prank(OWNER);
        (bool ok,) = expected.call{value: 0.4 ether}("");
        assertTrue(ok);
        uni.mint(expected, 7);

        assertEq(_dispatch(_record(created, PusakaRegistry.PlanRegistered.selector, Network.BASE)).length, 0);
        assertTrue(_subscribed(Network.UNICHAIN, expected, SatelliteVault.OwnerActive.selector, uint256(plan.planId())));
        Request memory deploy = _onlyRequest(
            _dispatch(_record(created, PusakaRegistry.SatelliteRequested.selector, Network.BASE)),
            address(satelliteFactory),
            SatelliteFactory.deployFor.selector
        );
        assertEq(deploy.chainId, Network.UNICHAIN);
        _find(_deliver(deploy), SatelliteFactory.VaultCreated.selector);

        SatelliteVault satellite = SatelliteVault(payable(expected));
        assertEq(satellite.owner(), OWNER);
        assertEq(satellite.planId(), plan.planId());
        assertEq(satellite.distributionHash(), plan.distributionHash());
        assertEq(satellite.vaultTokens(), _uniTokens());
        assertEq(satellite._CALLBACK_SENDER(), address(reactive));
        assertEq(address(satellite).balance, 0.4 ether);
        assertEq(satelliteFactory.vaults(plan.planId()), expected);
        assertEq(satelliteFactory.pendingVault().length, 0);
        assertEq(_deliver(deploy).length, 0, "a repeated delivery is a no-op");

        vm.warp(plan.deadline());
        Request memory trigger = _onlyRequest(_cron(), address(plan), PusakaPlan.triggerByInactivity.selector);
        _dispatch(_record(_deliver(trigger), PusakaPlan.ClaimOpened.selector, Network.BASE));
        vm.warp(plan.summary().reviewEndsAt);
        Vm.Log[] memory home = _deliver(_onlyRequest(_cron(), address(plan), PusakaPlan.finalize.selector));
        Request memory payout = _onlyRequest(
            _dispatch(_record(home, PusakaPlan.Distributed.selector, Network.BASE)),
            expected,
            SatelliteVault.payout.selector
        );
        _deliver(payout);
        assertEq(uint8(satellite.status()), uint8(SatelliteVault.Status.Distributed));
        assertEq(address(satellite).balance + uni.balanceOf(expected), 0);
        assertEq(BEQUEST.balance, 0.2 ether + 0.08 ether);
    }

    function test_OnlyTheRegistryThroughReactiveCanCreateVaults() public {
        address[] memory unlistedTokens = new address[](1);
        unlistedTokens[0] = address(unlisted);
        vm.startPrank(OWNER);
        vm.expectRevert(Network.InvalidTokens.selector);
        registry.createPlan(_config(), SALT, true, unlistedTokens, 0);
        vm.expectRevert(Network.InvalidTokens.selector);
        registry.createPlan(_config(), SALT, false, _uniTokens(), 0);
        vm.stopPrank();

        vm.recordLogs();
        vm.prank(OWNER);
        PusakaPlan plan = registry.createPlan(_config(), SALT, true, _uniTokens(), 0);
        IReactive.LogRecord memory request =
            _record(vm.getRecordedLogs(), PusakaRegistry.SatelliteRequested.selector, Network.BASE);
        IReactive.LogRecord memory forged = abi.decode(abi.encode(request), (IReactive.LogRecord));
        forged.contractAddress = address(unlisted);
        assertEq(_dispatch(forged).length, 0);
        forged = abi.decode(abi.encode(request), (IReactive.LogRecord));
        forged.chainId = Network.UNICHAIN;
        assertEq(_dispatch(forged).length, 0);

        bytes32 id = plan.planId();
        vm.expectRevert(
            abi.encodeWithSelector(AbstractPayer.NotAuthorized.selector, address(this), Network.UNICHAIN_PROXY)
        );
        satelliteFactory.deployFor(address(reactive), id, request.data);
        vm.prank(Network.UNICHAIN_PROXY);
        vm.expectRevert(
            abi.encodeWithSelector(AbstractCallback.CallbackNotAuthorized.selector, address(this), address(reactive))
        );
        satelliteFactory.deployFor(address(this), id, request.data);
        assertEq(plan.satellite().code.length, 0);
    }

    function test_AVaultWithAnotherSplitCannotTakeThePlansAddress() public {
        PusakaPlan.Config memory config = _config();
        SharesLib.Config memory other = _config().shares;
        other.heirs[0].share = 0.75 ether;
        other.heirs[1].share = 0.25 ether;
        SatelliteVault decoy = _satellite(other, 0);

        vm.recordLogs();
        vm.prank(OWNER);
        PusakaPlan plan = registry.createPlan(config, SALT, true, _uniTokens(), 0);
        assertTrue(plan.satellite() != address(decoy));
        assertEq(plan.satellite().code.length, 0);
        Request memory deploy = _onlyRequest(
            _dispatch(_record(vm.getRecordedLogs(), PusakaRegistry.SatelliteRequested.selector, Network.BASE)),
            address(satelliteFactory),
            SatelliteFactory.deployFor.selector
        );
        _deliver(deploy);
        assertEq(SatelliteVault(payable(plan.satellite())).distributionHash(), plan.distributionHash());
        assertEq(satelliteFactory.vaults(plan.planId()), plan.satellite());
    }

    function test_LargestVaultIsCreatedWithinCallbackGas() public {
        PusakaPlan.Config memory config = _config();
        config.shares.strategy = SharesLib.Strategy.Equal;
        config.shares.heirs = new SharesLib.Heir[](12);
        for (uint160 i; i < 12; ++i) {
            config.shares.heirs[i].account = address(0x4000 + i);
        }
        address[] memory tokens = new address[](2);
        tokens[0] = address(uni);
        tokens[1] = registry.proofTokens(Network.UNICHAIN)[1];
        vm.recordLogs();
        vm.prank(OWNER);
        PusakaPlan plan = registry.createPlan(config, SALT, true, tokens, 0);
        Request memory deploy = _onlyRequest(
            _dispatch(_record(vm.getRecordedLogs(), PusakaRegistry.SatelliteRequested.selector, Network.BASE)),
            address(satelliteFactory),
            SatelliteFactory.deployFor.selector
        );
        uint256 start = gasleft();
        _deliver(deploy);
        uint256 used = start - gasleft();
        emit log_named_uint("vault creation gas", used);
        assertLt(used, deploy.gasLimit - 130_000);
        assertEq(SatelliteVault(payable(plan.satellite())).distribution().heirs.length, 12);
    }

    function _config() private view returns (PusakaPlan.Config memory config) {
        config.shares.strategy = SharesLib.Strategy.Custom;
        config.shares.heirs = new SharesLib.Heir[](2);
        config.shares.heirs[0] = SharesLib.Heir(HEIR_1, 0.25 ether, FaraidLib.Relation.Husband);
        config.shares.heirs[1] = SharesLib.Heir(HEIR_2, 0.75 ether, FaraidLib.Relation.Husband);
        config.shares.bequest = SharesLib.Bequest(BEQUEST, 0.2 ether);
        config.witnesses = [WITNESS_1, WITNESS_2, WITNESS_3];
        config.inactivityPeriod = 3 minutes;
        config.reviewPeriod = 2 minutes;
        config.tokens = new address[](1);
        config.tokens[0] = address(base);
    }

    function _create(address account, PusakaPlan.Config memory config, address satellite, uint256 value)
        private
        returns (PusakaPlan plan)
    {
        bool linked = satellite != address(0);
        vm.recordLogs();
        vm.prank(account);
        plan = registry.createPlan{value: value}(config, SALT, linked, linked ? _uniTokens() : new address[](0), 0);
        IReactive.LogRecord memory log =
            _record(vm.getRecordedLogs(), PusakaRegistry.PlanRegistered.selector, Network.BASE);
        assertEq(_dispatch(log).length, 0);
        assertEq(reactive.watchedPlan(account), address(plan));
        // A vault the owner created by hand sits at the address Base expects, so the plan is linked to it.
        assertEq(plan.satellite(), satellite);
    }

    function _satellite(SharesLib.Config memory config, uint256 value) private returns (SatelliteVault satellite) {
        vm.prank(OWNER);
        satellite = satelliteFactory.createVault{value: value}(SALT, config, _uniTokens(), 0);
    }

    function _uniTokens() private view returns (address[] memory tokens) {
        tokens = new address[](1);
        tokens[0] = address(uni);
    }

    function _transfer(MockToken token, uint256 chainId, address from, address to, uint256 amount)
        private
        returns (IReactive.LogRecord memory)
    {
        token.mint(from, amount);
        vm.recordLogs();
        vm.prank(from);
        token.transfer(to, amount);
        return _record(vm.getRecordedLogs(), TRANSFER, chainId);
    }

    function _record(Vm.Log[] memory events, bytes32 signature, uint256 chainId)
        private
        returns (IReactive.LogRecord memory log)
    {
        Vm.Log memory source = _find(events, signature);
        log.chainId = chainId;
        log.contractAddress = source.emitter;
        log.topic0 = uint256(source.topics[0]);
        if (source.topics.length > 1) log.topic1 = uint256(source.topics[1]);
        if (source.topics.length > 2) log.topic2 = uint256(source.topics[2]);
        if (source.topics.length > 3) log.topic3 = uint256(source.topics[3]);
        log.data = source.data;
        log.blockNumber = block.number;
        log.opCode = source.topics.length;
        log.logIndex = ++originPosition;
        log.txHash = uint256(keccak256(abi.encode(chainId, originPosition)));
    }

    function _find(Vm.Log[] memory events, bytes32 signature) private pure returns (Vm.Log memory) {
        for (uint256 i; i < events.length; ++i) {
            if (events[i].topics[0] == signature) return events[i];
        }
        revert("Missing expected event");
    }

    function _dispatch(IReactive.LogRecord memory log) private returns (Request[] memory results) {
        vm.recordLogs();
        (bool ok, uint256 gasSpent) = system.dispatch(reactive, log);
        assertTrue(ok, "react() failed");
        assertLt(gasSpent, 900_000, "Lasna budget");
        Vm.Log[] memory events = vm.getRecordedLogs();
        results = new Request[](events.length);
        uint256 count;
        for (uint256 i; i < events.length; ++i) {
            Vm.Log memory item = events[i];
            if (item.emitter == SYSTEM && item.topics[0] == MockSystem.MockCallback.selector) {
                (uint64 gasLimit, bytes memory payload) = abi.decode(item.data, (uint64, bytes));
                results[count++] =
                    Request(uint256(item.topics[1]), address(uint160(uint256(item.topics[2]))), gasLimit, payload);
            }
        }
        assembly ("memory-safe") {
            mstore(results, count)
        }
    }

    function _deliver(Request memory request) private returns (Vm.Log[] memory) {
        address proxy = request.chainId == Network.BASE ? Network.BASE_PROXY : Network.UNICHAIN_PROXY;
        vm.recordLogs();
        assertTrue(
            MockCallbackProxy(payable(proxy))
                .deliver(request.recipient, address(reactive), request.gasLimit, request.payload),
            "callback failed"
        );
        return vm.getRecordedLogs();
    }

    function _onlyRequest(Request[] memory requests, address recipient, bytes4 selector)
        private
        pure
        returns (Request memory result)
    {
        assertEq(requests.length, 1, "callback count");
        result = requests[0];
        assertEq(result.recipient, recipient);
        assertEq(bytes4(result.payload), selector);
        assertGe(result.gasLimit, 100_000);
    }

    function _cron() private returns (Request[] memory) {
        return _dispatch(_cronLog(reactive.activeCron()));
    }

    function _cronLog(uint256 topic) private view returns (IReactive.LogRecord memory log) {
        log.chainId = Network.LASNA;
        log.contractAddress = Network.CRON_EMITTER;
        log.topic0 = topic;
        log.topic1 = block.number;
        log.opCode = 2;
        log.blockNumber = block.number;
    }

    function _subscribed(uint256 chainId, address emitter, bytes32 topic0, uint256 topic1) private view returns (bool) {
        return system.subscribed(address(reactive), chainId, emitter, uint256(topic0), topic1, ANY, ANY);
    }

    function _assertCron(uint256 topic) private view {
        assertEq(reactive.activeCron(), topic);
        assertEq(
            _subscribed(Network.LASNA, Network.CRON_EMITTER, bytes32(Network.CRON_FAST), ANY),
            topic == Network.CRON_FAST
        );
        assertEq(
            _subscribed(Network.LASNA, Network.CRON_EMITTER, bytes32(Network.CRON_SLOW), ANY),
            topic == Network.CRON_SLOW
        );
        assertEq(
            _subscribed(Network.LASNA, Network.CRON_EMITTER, bytes32(Network.CRON_IDLE), ANY),
            topic == Network.CRON_IDLE
        );
    }

    function _asProxy(bytes4 selector, address plan, uint64 revision) private {
        vm.prank(Network.BASE_PROXY);
        (bool ok,) = plan.call(abi.encodeWithSelector(selector, address(reactive), revision));
        assertTrue(ok);
    }

    function _assertPaid(MockToken token, uint256 bequest, uint256 first, uint256 last) private view {
        assertEq(token.balanceOf(BEQUEST), bequest);
        assertEq(token.balanceOf(HEIR_1), first);
        assertEq(token.balanceOf(HEIR_2), last);
    }
}
