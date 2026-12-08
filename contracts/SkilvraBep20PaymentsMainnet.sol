// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ISkilvraUsdt {
    function decimals() external view returns (uint8);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/// @title Skilvra BNB Smart Chain mainnet USDT payment splitter
/// @notice Direct buyer-to-seller settlement after buyer approval. This is NOT escrow.
/// @dev Production chain and token are pinned. Have this contract independently audited
///      before deployment; the local chain ID exception is only for isolated Hardhat tests.
contract SkilvraBep20PaymentsMainnet {
    uint256 public constant BSC_MAINNET_CHAIN_ID = 56;
    address public constant USDT = 0x55d398326f99059fF775485246999027B3197955;
    address public constant FEE_RECIPIENT = 0xa8EDA4D53c1c0B1f13d0268B7Ebf82153b2a3E58;
    uint16 public constant MAX_FEE_BPS = 800;
    uint16 public constant BPS_DENOMINATOR = 10_000;

    ISkilvraUsdt public immutable paymentToken;
    address public owner;
    mapping(address => uint16) public sellerFeeBps;
    mapping(address => bool) public sellerFeeConfigured;
    mapping(bytes32 => bool) public paidWorkIds;
    uint256 private unlocked = 1;

    event SellerFeeUpdated(address indexed seller, uint16 feeBps);
    event WorkPaid(bytes32 indexed workId, address indexed buyer, address indexed seller,
        uint256 grossAmount, uint256 sellerAmount, uint256 platformFee, uint16 feeBps);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "NOT_OWNER");
        _;
    }

    modifier nonReentrant() {
        require(unlocked == 1, "REENTRANCY");
        unlocked = 2;
        _;
        unlocked = 1;
    }

    constructor() {
        require(block.chainid == BSC_MAINNET_CHAIN_ID || block.chainid == 84532, "WRONG_CHAIN");
        require(USDT.code.length > 0, "USDT_NOT_DEPLOYED");
        require(ISkilvraUsdt(USDT).decimals() == 18, "UNEXPECTED_USDT_DECIMALS");
        paymentToken = ISkilvraUsdt(USDT);
        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    function getSellerFeeBps(address seller) public view returns (uint16) {
        return sellerFeeConfigured[seller] ? sellerFeeBps[seller] : 800;
    }

    function setSellerFeeBps(address seller, uint16 feeBps) external onlyOwner {
        require(seller != address(0), "ZERO_SELLER");
        require(feeBps <= MAX_FEE_BPS, "FEE_TOO_HIGH");
        sellerFeeBps[seller] = feeBps;
        sellerFeeConfigured[seller] = true;
        emit SellerFeeUpdated(seller, feeBps);
    }

    function payAfterApproval(bytes32 workId, address seller, uint256 grossAmount, uint256 validUntil)
        external nonReentrant
    {
        require(workId != bytes32(0), "INVALID_WORK_ID");
        require(!paidWorkIds[workId], "ALREADY_PAID");
        require(seller != address(0) && seller != msg.sender, "INVALID_SELLER");
        require(grossAmount > 0, "INVALID_AMOUNT");
        require(block.timestamp <= validUntil, "PAYMENT_INTENT_EXPIRED");

        uint16 feeBps = getSellerFeeBps(seller);
        uint256 fee = (grossAmount * feeBps) / BPS_DENOMINATOR;
        uint256 sellerNet = grossAmount - fee;
        paidWorkIds[workId] = true;

        _safeTransferFrom(msg.sender, seller, sellerNet);
        if (fee > 0) _safeTransferFrom(msg.sender, FEE_RECIPIENT, fee);
        emit WorkPaid(workId, msg.sender, seller, grossAmount, sellerNet, fee, feeBps);
    }

    function transferOwnership(address nextOwner) external onlyOwner {
        require(nextOwner != address(0), "ZERO_OWNER");
        emit OwnershipTransferred(owner, nextOwner);
        owner = nextOwner;
    }

    function _safeTransferFrom(address from, address to, uint256 amount) private {
        (bool ok, bytes memory data) = address(paymentToken).call(
            abi.encodeWithSelector(ISkilvraUsdt.transferFrom.selector, from, to, amount)
        );
        require(ok && (data.length == 0 || (data.length >= 32 && abi.decode(data, (bool)))),
            "USDT_TRANSFER_FAILED");
    }
}
