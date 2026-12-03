#!/usr/bin/env node
/**
 * AevumPay Links — end-to-end verification on a LOCAL FORK of Aevum Testnet.
 *
 * Prerequisite: a Hardhat fork node on http://127.0.0.1:8545:
 *   npx hardhat node --config scripts/hardhat.config.js --port 8545
 *
 * What this does (everything stays inside the local fork — nothing is ever
 * sent to the real testnet):
 *   1. Asserts chainId 44005 and loads the hub wallet key from
 *      ~/workspace/elysium-work/wallet.json, deriving its address (the hub
 *      is the MERCHANT: it only receives; it never signs in this demo).
 *   2. Finds a real tUSD8 holder in the forked chain state and impersonates
 *      it (a fork-only Hardhat feature) to fund a fresh throwaway PAYER
 *      wallet with tUSD8; the payer also gets tQDAY gas via
 *      hardhat_setBalance.
 *   3. Builds a payment link with the exact scheme of the web app
 *      (due 25.00 tUSD8 + ref 4242 -> payable 25.004242).
 *   4. Starts the real agent cashier (agent/cashier.js) against the fork.
 *   5. The payer pays the link with a plain tUSD8.transfer(); a second,
 *      unmatched payment (ref 7777) follows.
 *   6. Waits for the cashier to acknowledge both payments, then verifies
 *      receipts, Transfer logs and balances independently.
 *   7. Writes demo/transcript.txt + demo/run-data.json with the real
 *      (fork) data for the demo video.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { ethers } = require("ethers");

const FORK_RPC = process.env.FORK_RPC || "http://127.0.0.1:8545";
const EXPECTED_CHAIN_ID = 44005;
const TUSD8 = "0x456569838f1d43009A91ebA4263147Afd7233483";
const HUB = "0x688485685188d6A2982E52582D15eF1E7C0DcaC5";
const WALLET_JSON = path.join(process.env.HOME, "workspace/elysium-work/wallet.json");
const ROOT = path.join(__dirname, "..");
const DEMO_DIR = path.join(ROOT, "demo");

const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];

const lines = [];
function log(s) {
  console.log(s);
  lines.push(s);
}
function fmt(micro) {
  const whole = Math.floor(micro / 1e6);
  const frac = micro % 1e6;
  const fracStr = String(frac).padStart(6, "0");
  return frac % 10000 === 0 ? `${whole}.${fracStr.slice(0, 2)}` : `${whole}.${fracStr}`;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  log("=== AevumPay Links — fork verification ===");
  log("Network: LOCAL FORK of QDay Aevum Testnet (Hardhat fork of https://rpc-test.qday.info)");
  log("Nothing in this run touches the real testnet.\n");

  const provider = new ethers.JsonRpcProvider(FORK_RPC);
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== EXPECTED_CHAIN_ID) {
    throw new Error(`chainId is ${network.chainId}, expected ${EXPECTED_CHAIN_ID}`);
  }
  log(`[1] chainId == 44005 ✓ (fork head block ${await provider.getBlockNumber()})`);

  // --- hub key loading check (merchant; receive-only in this demo) ---
  const walletData = JSON.parse(fs.readFileSync(WALLET_JSON, "utf8"));
  const hubWallet = new ethers.Wallet(walletData.private_key);
  if (hubWallet.address.toLowerCase() !== HUB.toLowerCase()) {
    throw new Error("hub key in wallet.json does not derive the hub address");
  }
  log(`[2] hub key loads from wallet.json and derives the hub address ✓`);
  log(`    merchant (hub): ${HUB}`);

  const token = new ethers.Contract(TUSD8, ERC20_ABI, provider);
  const [tName, tSymbol, tDec] = await Promise.all([token.name(), token.symbol(), token.decimals()]);
  log(`[3] token at ${TUSD8}: ${tName} (${tSymbol}, ${tDec} decimals) — the real tUSD8 contract state ✓`);

  const hubBalBefore = Number(await token.balanceOf(HUB));
  log(`    hub tUSD8 balance on fork before: ${fmt(hubBalBefore)}`);

  // --- find a real holder in forked state and impersonate (fork-only) ---
  log(`[4] scanning recent Transfer logs for a tUSD8 holder to impersonate (fork-only)…`);
  const head = await provider.getBlockNumber();
  const transferTopic = ethers.id("Transfer(address,address,uint256)");
  const candidateSet = new Set();
  // NOTE: the Aevum RPC caps eth_getLogs at a 1000-block range — chunk at 900.
  for (let b = head; b > head - 54000; b -= 900) {
    const logs = await provider.getLogs({
      address: TUSD8, topics: [transferTopic],
      fromBlock: Math.max(0, b - 899), toBlock: b,
    });
    for (const l of logs) {
      candidateSet.add("0x" + l.topics[1].slice(26)); // from
      candidateSet.add("0x" + l.topics[2].slice(26)); // to
    }
  }
  const candidates = [...candidateSet];
  let holder = null, holderBal = 0;
  for (const c of candidates) {
    const bal = Number(await token.balanceOf(c));
    if (bal >= 150_000000) { holder = c; holderBal = bal; break; }
  }
  if (!holder) throw new Error("no tUSD8 holder with >= 150 tUSD8 found in scanned range");
  log(`    holder found: ${holder} with ${fmt(holderBal)} tUSD8 (real forked state)`);

  await provider.send("hardhat_impersonateAccount", [holder]);
  await provider.send("hardhat_setBalance", [holder, "0x" + (10n ** 18n).toString(16)]);
  // NOTE: impersonated accounts do not appear in eth_accounts on this node,
  // so ethers' provider.getSigner() rejects them ("invalid account"). Send
  // the funding transfer as a raw eth_sendTransaction from the impersonated
  // account instead — same effect, fork-only.
  const impersonatedTransfer = async (toAddr, amount) => {
    const data = token.interface.encodeFunctionData("transfer", [toAddr, amount]);
    const hash = await provider.send("eth_sendTransaction", [{ from: holder, to: TUSD8, data }]);
    const rcpt = await provider.waitForTransaction(hash);
    if (!rcpt || rcpt.status !== 1) throw new Error("impersonated funding transfer failed");
    return { hash };
  };

  // --- fresh throwaway payer, funded on the fork only ---
  const payer = ethers.Wallet.createRandom().connect(provider);
  log(`[5] payer (fresh throwaway, fork-only): ${payer.address}`);
  const fundTx = await impersonatedTransfer(payer.address, 120_000000);
  await provider.send("hardhat_setBalance", [payer.address, "0x" + (10n ** 18n).toString(16)]);
  log(`    funded payer with 120.00 tUSD8 (funding tx ${fundTx.hash}) + 1 tQDAY gas, on the fork`);

  // --- build the payment link exactly like the web app ---
  const dueMicro = 25_000000, ref = 4242, memo = "Invoice #1042 — logo design";
  const payableMicro = dueMicro + ref;
  const link = `pay.html?to=${HUB}&pay=${payableMicro}&due=${dueMicro}&ref=${ref}&memo=${encodeURIComponent(memo)}`;
  log(`[6] payment link: ${link}`);
  log(`    payable amount: ${fmt(payableMicro)} tUSD8 (due ${fmt(dueMicro)} + ref 4242 in the micro-digits)`);

  const linksFile = path.join(DEMO_DIR, "links.json");
  fs.writeFileSync(linksFile, JSON.stringify([{ ref, dueMicro, memo, to: HUB }], null, 2));
  const cashierLog = path.join(DEMO_DIR, "payments-log.jsonl");
  if (fs.existsSync(cashierLog)) fs.unlinkSync(cashierLog);

  // --- start the real agent cashier against the fork ---
  const startBlock = await provider.getBlockNumber();
  log(`[7] starting agent cashier (follow mode) from block ${startBlock}…`);
  const cashier = spawn("node", [
    path.join(ROOT, "agent/cashier.js"),
    "--merchant", HUB,
    "--rpc", FORK_RPC,
    "--links", linksFile,
    "--log", cashierLog,
    "--from-block", String(startBlock),
    "--poll-ms", "1500",
  ], { stdio: ["ignore", "pipe", "pipe"] });
  process.on("exit", () => { try { cashier.kill("SIGTERM"); } catch (_) {} });
  let cashierOut = "";
  cashier.stdout.on("data", (d) => { cashierOut += d.toString(); });
  cashier.stderr.on("data", (d) => { cashierOut += d.toString(); });
  await sleep(4000);

  // --- payer pays the link (plain transfer, zero approvals) ---
  const tokenPayer = token.connect(payer);
  log(`[8] payer pays the link: transfer(${HUB}, ${payableMicro}) …`);
  const payTx = await tokenPayer.transfer(HUB, payableMicro);
  const payReceipt = await payTx.wait();
  log(`    payment tx: ${payTx.hash} (block ${payReceipt.blockNumber}, status ${payReceipt.status})`);

  // --- second payment: no issued link (ref 7777) ---
  const due2 = 10_000000, ref2 = 7777, payable2 = due2 + ref2;
  log(`[9] second payment without an issued link: ${fmt(payable2)} tUSD8 (ref 7777)…`);
  // Fetch the nonce explicitly: after the first mined transfer, ethers'
  // cached count can lag on the fork and reuse nonce 0.
  const nonce2 = await provider.getTransactionCount(payer.address, "latest");
  const payTx2 = await tokenPayer.transfer(HUB, payable2, { nonce: nonce2 });
  const payReceipt2 = await payTx2.wait();
  log(`    payment tx: ${payTx2.hash} (block ${payReceipt2.blockNumber}, status ${payReceipt2.status})`);

  // --- wait for the cashier to acknowledge both ---
  log(`[10] waiting for the agent cashier to acknowledge both payments…`);
  let acked = false;
  for (let i = 0; i < 40; i++) {
    await sleep(1500);
    const acks = (cashierOut.match(/✅ PAID/g) || []).length;
    if (acks >= 2) { acked = true; break; }
  }
  cashier.kill("SIGTERM");
  if (!acked) {
    log("---- cashier output ----\n" + cashierOut + "\n------------------------");
    throw new Error("cashier did not acknowledge both payments in time");
  }
  const ackLines = cashierOut.split("\n").filter((l) => l.includes("✅ PAID"));
  for (const l of ackLines) log(`    agent: ${l.replace("[cashier] ", "")}`);

  // --- independent verification ---
  log(`[11] independent verification:`);
  const vReceipt = await provider.getTransactionReceipt(payTx.hash);
  let vOk = false;
  for (const l of vReceipt.logs) {
    if (l.address.toLowerCase() !== TUSD8.toLowerCase()) continue;
    const parsed = token.interface.parseLog(l);
    if (parsed.name === "Transfer" && parsed.args.to.toLowerCase() === HUB.toLowerCase() && Number(parsed.args.value) === payableMicro) vOk = true;
  }
  log(`    receipt + Transfer log match the link exactly: ${vOk ? "✓" : "✗ FAILED"}`);
  const hubBalAfter = Number(await token.balanceOf(HUB));
  const delta = hubBalAfter - hubBalBefore;
  log(`    hub tUSD8 balance after: ${fmt(hubBalAfter)} (delta ${fmt(delta)} = ${fmt(payableMicro)} + ${fmt(payable2)})`);
  if (!vOk || delta !== payableMicro + payable2) throw new Error("verification mismatch");

  const runData = {
    environment: "local fork of QDay Aevum Testnet (chain 44005)",
    merchant: HUB,
    payer: payer.address,
    holder: holder,
    dueMicro, ref, memo, payableMicro,
    payTx: payTx.hash, payBlock: payReceipt.blockNumber,
    due2Micro: due2, ref2, payable2Micro: payable2,
    payTx2: payTx2.hash, payBlock2: payReceipt2.blockNumber,
    hubBalBefore, hubBalAfter,
    ackLines,
    cashierLogEntries: fs.readFileSync(cashierLog, "utf8").trim().split("\n").map((l) => JSON.parse(l)),
  };
  fs.writeFileSync(path.join(DEMO_DIR, "run-data.json"), JSON.stringify(runData, null, 2));
  fs.writeFileSync(path.join(DEMO_DIR, "transcript.txt"), lines.join("\n") + "\n");
  log(`\n=== ALL CHECKS PASSED — transcript + run data written to demo/ ===`);
}

main().catch((e) => {
  console.error("FAILED:", e.message);
  try {
    fs.writeFileSync(path.join(DEMO_DIR, "transcript.txt"), lines.join("\n") + `\nFAILED: ${e.message}\n`);
  } catch (_) {}
  process.exit(1);
});
