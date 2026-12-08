import assert from "node:assert/strict";
import hre from "hardhat";
const { ethers } = hre;

describe("SkilvraBep20Payments", function () {
  async function setup() {
    const [owner, buyer, seller, treasury, other] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockBep20");
    const token = await Token.deploy(18);
    const Payments = await ethers.getContractFactory("SkilvraBep20Payments");
    const payments = await Payments.deploy(await token.getAddress(), treasury.address);
    const amount = ethers.parseUnits("100", 18);
    await token.mint(buyer.address, amount * 4n);
    await token.connect(buyer).approve(await payments.getAddress(), amount * 4n);
    return { owner, buyer, seller, treasury, other, token, payments, amount };
  }

  it("defaults unconfigured sellers to Starter 8%", async function () {
    const { seller, payments } = await setup();
    assert.equal(await payments.getSellerFeeBps(seller.address), 800n);
  });

  it("splits Starter 8% fee after buyer approval", async function () {
    const { buyer, seller, treasury, token, payments, amount } = await setup();
    await payments.setSellerFeeBps(seller.address, 800);
    const workId = ethers.id("request-offer-starter");
    await payments.connect(buyer).payAfterApproval(workId, seller.address, amount);
    assert.equal(await token.balanceOf(seller.address), ethers.parseUnits("92", 18));
    assert.equal(await token.balanceOf(treasury.address), ethers.parseUnits("8", 18));
    assert.equal(await payments.paidWorkIds(workId), true);
  });

  it("splits Pro 2% fee", async function () {
    const { buyer, seller, treasury, token, payments, amount } = await setup();
    await payments.setSellerFeeBps(seller.address, 200);
    await payments.connect(buyer).payAfterApproval(ethers.id("request-offer-pro"), seller.address, amount);
    assert.equal(await token.balanceOf(seller.address), ethers.parseUnits("98", 18));
    assert.equal(await token.balanceOf(treasury.address), ethers.parseUnits("2", 18));
  });

  it("sends the full amount to Studio seller at 0% fee", async function () {
    const { buyer, seller, treasury, token, payments, amount } = await setup();
    await payments.setSellerFeeBps(seller.address, 0);
    await payments.connect(buyer).payAfterApproval(ethers.id("request-offer-studio"), seller.address, amount);
    assert.equal(await token.balanceOf(seller.address), amount);
    assert.equal(await token.balanceOf(treasury.address), 0n);
  });

  it("prevents duplicate work payments", async function () {
    const { buyer, seller, payments, amount } = await setup();
    const workId = ethers.id("one-payment-only");
    await payments.connect(buyer).payAfterApproval(workId, seller.address, amount);
    await assert.rejects(payments.connect(buyer).payAfterApproval(workId, seller.address, amount), /ALREADY_PAID/);
  });

  it("allows only the owner to set fees and caps them at 8%", async function () {
    const { owner, seller, other, payments } = await setup();
    await assert.rejects(payments.connect(other).setSellerFeeBps(seller.address, 200), /NOT_OWNER/);
    await assert.rejects(payments.connect(owner).setSellerFeeBps(seller.address, 801), /FEE_TOO_HIGH/);
  });

  it("rejects zero amount and insufficient allowance", async function () {
    const { buyer, seller, payments } = await setup();
    await assert.rejects(payments.connect(buyer).payAfterApproval(ethers.id("zero"), seller.address, 0), /INVALID_AMOUNT/);
    await assert.rejects(payments.connect(buyer).payAfterApproval(ethers.id("unapproved"), seller.address, ethers.parseUnits("999", 18)));
  });

  it("accepts only 6 or 18 decimal tokens", async function () {
    const Token = await ethers.getContractFactory("MockBep20");
    const token = await Token.deploy(8);
    const [, , , treasury] = await ethers.getSigners();
    const Payments = await ethers.getContractFactory("SkilvraBep20Payments");
    await assert.rejects(Payments.deploy(await token.getAddress(), treasury.address), /UNSUPPORTED_TOKEN_DECIMALS/);
  });
});
