# AevumPay Links

**Stablecoin payment links for merchants — settled in tUSD8 on QDay Aevum Testnet.**

Built for the **Aevum Builder Challenge #1** (QDay × PQA Labs, on DoraHacks) — track: **Invoice Payments**.

- **Live app:** https://devinricho22.github.io/aevumpay-links/
- **Merchant page:** create a payment link + on-chain payments dashboard (`index.html`)
- **Payer page:** open a link, connect a wallet, pay, get a verified receipt (`pay.html`)
- **Agent cashier:** `agent/cashier.js` — a Node agent that watches a merchant address and acknowledges every incoming payment

## The problem

A freelancer or small merchant who wants to get paid in stablecoins today has to paste a raw wallet address, tell the customer an amount out-of-band, and then manually reconcile whatever arrives against whatever was owed. Addresses are error-prone, amounts get mistyped, and "which invoice did this payment settle?" has no on-chain answer.

## The solution

AevumPay Links turns an amount due into a **shareable link + QR code**:

```
pay.html?to=0x6884…0DcaC5&pay=25004242&due=25000000&ref=4242&memo=Invoice%20%231042
```

The trick that makes it reconcile itself: **tUSD8 has 6 decimals, and real-world amounts due need only 2.** The remaining 4 micro-digits carry a **reference code**:

```
amount due 25.00 tUSD8  +  reference 4242   →   customer pays exactly 25.004242 tUSD8
```

So a **plain ERC-20 `transfer()`** — no custom contract, **no token approval**, no intermediary custody — carries everything needed to match the payment to the invoice. The payer page verifies the payment from the transaction receipt and the `Transfer` event; the merchant dashboard and the agent cashier decode the reference from any incoming amount and match it against issued links.

## How Aevum + tUSD8 are used

- **Network:** QDay Aevum Testnet, **chain ID 44005** — every page and script asserts `chainId == 44005` before anything is signed or sent, and the payer page switches/adds the chain in the user's wallet (EIP-3085 parameters).
- **Token:** tUSD8, the challenge's test stablecoin — ERC-20, 6 decimals, at **`0x456569838f1d43009A91ebA4263147Afd7233483`**. AevumPay uses only `transfer`, `balanceOf`, `decimals` and the `Transfer` event.
- **Gas:** tQDAY (≈1 gwei), paid by the payer's wallet as with any ERC-20 transfer.
- **Reads:** the dashboard and the agent scan `Transfer` logs via the public RPC (`https://rpc-test.qday.info`). Note: this RPC caps `eth_getLogs` at a 1,000-block range — the code chunks at 900.
- **Settlement is wallet-to-wallet on Aevum Testnet.** No server ever holds funds or keys; the web app signs through the visitor's own wallet, and the agent is strictly read-only.

## Run it

### Web app (static, no build step)

Open `index.html` from any static host (or just use the live GitHub Pages link above):

