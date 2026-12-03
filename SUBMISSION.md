# DoraHacks submission — Aevum Builder Challenge #1 (dorahacks.io/hackathon/qday)

Ready-to-paste fields. Submit before **11 Dec 2026, 08:00 UTC (15:00 WIB)**.

- **Project name:** AevumPay Links
- **Track:** Invoice Payments
- **Tagline / one-liner:** Stablecoin payment links for merchants: the reference code rides in the amount's micro-digits, so a plain tUSD8 transfer on Aevum Testnet reconciles itself — no contract, no approval, wallet to wallet.
- **GitHub repo:** https://github.com/Devinricho22/aevumpay-links
- **Live demo:** https://devinricho22.github.io/aevumpay-links/
- **Demo video:** PENDING-UPLOAD (local file `demo/aevumpay-demo.mp4` in this workspace + in the repo under `demo/`)
- **Contact (organizers only):** Telegram @devinricho22 · Backup: WhatsApp (number on file with parent — the Reactive Sentinel BUIDL used the same contact pair)

## Description (full)

AevumPay Links turns any amount due into a shareable payment link + QR code for merchants who want to be paid in stablecoins on QDay Aevum Testnet.

The problem: getting paid in crypto today means pasting a raw wallet address, communicating the amount out-of-band, and reconciling arrivals by hand. Addresses are error-prone, amounts get mistyped, and "which invoice did this payment settle?" has no on-chain answer.

The mechanism: tUSD8 has 6 decimals, but real amounts due need only 2. AevumPay puts a 4-digit reference code in the remaining micro-digits — amount due 25.00 + reference 4242 means the customer pays exactly 25.004242 tUSD8. A plain ERC-20 transfer (no custom contract, zero token approvals, no intermediary custody) therefore carries everything needed to reconcile the payment automatically.

What ships:
1. Merchant page — create a payment link (address + amount + memo + reference) with QR code; plus a dashboard that scans the chain for incoming tUSD8 transfers, decodes each reference, and matches payments against issued links.
2. Payer page — opens a link, enforces chain 44005 in the customer's wallet (switch/add via EIP-3085), pays with one plain tUSD8 transfer, and shows a receipt only after verifying the transaction receipt and the Transfer event (exact amount, exact merchant) on-chain. It also verifies any pasted transaction hash against a payment request.
3. Agent cashier (agent/cashier.js) — a read-only Node agent that watches a merchant address around the clock, decodes references, matches issued links, and logs an acknowledgement (JSONL + console) for every payment. It holds no keys and never signs.

How Aevum is used: all settlement is wallet-to-wallet in tUSD8 (0x456569838f1d43009A91ebA4263147Afd7233483, 6 decimals) on QDay Aevum Testnet (chain 44005, RPC rpc-test.qday.info); every page and script asserts chainId == 44005 before signing or sending; log scans respect the RPC's 1,000-block eth_getLogs cap (chunked at 900).

Verification status (honest): the complete flow is verified end-to-end on a local fork of Aevum Testnet running the real tUSD8 contract and real chain state — the payer paid a link (25.004242 tUSD8, tx 0xd45463000dd2cd1c4f98aa04a5ba0d8617561fb264c1631a0c8542e91baaa999), the agent matched it to "Invoice #1042 — logo design" and flagged a second, unmatched payment (ref 7777), balances reconciled to the micro-unit; and the real web UI drove a payment through its own Pay button whose receipt verified on-chain (tx 0x1eccb9390fd751ae25a4e96fba20be8f51acb53024df6d4e21e0d165d3586087). Read-only checks against the live testnet (chain ID, token metadata) also pass. The one thing not yet run is a live-testnet payment, for exactly one reason: the build wallet holds 0 tQDAY/tUSD8 and the only gas-covering faucet (faucet.qday.info) is gated by a human captcha — documented in the repo's README, never bypassed. The code is not fork-specific; a single faucet claim makes it live.

Tech stack: vanilla JS + ethers.js v6 (CDN) for the static app (no build step), Node.js + ethers for the agent, Hardhat local fork + Playwright for verification. MIT license.

## Problem / solution (if the form splits fields)

- **Problem:** Merchants paid in stablecoins must share raw addresses and reconcile payments manually; nothing on-chain ties a payment to the invoice it settles.
- **Solution:** Payment links whose exact amount encodes a reference code in tUSD8's micro-digits, so plain transfers self-reconcile — with a merchant dashboard, a verifying payer page, and an agent cashier that acknowledges every payment.
- **Why Aevum:** settlement must be cheap, final and EVM-standard; Aevum Testnet + tUSD8 give exactly that, and the challenge's own token makes the 6-decimal reference scheme portable to any USDC-style stablecoin.
