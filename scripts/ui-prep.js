#!/usr/bin/env node
/**
 * Prepares a funded throwaway payer for the browser UI test (scripts/ui-test.py).
 * Fork-only: impersonates a real tUSD8 holder on the local fork to fund a
 * fresh wallet, then writes {address, privateKey} to /tmp/ui-test-payer.json.
 * The key belongs to a random wallet that exists only inside the local fork;
 * it is never committed and never used on any live network.
 */
"use strict";

const fs = require("fs");
const { ethers } = require("ethers");

const FORK_RPC = process.env.FORK_RPC || "http://127.0.0.1:8545";
const TUSD8 = "0x456569838f1d43009A91ebA4263147Afd7233483";
const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];

async function main() {
  const provider = new ethers.JsonRpcProvider(FORK_RPC);
  const net = await provider.getNetwork();
  if (Number(net.chainId) !== 44005) throw new Error("fork chainId is not 44005");
  const token = new ethers.Contract(TUSD8, ERC20_ABI, provider);

  // Reuse the known large holder discovered by fork-verify (real forked state).
  const holder = "0x4551b2a3de4f43e6613e23edf798ab4fb0211564";
  const bal = Number(await token.balanceOf(holder));
  if (bal < 50_000000) throw new Error("holder balance too low on this fork instance: " + bal);
  await provider.send("hardhat_impersonateAccount", [holder]);
  await provider.send("hardhat_setBalance", [holder, "0x" + (10n ** 18n).toString(16)]);

  const payer = ethers.Wallet.createRandom();
  const data = token.interface.encodeFunctionData("transfer", [payer.address, 50_000000]);
  const hash = await provider.send("eth_sendTransaction", [{ from: holder, to: TUSD8, data }]);
  const rcpt = await provider.waitForTransaction(hash);
  if (!rcpt || rcpt.status !== 1) throw new Error("funding transfer failed");
  await provider.send("hardhat_setBalance", [payer.address, "0x" + (10n ** 18n).toString(16)]);

  fs.writeFileSync("/tmp/ui-test-payer.json", JSON.stringify({ address: payer.address, privateKey: payer.privateKey }, null, 2), { mode: 0o600 });
  console.log("UI payer funded on fork:", payer.address, "(50.00 tUSD8, funding tx " + hash + ")");
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