1. **Merchant:** enter your address, an amount due (max 2 decimals) and a memo → get a payment link + QR. Send the link to your customer.
2. **Customer:** opens the link → connects a wallet on chain 44005 (claim test tUSD8/tQDAY first from [faucet.qday.info](https://faucet.qday.info)) → **Pay now** → one plain transfer → the page shows a receipt only after it has verified the receipt + `Transfer` log on-chain.
3. **Merchant:** press **Scan the chain** to see incoming payments with references decoded and your locally created links matched. (The dashboard scans the most recent 20,000 blocks; for a continuous watch, run the agent.)

For local development against a fork, `scripts/dev-server.js` serves the app and proxies `/rpc`; set `localStorage.aevumpay_rpc` to override the read endpoint (the default is always the real testnet RPC).

### Agent cashier

```bash
npm install            # installs ethers (the only runtime dependency)
node agent/cashier.js --merchant 0xYourAddress --links links.json
```

Options: `--rpc`, `--token`, `--log` (JSONL acknowledgements, default `agent/payments-log.jsonl`), `--from-block`, `--poll-ms`, `--once` (single scan and exit). The agent refuses to run against any chain other than 44005. Example acknowledgement:

```
[cashier] ✅ PAID ref 4242 — 25.00 tUSD8 due, paid 25.004242 — from 0x8498…F2957 — memo "Invoice #1042 — logo design" — matched issued link — tx 0xd454…aa999 (block 4726528)
```

## Verification status — honest

**The complete flow is verified end-to-end; the live-testnet run is pending a faucet claim.**

- ✅ **Read-only checks against the real testnet (3 Dec 2026):** `eth_chainId` → 44005; tUSD8 `name()` → "tUSD8", `decimals()` → 6, `totalSupply()` ≈ 3.23M; the build wallet's live balances are 0 tQDAY / 0 tUSD8.
- ✅ **Full payment flow on a local fork of Aevum Testnet** (Hardhat fork of the real RPC, so the **real tUSD8 contract and real chain state**): a payer funded on the fork paid a link (25.004242 tUSD8, tx `0xd45463000dd2cd1c4f98aa04a5ba0d8617561fb264c1631a0c8542e91baaa999`), the agent cashier acknowledged it and matched the memo, a second unmatched payment (ref 7777) was flagged, and balances reconciled to the micro-unit. Transcript: [`demo/transcript.txt`](demo/transcript.txt), data: [`demo/run-data.json`](demo/run-data.json). Reproduce with `scripts/fork-verify.js`.
- ✅ **The real web UI drove a real (fork) payment:** the payer page, with an injected wallet backed by a fork-funded account, connected on chain 44005 and paid through its own Pay button; the receipt panel verified the payment on-chain (tx `0x1eccb9390fd751ae25a4e96fba20be8f51acb53024df6d4e21e0d165d3586087`, block 4726533). Zero JS errors. Reproduce with `scripts/ui-test.py` (+ `scripts/ui-prep.js`, `scripts/dev-server.js`). Screenshots in `demo/`.
- ❌ **Live testnet payment: not yet run.** The only blocker is funding: [faucet.qday.info](https://faucet.qday.info) — the one faucet that covers gas for a first claim — is gated by a human captcha (Cloudflare Turnstile + reCAPTCHA, verified in its page source); the in-wiki contract faucet cannot bootstrap a zero-balance wallet (the claim itself costs gas); the Discord faucet needs a Discord account action. No captcha was bypassed and no account was created. The moment the build wallet holds tQDAY + tUSD8, the identical code pays live — nothing in the app or agent is fork-specific.

## Safety & trust design

- **Chain assertion everywhere:** pages and scripts refuse to operate on any chain but 44005.
- **Zero approvals:** payments are plain transfers; the app never asks for `approve`/`permit`, so there is no allowance for anyone to abuse.
- **No custody, no keys in the app:** signing happens in the visitor's wallet; the agent holds no keys at all.
- **Verify, don't trust:** a payment counts as paid only when the receipt and the `Transfer` log match the link's exact amount and merchant — a "transaction sent" state is never presented as "paid".
- **Malformed-link rejection:** the payer page refuses links whose payable amount doesn't equal amount-due + reference.

## Project layout

```
index.html / app.js     Merchant: create links + payments dashboard
pay.html / pay.js       Payer: pay a link + verify a payment/receipt
config.js               Chain/token constants + the reference-code scheme
styles.css              Shared styling
agent/cashier.js        Read-only agent that watches + acknowledges payments
scripts/fork-verify.js  End-to-end verification harness (local fork)
scripts/ui-test.py      Browser test: the real UI pays through its own button
scripts/ui-prep.js      Funds the UI-test payer on the fork
scripts/dev-server.js   Static server + same-origin /rpc proxy for local dev
scripts/hardhat.config.js  Fork config (Shanghai hardfork pinned for chain 44005)
demo/                   Transcript, run data, screenshots, demo video assets
```

## Facts & sources

| Fact | Value | Source |
|---|---|---|
| Challenge | Aevum Builder Challenge #1, $1,500 USDT (800/500/200), submissions close 11 Dec 2026 08:00 UTC | [qday.io/builder-challenge](https://qday.io/builder-challenge), [dorahacks.io/hackathon/qday](https://dorahacks.io/hackathon/qday) |
| Chain | QDay Aevum Testnet, chain ID 44005, RPC `https://rpc-test.qday.info`, explorer `https://explorer-test.qday.info` | QDay wiki / PQA Labs guide; chain ID verified live via `eth_chainId` |
| tUSD8 | `0x456569838f1d43009A91ebA4263147Afd7233483`, ERC-20, 6 decimals | Challenge FAQ; verified on-chain (`name()`, `decimals()`) |
| Faucet | `https://faucet.qday.info` (5 tQDAY / 24 h per address + tUSD8) | Challenge page + FAQ |
| EVM version | Shanghai | Official starter-kit docs |

## License & third-party code

Original code in this repository is **MIT** (see `LICENSE`). Third-party libraries are loaded from CDN at runtime or used as dev dependencies, under their own licenses: [ethers.js](https://github.com/ethers-io/ethers.js) (MIT), [qrcode](https://github.com/soldair/node-qrcode) (MIT, QR rendering in the browser), [Hardhat](https://hardhat.org) (MIT, local fork verification only).
