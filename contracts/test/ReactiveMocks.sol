// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

import {IPayer} from "@reactive/interfaces/IPayer.sol";
import {IReactive} from "@reactive/interfaces/IReactive.sol";
import {ISystemContract} from "@reactive/interfaces/ISystemContract.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockToken is ERC20 {
    constructor() ERC20("Demo token", "DEMO") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract MockProvider {
    mapping(address => uint256) public debt;
    mapping(address => uint256) public reserves;

    receive() external payable {
        _credit(msg.sender);
    }

    function depositTo(address target) external payable {
        _credit(target);
    }

    function setDebt(address target, uint256 amount) external {
        debt[target] = amount;
    }

    function charge(address target, uint256 amount) external {
        debt[target] = amount;
        IPayer(payable(target)).pay(amount);
    }

    function _credit(address target) private {
        uint256 outstanding = debt[target];
        if (msg.value > outstanding) {
            reserves[target] += msg.value - outstanding;
            debt[target] = 0;
        } else {
            debt[target] = outstanding - msg.value;
        }
    }
}

contract MockCallbackProxy is MockProvider {
    function deliver(address recipient, address reactive, uint64 gasLimit, bytes calldata payload)
        external
        returns (bool)
    {
        bytes memory callData = payload;
        assembly ("memory-safe") {
            mstore(add(callData, 36), reactive)
        }
        // The live testnet proxies reserve 80,000 for accounting plus a payment gas budget.
        (bool ok,) = recipient.call{gas: gasLimit - 130_000}(callData);
        return ok;
    }
}

contract MockSystem is MockProvider {
    mapping(bytes32 => bool) private _subscriptions;
    bool public rejectRequests;
    bool public burnSubscriptions;
    uint256 public rejectedTopic;

    event MockCallback(uint256 indexed chainId, address indexed recipient, uint64 gasLimit, bytes payload);

    error MockFailure();

    function setRejectRequests(bool reject) external {
        rejectRequests = reject;
    }

    function setRejectedTopic(uint256 topic) external {
        rejectedTopic = topic;
    }

    function setBurnSubscriptions(bool burn) external {
        burnSubscriptions = burn;
    }

    function subscribe(uint256 chainId, address emitter, uint256 topic0, uint256 topic1, uint256 topic2, uint256 topic3)
        external
    {
        if (burnSubscriptions) {
            assembly ("memory-safe") {
                invalid()
            }
        }
        if (topic0 == rejectedTopic) revert MockFailure();
        _subscriptions[_key(msg.sender, chainId, emitter, topic0, topic1, topic2, topic3)] = true;
    }

    function unsubscribe(
        uint256 chainId,
        address emitter,
        uint256 topic0,
        uint256 topic1,
        uint256 topic2,
        uint256 topic3
    ) external {
        delete _subscriptions[_key(msg.sender, chainId, emitter, topic0, topic1, topic2, topic3)];
    }

    function subscribed(
        address listener,
        uint256 chainId,
        address emitter,
        uint256 topic0,
        uint256 topic1,
        uint256 topic2,
        uint256 topic3
    ) external view returns (bool) {
        return _subscriptions[_key(listener, chainId, emitter, topic0, topic1, topic2, topic3)];
    }

    function requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0 calldata config) external {
        if (rejectRequests) revert MockFailure();
        emit MockCallback(config.chainId, config.recipient, config.gasLimit, config.payload);
    }

    function dispatch(IReactive listener, IReactive.LogRecord calldata log) external returns (bool, uint256) {
        bytes memory input = abi.encodeCall(IReactive.react, (log));
        uint256 start = gasleft();
        (bool ok,) = address(listener).call{gas: 900_000}(input);
        return (ok, start - gasleft());
    }

    function _key(
        address listener,
        uint256 chainId,
        address emitter,
        uint256 topic0,
        uint256 topic1,
        uint256 topic2,
        uint256 topic3
    ) private pure returns (bytes32) {
        return keccak256(abi.encode(listener, chainId, emitter, topic0, topic1, topic2, topic3));
    }
}
