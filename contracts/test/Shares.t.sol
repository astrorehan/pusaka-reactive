// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {Test} from "forge-std/Test.sol";
import {FaraidLib} from "@faraid/FaraidLib.sol";
import {EstateLib} from "@faraid/EstateLib.sol";
import {SharesLib} from "../src/SharesLib.sol";
import {PusakaRegistry} from "../src/PusakaRegistry.sol";
import {PlanDeployer} from "../src/PlanDeployer.sol";

contract SharesTest is Test {
    PusakaRegistry private registry;

    function setUp() public {
        registry = new PusakaRegistry(
            address(1),
            new PlanDeployer(),
            address(2),
            bytes32(uint256(3)),
            [address(0), address(0), address(0)],
            [address(0), address(0), address(0)]
        );
    }

    function test_EqualUsesExactFractionsAndRoundsToLast() public view {
        SharesLib.Config memory config = _config(hex"000000");
        (SharesLib.Distribution memory split, uint256[] memory shares,,) = registry.previewDistribution(config);
        assertEq(shares[0], 333333333333333333);
        assertEq(shares[2], 333333333333333334);

        (, uint256[] memory exact) = SharesLib.amounts(split, 3);
        assertEq(exact[0], 1);
        assertEq(exact[1], 1);
        assertEq(exact[2], 1);
        (, uint256[] memory rounded) = SharesLib.amounts(split, 10);
        assertEq(rounded[0], 3);
        assertEq(rounded[1], 3);
        assertEq(rounded[2], 4);
    }

    function test_CustomPaysBequestBeforeHeirs() public view {
        SharesLib.Config memory config = _custom();
        config.bequest = SharesLib.Bequest(address(301), uint256(1 ether) / 3);
        (SharesLib.Distribution memory split, uint256[] memory shares,,) = registry.previewDistribution(config);
        assertEq(shares[0], 0.25 ether);
        assertEq(shares[1], 0.75 ether);
        (uint256 bequest, uint256[] memory heirs) = SharesLib.amounts(split, 113);
        assertEq(bequest, 37);
        assertEq(heirs[0], 19);
        assertEq(heirs[1], 57);
    }

    function test_CustomRequiresExactlyOneWad() public {
        SharesLib.Config memory config = _custom();
        config.heirs[1].share -= 1;
        vm.expectRevert(SharesLib.InvalidShares.selector);
        registry.previewDistribution(config);
    }

    function test_CustomRejectsDustAfterBequest() public {
        SharesLib.Config memory config = _custom();
        config.heirs[0].share = 1e14;
        config.heirs[1].share = 1 ether - 1e14;
        config.bequest = SharesLib.Bequest(address(301), uint256(1 ether) / 3);
        vm.expectRevert(abi.encodeWithSelector(SharesLib.DustShare.selector, config.heirs[0].account));
        registry.previewDistribution(config);
    }

    function test_EqualAndCustomEnforceOneThirdBequestCap() public {
        SharesLib.Config memory config = _config(hex"000000");
        config.bequest = SharesLib.Bequest(address(301), uint256(1 ether) / 3);
        registry.previewDistribution(config);

        ++config.bequest.share;
        vm.expectRevert(SharesLib.InvalidBequest.selector);
        registry.previewDistribution(config);

        config = _custom();
        config.bequest = SharesLib.Bequest(address(301), uint256(1 ether) / 3 + 1);
        vm.expectRevert(SharesLib.InvalidBequest.selector);
        registry.previewDistribution(config);
    }

    function test_FaraidBequestCannotExceedOneThird() public {
        SharesLib.Config memory config = _faraid(true, hex"02", 0, false);
        config.bequest = SharesLib.Bequest(address(301), uint256(1 ether) / 3);
        (SharesLib.Distribution memory split,,,) = registry.previewDistribution(config);
        (uint256 bequest, uint256[] memory heirs) = SharesLib.amounts(split, 301);
        assertEq(bequest, 100);
        assertEq(heirs[0], 201);

        ++config.bequest.share;
        vm.expectRevert(abi.encodeWithSelector(EstateLib.InvalidEstate.selector, uint8(4)));
        registry.previewDistribution(config);
    }

    function test_K01_SpouseChildrenParents() public view {
        _expect(_faraid(true, hex"010202030405", 0, false), hex"0f1a1a0d1414", 120, 0);
    }

    function test_K02_SonAndDaughters() public view {
        _expect(_faraid(true, hex"020303", 0, false), hex"020101", 4, 0);
    }

    function test_K03_FatherFixedAndResidual() public view {
        _expect(_faraid(true, hex"030405", 0, false), hex"030201", 6, 16);
    }

    function test_K04_AwlTwelveToFifteen() public view {
        _expect(_faraid(false, hex"0003030405", 0, false), hex"0304040202", 15, 1);
    }

    function test_K05_Minbariyyah() public view {
        _expect(_faraid(true, hex"0103030405", 0, false), hex"0308080404", 27, 1);
    }

    function test_K06_Radd() public view {
        _expect(_faraid(true, hex"0305", 0, false), hex"0301", 4, 2);
    }

    function test_K07a_RaddExcludesWife() public view {
        _expect(_faraid(true, hex"010305", 0, false), hex"041507", 32, 2);
    }

    function test_K07b_RaddIncludesWife() public view {
        _expect(_faraid(true, hex"010305", 0, true), hex"030c04", 19, 6);
    }

    function test_K08_GharrawainWithHusband() public view {
        _expect(_faraid(false, hex"000405", 0, false), hex"030201", 6, 24);
    }

    function test_K09_GharrawainWithWife() public view {
        _expect(_faraid(true, hex"010405", 0, false), hex"010201", 4, 24);
    }

    function test_K10_SiblingsReduceMotherShare() public view {
        _expect(_faraid(true, hex"0405", 2, false), hex"0501", 6, 16);
    }

    function test_K11_FatherTakesResidual() public view {
        _expect(_faraid(true, hex"0405", 0, false), hex"0201", 3, 16);
    }

    function test_K12a_RaddExcludesHusband() public view {
        _expect(_faraid(false, hex"0005", 0, false), hex"0101", 2, 2);
    }

    function test_K12b_RaddIncludesHusband() public view {
        _expect(_faraid(false, hex"0005", 0, true), hex"0302", 5, 6);
    }

    function test_K13_TwoWives() public view {
        _expect(_faraid(true, hex"010102", 0, false), hex"01010e", 16, 0);
    }

    function test_K14_MotherOnly() public view {
        _expect(_faraid(true, hex"05", 0, false), hex"01", 1, 2);
    }

    function test_K15_TwoDaughters() public view {
        _expect(_faraid(true, hex"0303", 0, false), hex"0101", 2, 2);
    }

    function test_K16_WifeOnlyWithRadd() public view {
        _expect(_faraid(true, hex"01", 0, true), hex"01", 1, 6);
    }

    function test_X1_WifeOnlyWithoutRadd() public {
        _expectInvalid(_faraid(true, hex"01", 0, false), FaraidLib.UnsupportedCase.selector, 2);
    }

    function test_X2_SiblingWouldInherit() public {
        _expectInvalid(_faraid(true, hex"01", 1, false), FaraidLib.UnsupportedCase.selector, 1);
    }

    function test_X3_HusbandForMaleDecedent() public {
        _expectInvalid(_faraid(true, hex"0002", 0, false), FaraidLib.InvalidFamily.selector, 1);
    }

    function test_X4_FiveWives() public {
        _expectInvalid(_faraid(true, hex"010101010102", 0, false), FaraidLib.InvalidFamily.selector, 4);
    }

    function test_X5_OtherRelatives() public {
        SharesLib.Config memory config = _faraid(true, hex"0102", 0, false);
        config.faraid.otherRelatives = true;
        _expectInvalid(config, FaraidLib.UnsupportedCase.selector, 3);
    }

    function test_X6_OnlySiblings() public {
        _expectInvalid(_faraid(true, hex"", 2, false), FaraidLib.UnsupportedCase.selector, 4);
    }

    function _expect(SharesLib.Config memory config, bytes memory numbers, uint256 denominator, uint8 flags)
        private
        view
    {
        (SharesLib.Distribution memory split, uint256[] memory shares, uint8 gotFlags, bytes32 hash) =
            registry.previewDistribution(config);
        assertEq(gotFlags, flags, "template flags");
        assertEq(hash, keccak256(abi.encode(split)), "commitment");
        assertEq(shares.length, numbers.length);
        (, uint256[] memory amounts) = SharesLib.amounts(split, denominator * 1 ether);
        uint256 total;
        for (uint256 i; i < shares.length; ++i) {
            uint256 number = uint8(numbers[i]);
            assertEq(split.weights[i] * denominator, number * split.scale, "exact fraction");
            assertEq(amounts[i], number * 1 ether, "exact amount");
            total += shares[i];
        }
        assertEq(total, 1 ether, "WAD shares sum to one");
    }

    function _expectInvalid(SharesLib.Config memory config, bytes4 selector, uint8 code) private {
        vm.expectRevert(abi.encodeWithSelector(selector, code));
        registry.previewDistribution(config);
    }

    function _config(bytes memory roles) private pure returns (SharesLib.Config memory config) {
        config.heirs = new SharesLib.Heir[](roles.length);
        for (uint256 i; i < roles.length; ++i) {
            config.heirs[i] = SharesLib.Heir(address(uint160(100 + i)), 0, FaraidLib.Relation(uint8(roles[i])));
        }
    }

    function _custom() private pure returns (SharesLib.Config memory config) {
        config = _config(hex"0000");
        config.strategy = SharesLib.Strategy.Custom;
        config.heirs[0].share = 0.25 ether;
        config.heirs[1].share = 0.75 ether;
    }

    function _faraid(bool male, bytes memory roles, uint8 siblings, bool radd)
        private
        pure
        returns (SharesLib.Config memory config)
    {
        config = _config(roles);
        config.strategy = SharesLib.Strategy.Faraid;
        config.faraid = SharesLib.FaraidOptions(male, siblings, false, radd);
    }
}
