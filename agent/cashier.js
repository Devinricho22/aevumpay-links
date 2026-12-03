#!/usr/bin/env node
/**
 * AevumPay Links — agent cashier.
 *
 * A small autonomous agent that watches a merchant address on QDay Aevum
 * Testnet (chain 44005) for incoming tUSD8 payments, decodes the payment-link
 * reference code carried in the amount's micro-digits, matches the payment
 * against the merchant's issued links, and logs an acknowledgement for every
 * payment it sees.
 *
 * The agent is strictly READ-ONLY: it holds no keys and never signs anything.
 *
 * Usage:
 *   node agent/cashier.js --merchant 0xMerchantAddress [options]
 *
 * Options:
 *   --rpc <url>        JSON-RPC endpoint (default https://rpc-test.qday.info,
 *                      or env AEVUMPAY_RPC). Must report chainId 44005.
 *   --token <address>  ERC-20 token (default tUSD8 0x456569838f1d43009A91ebA4263147Afd7233483)
 *   --links <file>     JSON array of issued links: [{ref, dueMicro, memo, to}]
 *                      (exported from the merchant page; matching is by ref)
 *   --log <file>       Append acknowledgements as JSON lines
 *                      (default ./payments-log.jsonl)
 *   --from-block <n>   Start scanning at this block (default: latest - 2000)
 *   --poll-ms <n>      Poll interval when following the chain (default 5000)
 *   --once             Scan once up to the current head and exit
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const EXPECTED_CHAIN_ID = 44005;
const DEFAULT_RPC = "https://rpc-test.qday.info";
const DEFAULT_TOKEN = "0x456569838f1d43009A91ebA4263147Afd7233483";
const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];

function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
function hasFlag(name) {
  return process.argv.includes("--" + name);
}

// Reference scheme (identical to config.js in the web app): amounts due are
// multiples of 10,000 micro-units; the 4-digit reference is the remainder.
function decodeAmount(payableMicro) {
  const ref = payableMicro % 10000;
  return { dueMicro: payableMicro - ref, ref };
}
function fmt(micro) {
  const whole = Math.floor(micro / 1e6);
  const frac = micro % 1e6;
  const fracStr = String(frac).padStart(6, "0");
  return frac % 10000 === 0 ? `${whole}.${fracStr.slice(0, 2)}` : `${whole}.${fracStr}`;
}
function refStr(ref) {
  return String(ref).padStart(4, "0");
}

async function main() {
  const merchantArg = arg("merchant", process.env.AEVUMPAY_MERCHANT || "");
  if (!ethers.isAddress(merchantArg)) {
    console.error("ERROR: --merchant <address> is required and must be a valid address.");
    process.exit(2);
  }
  const merchant = ethers.getAddress(merchantArg);
  const rpcUrl = arg("rpc", process.env.AEVUMPAY_RPC || DEFAULT_RPC);
  const tokenAddr = arg("token", DEFAULT_TOKEN);
  const logFile = arg("log", path.join(__dirname, "payments-log.jsonl"));
  const pollMs = parseInt(arg("poll-ms", "5000"), 10);
  const once = hasFlag("once");

  let linksByRef = {};
  const linksFile = arg("links", "");
  if (linksFile && fs.existsSync(linksFile)) {
    const links = JSON.parse(fs.readFileSync(linksFile, "utf8"));
    for (const l of links) {
      if (l && typeof l.ref === "number") linksByRef[l.ref] = l;
    }
    console.log(`[cashier] loaded ${Object.keys(linksByRef).length} issued link(s) from ${linksFile}`);
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== EXPECTED_CHAIN_ID) {
    console.error(`ERROR: refusing to run — RPC reports chainId ${network.chainId}, expected ${EXPECTED_CHAIN_ID} (QDay Aevum Testnet).`);
    process.exit(3);
  }
  const token = new ethers.Contract(tokenAddr, ERC20_ABI, provider);
  const [tName, tSymbol, tDecimals] = await Promise.all([token.name(), token.symbol(), token.decimals()]);
  console.log(`[cashier] chain ${EXPECTED_CHAIN_ID} OK · token ${tName} (${tSymbol}, ${tDecimals} decimals) at ${tokenAddr}`);
  console.log(`[cashier] watching merchant ${merchant} for incoming ${tSymbol} payments…`);

  const transferTopic = ethers.id("Transfer(address,address,uint256)");
  const merchantTopic = ethers.zeroPadValue(merchant, 32);

  let cursor = arg("from-block", "")
    ? parseInt(arg("from-block", ""), 10)
    : Math.max(0, (await provider.getBlockNumber()) - 2000);

  const seen = new Set();

  async function scanOnce() {
    const head = await provider.getBlockNumber();
    if (cursor > head) return 0;
    let found = 0;
    const CHUNK = 900; // the Aevum RPC caps eth_getLogs at a 1000-block range
    for (let b = cursor; b <= head; b += CHUNK) {
      const logs = await provider.getLogs({
        address: tokenAddr,
        topics: [transferTopic, null, merchantTopic],
        fromBlock: b,
        toBlock: Math.min(head, b + CHUNK - 1),
      });
      for (const log of logs) {
        const key = `${log.transactionHash}:${log.index}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const parsed = token.interface.parseLog(log);
        const value = Number(parsed.args.value);
        const { dueMicro, ref } = decodeAmount(value);
        const link = linksByRef[ref];
        const matched = Boolean(link) && (!link.dueMicro || link.dueMicro === dueMicro);
        const ack = {
          type: "payment-acknowledged",
          merchant,
          from: parsed.args.from,
          paidMicro: value,
          paid: fmt(value),
          dueMicro,
          due: fmt(dueMicro),
          ref,
          refCode: refStr(ref),
          matchedLink: matched,
          memo: matched ? link.memo || "" : "",
          tx: log.transactionHash,
          block: log.blockNumber,
          at: new Date().toISOString(),
        };
        fs.appendFileSync(logFile, JSON.stringify(ack) + "\n");
        console.log(
          `[cashier] ✅ PAID ref ${ack.refCode} — ${ack.due} ${tSymbol} due, paid ${ack.paid} — from ${ack.from}` +
            (ack.memo ? ` — memo "${ack.memo}"` : "") +
            (matched ? " — matched issued link" : " — no matching issued link") +
            ` — tx ${ack.tx} (block ${ack.block})`
        );
        found++;
      }
    }
    cursor = head + 1;
    return found;
  }

  if (once) {
    const n = await scanOnce();
    console.log(`[cashier] one-shot scan complete: ${n} payment(s) acknowledged. Log: ${logFile}`);
    return;
  }
  // Follow mode: poll forever.
  for (;;) {
    try {
      await scanOnce();
    } catch (e) {
      console.error(`[cashier] scan error: ${e.shortMessage || e.message}`);
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
}

main().catch((e) => {
  console.error(`[cashier] fatal: ${e.shortMessage || e.message}`);
  process.exit(1);
});
