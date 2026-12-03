// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {AbstractCallback} from "@reactive/base/AbstractCallback.sol";
import {IPayable} from "@reactive/interfaces/IPayable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SharesLib} from "./SharesLib.sol";
import {Network} from "./Network.sol";

interface ICallbackReserves {
    function depositTo(address recipient) external payable;
}

abstract contract CallbackVault is AbstractCallback, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 private constant DEFER_GAS_PER_RECIPIENT = 30_000;
    uint256 private constant PUSH_GAS_RESERVE = 75_000;
    uint256 private constant COLLECT_GAS = 120_000;

    struct Params {
        address owner;
        address reactiveSender;
        bytes32 planId;
        SharesLib.Distribution split;
        address[] tokens;
    }

    address public immutable owner;
    bytes32 public immutable planId;
    bytes32 public immutable distributionHash;

    address[] private _tokens;
    SharesLib.Distribution private _distribution;
    mapping(address token => mapping(address recipient => uint256)) public deferred;

    event AssetPaid(address indexed token, address indexed recipient, uint256 amount, bool deferred);
    event DeferredWithdrawn(address indexed token, address indexed recipient, address indexed to, uint256 amount);
    event OwnerAssetsCollected(address indexed token, uint256 amount);

    error NotOwner();
    error NotSelf();
    error AssetNotAllowed();
    error VaultClosed();
    error InvalidAddress();
    error NativeTransferFailed();
    error NothingToWithdraw();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address proxy, Params memory params) AbstractCallback(IPayable(payable(proxy)), params.reactiveSender) {
        if (params.owner == address(0) || params.reactiveSender == address(0)) revert InvalidAddress();
        owner = params.owner;
        planId = params.planId;
        distributionHash = SharesLib.commitment(params.split);
        _distribution = params.split;
        _tokens = params.tokens;
    }

    /// @notice A deposit from the owner also counts as proof of life.
    receive() external payable override {
        if (!_acceptsDeposits()) revert VaultClosed();
        if (msg.sender == owner) _onOwnerActivity();
    }

    function depositToken(address token, uint256 amount) external nonReentrant {
        if (!_acceptsDeposits()) revert VaultClosed();
        if (token == address(0) || !_supports(token)) revert AssetNotAllowed();
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        if (msg.sender == owner) _onOwnerActivity();
    }

    /// @notice Sends fee funding directly to this vault's reserves at the callback proxy.
    function fundCallbacks() public payable {
        ICallbackReserves(address(_SERVICE_PROVIDER)).depositTo{value: msg.value}(address(this));
        if (msg.sender == owner && _acceptsDeposits()) _onOwnerActivity();
    }

    /// @notice Tokens the payout can collect from the owner's own wallet: the smaller of allowance and balance.
    /// @dev The owner keeps these tokens and can spend them or revoke the allowance at any time.
    function pledged(address token) public view returns (uint256) {
        if (token == address(0) || !_supports(token)) return 0;
        uint256 allowance = IERC20(token).allowance(owner, address(this));
        uint256 balance = IERC20(token).balanceOf(owner);
        return allowance < balance ? allowance : balance;
    }

    /// @dev Isolates the collection so a revoked allowance or a failing token cannot block the payout.
    function collectFromOwner(address token) external returns (uint256 amount) {
        if (msg.sender != address(this)) revert NotSelf();
        amount = pledged(token);
        if (amount != 0) IERC20(token).safeTransferFrom(owner, address(this), amount);
    }

    function coverDebt() external {
        _coverDebt();
    }

    function vaultTokens() external view returns (address[] memory) {
        return _tokens;
    }

    function distribution() external view returns (SharesLib.Distribution memory) {
        return _distribution;
    }

    function previewPayout(uint256 balance)
        external
        view
        returns (uint256 bequestAmount, uint256[] memory heirAmounts)
    {
        return SharesLib.amounts(_distribution, balance);
    }

    /// @notice Recipients whose automatic transfer failed can withdraw to another address.
    function withdrawDeferred(address token, address payable to) external nonReentrant {
        if (to == address(0)) revert InvalidAddress();
        uint256 amount = deferred[token][msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        delete deferred[token][msg.sender];
        _send(token, to, amount);
        emit DeferredWithdrawn(token, msg.sender, to, amount);
    }

    /// @dev Isolates a token transfer so a reverted push can be recorded as a debt to the heir.
    function pushToken(address token, address to, uint256 amount) external {
        if (msg.sender != address(this)) revert NotSelf();
        IERC20(token).safeTransfer(to, amount);
    }

    function _acceptsDeposits() internal view virtual returns (bool);

    /// @dev Called when the owner deposits or funds fees, as a sign of life.
    function _onOwnerActivity() internal virtual;

    function _supports(address token) internal view returns (bool) {
        if (token == address(0)) return true;
        for (uint256 i; i < _tokens.length; ++i) {
            if (_tokens[i] == token) return true;
        }
        return false;
    }

    function _send(address token, address payable to, uint256 amount) internal {
        if (token == address(0)) {
            (bool ok,) = to.call{value: amount}("");
            if (!ok) revert NativeTransferFailed();
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
    }

    function _distribute() internal {
        SharesLib.Distribution memory split = _distribution;
        uint256 tokenCount = _tokens.length;
        uint256 recipients = split.heirs.length + 1;
        _distributeAsset(split, address(0), address(this).balance, tokenCount * recipients);
        for (uint256 i; i < tokenCount; ++i) {
            address token = _tokens[i];
            uint256 later = (tokenCount - i - 1) * recipients;
            _collect(token, (later + recipients) * DEFER_GAS_PER_RECIPIENT + PUSH_GAS_RESERVE);
            _distributeAsset(split, token, IERC20(token).balanceOf(address(this)), later);
        }
    }

    /// @dev Pulls the owner's pledged wallet balance into the vault right before it is split.
    function _collect(address token, uint256 keep) private {
        if (gasleft() < keep + COLLECT_GAS) return;
        try this.collectFromOwner{gas: COLLECT_GAS}(token) returns (uint256 amount) {
            if (amount != 0) emit OwnerAssetsCollected(token, amount);
        } catch {}
    }

    function _distributeAsset(
        SharesLib.Distribution memory split,
        address token,
        uint256 balance,
        uint256 laterRecipients
    ) private {
        if (balance == 0) return;
        (uint256 bequestAmount, uint256[] memory heirAmounts) = SharesLib.amounts(split, balance);
        uint256 remaining = laterRecipients + heirAmounts.length;
        _payRecipient(token, split.bequest.recipient, bequestAmount, remaining);
        for (uint256 i; i < heirAmounts.length; ++i) {
            _payRecipient(token, split.heirs[i], heirAmounts[i], --remaining);
        }
    }

    function _payRecipient(address token, address recipient, uint256 amount, uint256 laterRecipients) private {
        if (amount == 0) return;
        // Budget for recording every remaining allocation if push transfers exhaust their gas.
        uint256 minimum = (laterRecipients + 1) * DEFER_GAS_PER_RECIPIENT + PUSH_GAS_RESERVE;
        bool sent = gasleft() > minimum && _tryPush(token, recipient, amount);
        if (!sent) deferred[token][recipient] += amount;
        emit AssetPaid(token, recipient, amount, !sent);
    }

    function _tryPush(address token, address recipient, uint256 amount) private returns (bool) {
        if (token == address(0)) {
            (bool sent,) = payable(recipient).call{value: amount, gas: 20_000}("");
            return sent;
        }
        // USDC-style proxied tokens need more than 55k gas when the recipient has no balance yet.
        try this.pushToken{gas: 80_000}(token, recipient, amount) {
            return true;
        } catch {
            return false;
        }
    }
}
