import assert from "node:assert/strict";
import hre from "hardhat";
const { ethers } = hre;

describe("OryvekaUsdcEscrow", function () {
  async function setup() {
    const [buyer, seller, arbiter, feeRecipient, outsider] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockUsdc");
    const token = await Token.deploy();
    const Escrow = await ethers.getContractFactory("OryvekaUsdcEscrow");
    const escrow = await Escrow.deploy(await token.getAddress(), arbiter.address, feeRecipient.address, 200);
    const amount = ethers.parseUnits("100", 6);
    await token.mint(buyer.address, amount * 3n);
    await token.connect(buyer).approve(await escrow.getAddress(), amount * 3n);
    return { buyer, seller, arbiter, feeRecipient, outsider, token, escrow, amount };
  }

  it("holds funds and releases seller net plus platform fee after buyer approval", async function () {
    const { buyer, seller, feeRecipient, token, escrow, amount } = await setup();
    const id = ethers.id("booking-1");
    await escrow.connect(buyer).createAndFund(id, seller.address, amount);
    await escrow.connect(seller).accept(id);
    await escrow.connect(seller).markDelivered(id);
    await escrow.connect(buyer).release(id);
    assert.equal(await token.balanceOf(seller.address), ethers.parseUnits("98", 6));
    assert.equal(await token.balanceOf(feeRecipient.address), ethers.parseUnits("2", 6));
    assert.equal((await escrow.escrows(id)).status, 5n);
  });

  it("allows buyer refund only before seller acceptance", async function () {
    const { buyer, seller, token, escrow, amount } = await setup();
    const id = ethers.id("booking-2");
    await escrow.connect(buyer).createAndFund(id, seller.address, amount);
    await escrow.connect(buyer).refundBeforeAcceptance(id);
    assert.equal(await token.balanceOf(buyer.address), amount * 3n);
    assert.equal((await escrow.escrows(id)).status, 6n);
  });

  it("restricts dispute resolution to arbiter and splits disputed funds correctly", async function () {
    const { buyer, seller, arbiter, feeRecipient, outsider, token, escrow, amount } = await setup();
    const id = ethers.id("booking-3");
    await escrow.connect(buyer).createAndFund(id, seller.address, amount);
    await escrow.connect(seller).accept(id);
    await escrow.connect(buyer).dispute(id);
    await assert.rejects(escrow.connect(outsider).resolveDispute(id, 5000));
    await escrow.connect(arbiter).resolveDispute(id, 5000);
    assert.equal(await token.balanceOf(seller.address), ethers.parseUnits("49", 6));
    assert.equal(await token.balanceOf(feeRecipient.address), ethers.parseUnits("1", 6));
    assert.equal(await token.balanceOf(buyer.address), ethers.parseUnits("250", 6));
    assert.equal((await escrow.escrows(id)).status, 7n);
  });

  it("rejects duplicate booking IDs and release before delivery", async function () {
    const { buyer, seller, escrow, amount } = await setup();
    const id = ethers.id("booking-4");
    await escrow.connect(buyer).createAndFund(id, seller.address, amount);
    await assert.rejects(escrow.connect(buyer).createAndFund(id, seller.address, amount));
    await assert.rejects(escrow.connect(buyer).release(id));
  });
});
