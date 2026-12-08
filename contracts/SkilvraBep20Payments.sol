// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Payment {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
    function decimals() external view returns (uint8);
}

/// @title Skilvra BEP-20 completed-work payments
/// @notice Buyer pays only after reviewing and approving delivered work.
///         The contract atomically splits USDT between seller and platform treasury;
///         it never takes custody of the payment.
/// @dev Deployment is restricted to BNB Smart Chain testnet (97). Chain 84532 is
///      additionally allowed only for the existing local Hardhat test environment.
contract SkilvraBep20Payments {
    uint16 public constant MAX_FEE_BPS = 800;
    uint16 public constant BPS_DENOMINATOR = 10_000;

    IERC20Payment public immutable paymentToken;
    address public immutable feeRecipient;
    address public owner;
    uint8 public immutable tokenDecimals;

    mapping(address => uint16) public sellerFeeBps;
    mapping(address => bool) public sellerFeeConfigured;
    mapping(bytes32 => bool) public paidWorkIds;

    uint256 private unlocked = 1;

    event SellerFeeUpdated(address indexed seller, uint16 feeBps);
    event WorkPaid(
        bytes32 indexed workId,
        address indexed buyer,
        address indexed seller,
        uint256 grossAmount,
        uint256 sellerAmount,
        uint256 platformFee,
        uint16 feeBps
    );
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

    constructor(address tokenAddress, address feeRecipientAddress) {
        require(block.chainid == 97 || block.chainid == 84532, "TESTNET_ONLY");
        require(tokenAddress != address(0) && tokenAddress.code.length > 0, "INVALID_TOKEN");
        require(feeRecipientAddress != address(0), "ZERO_FEE_RECIPIENT");

        uint8 decimals_ = IERC20Payment(tokenAddress).decimals();
        require(decimals_ == 6 || decimals_ == 18, "UNSUPPORTED_TOKEN_DECIMALS");

        paymentToken = IERC20Payment(tokenAddress);
        feeRecipient = feeRecipientAddress;
        tokenDecimals = decimals_;
        owner = msg.sender;
        emit OwnershipTransferred(address(0), msg.sender);
    }

    /// @notice Set the seller's marketplace plan fee. 800 = Starter (8%),
    ///         200 = Pro (2%), and 0 = Studio (0%).
    function setSellerFeeBps(address seller, uint16 feeBps) external onlyOwner {
        require(seller != address(0), "ZERO_SELLER");
        require(feeBps <= MAX_FEE_BPS, "FEE_TOO_HIGH");
        sellerFeeBps[seller] = feeBps;
        sellerFeeConfigured[seller] = true;
        emit SellerFeeUpdated(seller, feeBps);
    }

    /// @notice Unconfigured sellers use the Starter fee (8%) by default.
    function getSellerFeeBps(address seller) public view returns (uint16) {
        return sellerFeeConfigured[seller] ? sellerFeeBps[seller] : 800;
    }

    /// @notice Buyer calls this only after the seller has marked work delivered
    ///         and the buyer has reviewed and approved it in Skilvra.
    /// @dev The UI must bind workId to the accepted request/offer and verify the
    ///      seller wallet. Token approval for this contract is required first.
    function payAfterApproval(bytes32 workId, address seller, uint256 grossAmount)
        external
        nonReentrant
    {
        require(workId != bytes32(0), "INVALID_WORK_ID");
        require(!paidWorkIds[workId], "ALREADY_PAID");
        require(seller != address(0) && seller != msg.sender, "INVALID_SELLER");
        require(grossAmount > 0, "INVALID_AMOUNT");

        uint16 feeBps = getSellerFeeBps(seller);
        uint256 platformFee = (grossAmount * feeBps) / BPS_DENOMINATOR;
        uint256 sellerAmount = grossAmount - platformFee;
        paidWorkIds[workId] = true;

        _safeTransferFrom(msg.sender, seller, sellerAmount);
        if (platformFee > 0) {
            _safeTransferFrom(msg.sender, feeRecipient, platformFee);
        }

        emit WorkPaid(workId, msg.sender, seller, grossAmount, sellerAmount, platformFee, feeBps);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "ZERO_OWNER");
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function _safeTransferFrom(address from, address to, uint256 amount) private {
        (bool ok, bytes memory data) = address(paymentToken).call(
            abi.encodeWithSelector(IERC20Payment.transferFrom.selector, from, to, amount)
        );
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "TOKEN_TRANSFER_FAILED");
    }
}
