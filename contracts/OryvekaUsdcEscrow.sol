// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Escrow {
    function transfer(address to, uint256 value) external returns (bool);
    function transferFrom(address from, address to, uint256 value) external returns (bool);
}

/// @title Oryveka USDC Escrow
/// @notice Non-upgradeable, single-booking escrow. Deploy only to Base Sepolia
///         for the initial test phase. No mainnet deployment is enabled here.
contract OryvekaUsdcEscrow {
    enum Status { None, Funded, Accepted, Delivered, Disputed, Released, Refunded, Resolved }

    struct Escrow {
        address buyer;
        address seller;
        uint128 amount;
        Status status;
    }

    IERC20Escrow public immutable usdc;
    address public immutable arbiter;
    address public immutable feeRecipient;
    uint16 public immutable feeBps;
    mapping(bytes32 => Escrow) public escrows;

    uint256 private unlocked = 1;

    event EscrowFunded(bytes32 indexed bookingId, address indexed buyer, address indexed seller, uint256 amount);
    event EscrowAccepted(bytes32 indexed bookingId);
    event EscrowDelivered(bytes32 indexed bookingId);
    event EscrowDisputed(bytes32 indexed bookingId, address indexed raisedBy);
    event EscrowReleased(bytes32 indexed bookingId, uint256 sellerAmount, uint256 platformFee);
    event EscrowRefunded(bytes32 indexed bookingId, uint256 buyerAmount);
    event DisputeResolved(bytes32 indexed bookingId, uint256 sellerGross, uint256 buyerRefund, uint256 platformFee);

    modifier nonReentrant() {
        require(unlocked == 1, "REENTRANCY");
        unlocked = 2;
        _;
        unlocked = 1;
    }

    modifier onlyArbiter() {
        require(msg.sender == arbiter, "NOT_ARBITER");
        _;
    }

    constructor(address usdcAddress, address arbiterAddress, address feeRecipientAddress, uint16 feeBps_) {
        require(block.chainid == 84532, "TESTNET_ONLY");
        require(usdcAddress != address(0) && arbiterAddress != address(0) && feeRecipientAddress != address(0), "ZERO_ADDRESS");
        require(feeBps_ <= 1000, "FEE_TOO_HIGH");
        usdc = IERC20Escrow(usdcAddress);
        arbiter = arbiterAddress;
        feeRecipient = feeRecipientAddress;
        feeBps = feeBps_;
    }

    /// @notice Buyer creates and funds one escrow for a unique Oryveka booking ID.
    /// @dev USDC uses 6 decimals. amount is denominated in the token's smallest units.
    function createAndFund(bytes32 bookingId, address seller, uint128 amount) external nonReentrant {
        require(bookingId != bytes32(0), "INVALID_BOOKING");
        require(seller != address(0) && seller != msg.sender, "INVALID_SELLER");
        require(amount > 0, "INVALID_AMOUNT");
        require(escrows[bookingId].status == Status.None, "BOOKING_EXISTS");

        escrows[bookingId] = Escrow({
            buyer: msg.sender,
            seller: seller,
            amount: amount,
            status: Status.Funded
        });
        _safeTransferFrom(msg.sender, address(this), amount);
        emit EscrowFunded(bookingId, msg.sender, seller, amount);
    }

    function accept(bytes32 bookingId) external {
        Escrow storage e = escrows[bookingId];
        require(msg.sender == e.seller, "NOT_SELLER");
        require(e.status == Status.Funded, "BAD_STATUS");
        e.status = Status.Accepted;
        emit EscrowAccepted(bookingId);
    }

    function markDelivered(bytes32 bookingId) external {
        Escrow storage e = escrows[bookingId];
        require(msg.sender == e.seller, "NOT_SELLER");
        require(e.status == Status.Accepted, "BAD_STATUS");
        e.status = Status.Delivered;
        emit EscrowDelivered(bookingId);
    }

    function release(bytes32 bookingId) external nonReentrant {
        Escrow storage e = escrows[bookingId];
        require(msg.sender == e.buyer, "NOT_BUYER");
        require(e.status == Status.Delivered, "NOT_DELIVERED");
        e.status = Status.Released;
        _paySeller(e, bookingId, e.amount);
    }

    function refundBeforeAcceptance(bytes32 bookingId) external nonReentrant {
        Escrow storage e = escrows[bookingId];
        require(msg.sender == e.buyer, "NOT_BUYER");
        require(e.status == Status.Funded, "NOT_REFUNDABLE");
        e.status = Status.Refunded;
        _safeTransfer(e.buyer, e.amount);
        emit EscrowRefunded(bookingId, e.amount);
    }

    function dispute(bytes32 bookingId) external {
        Escrow storage e = escrows[bookingId];
        require(msg.sender == e.buyer || msg.sender == e.seller, "NOT_PARTY");
        require(e.status == Status.Accepted || e.status == Status.Delivered, "BAD_STATUS");
        e.status = Status.Disputed;
        emit EscrowDisputed(bookingId, msg.sender);
    }

    /// @notice Arbiter decides what percentage of the original amount is paid to seller.
    /// @param sellerShareBps 0 = full buyer refund; 10000 = full seller gross payout.
    function resolveDispute(bytes32 bookingId, uint16 sellerShareBps) external onlyArbiter nonReentrant {
        Escrow storage e = escrows[bookingId];
        require(e.status == Status.Disputed, "NOT_DISPUTED");
        require(sellerShareBps <= 10000, "INVALID_SHARE");
        e.status = Status.Resolved;

        uint256 sellerGross = (uint256(e.amount) * sellerShareBps) / 10000;
        uint256 buyerRefund = uint256(e.amount) - sellerGross;
        uint256 platformFee = (sellerGross * feeBps) / 10000;
        uint256 sellerNet = sellerGross - platformFee;

        if (sellerNet > 0) _safeTransfer(e.seller, sellerNet);
        if (platformFee > 0) _safeTransfer(feeRecipient, platformFee);
        if (buyerRefund > 0) _safeTransfer(e.buyer, buyerRefund);

        emit DisputeResolved(bookingId, sellerGross, buyerRefund, platformFee);
    }

    function _paySeller(Escrow storage e, bytes32 bookingId, uint256 gross) private {
        uint256 platformFee = (gross * feeBps) / 10000;
        uint256 sellerNet = gross - platformFee;
        if (sellerNet > 0) _safeTransfer(e.seller, sellerNet);
        if (platformFee > 0) _safeTransfer(feeRecipient, platformFee);
        emit EscrowReleased(bookingId, sellerNet, platformFee);
    }

    function _safeTransfer(address to, uint256 value) private {
        (bool ok, bytes memory data) = address(usdc).call(abi.encodeWithSelector(IERC20Escrow.transfer.selector, to, value));
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "USDC_TRANSFER_FAILED");
    }

    function _safeTransferFrom(address from, address to, uint256 value) private {
        (bool ok, bytes memory data) = address(usdc).call(abi.encodeWithSelector(IERC20Escrow.transferFrom.selector, from, to, value));
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "USDC_TRANSFER_FROM_FAILED");
    }
}
