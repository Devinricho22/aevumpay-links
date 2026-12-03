# Aevum Builder Challenge #1 — Build Plan: "AevumPay Links"

## Challenge facts — verified from official sources (3 Dec 2026)

| Fact | Value | Source |
|---|---|---|
| Event | Aevum Builder Challenge #1 (QDay × PQA Labs), on DoraHacks | https://dorahacks.io/hackathon/qday + https://qday.io/builder-challenge |
| Prize pool | $1,500 USDT — 1st $800 / 2nd $500 / 3rd $200 | qday.io/builder-challenge ("$800 for 1st, $500 for 2nd and $200 for 3rd") |
| Task | Ship ONE complete stablecoin payment flow on Aevum Testnet using tUSD8 | qday.io/builder-challenge |
| Build period | 16 Nov – 11 Dec 2026 | qday.io/builder-challenge |
| Submissions close | **11 Dec 2026, 08:00 UTC = 15:00 WIB** | qday.io/builder-challenge (matches the DoraHacks brief) |
| Judging | 12–14 Dec 2026 | qday.io/builder-challenge |
| Demo Day / winners | 15 Dec 2026, 06:00 UTC — top 5 present LIVE on a video call (pre-recorded video cannot replace attendance) | qday.io/builder-challenge FAQ |
| Teams | Solo or teams of 2–4 | qday.io/builder-challenge |
| Deliverables | Public GitHub repo, Aevum integration evidence, live demo/prototype, documentation | qday.io/builder-challenge "One Flow, End to End" |
| License | Permissive open-source (MIT / Apache-2.0) | qday.io/builder-challenge FAQ |
| Tracks | **Invoice Payments** · Payroll and Vesting · Crowdfunding · Confirmation of Payee · Decentralized Payments · Digital Ownership · Native AI Assistants · or another business payment tool | qday.io/builder-challenge |
| Judging criteria | UX & presentation 15 · demo clarity 10 · documentation 10 · innovation 20 · technical quality & platform integration 15 · real-world utility 15 · safety/trust/controls 15 | qday.io/builder-challenge |

**Our track: Invoice Payments** (a payment link is a shareable invoice).

Differences vs the brief I was given: none on prize/deadline/track facts. Two additions from the official page: (1) the track list above (the brief did not name tracks); (2) Demo Day is a LIVE call for the top 5 — the parent/Devin should know a top-5 finish would need Devin (or a teammate) on a live video call on 15 Dec 06:00 UTC (13:00 WIB).

## Network facts — verified

| Fact | Value | Source / verification |
|---|---|---|
| Network | QDay Aevum Testnet | QDay wiki / starter kit |
| Chain ID | **44005** (0xabe5) | Verified live: `eth_chainId` → `0xabe5` (3 Dec 2026); also wiki + starter kit |
| RPC (HTTPS) | https://rpc-test.qday.info | PQA Labs guide (pqalabs.medium.com, "Aevum Testnet: How do I get started?") + starter kit Hardhat/viem snippets; verified live from this sandbox (block height ≈ 4,725,819 at check time) |
| Explorer | https://explorer-test.qday.info | PQA Labs guide; HTTP 200 verified |
| Gas token | tQDAY, 18 decimals, gas price ≈ 1 gwei | Starter kit docs (aevum-starter-kit.vercel.app/docs) |
| EVM version | Shanghai | Starter kit docs |
| **tUSD8** | **0x456569838f1d43009A91ebA4263147Afd7233483** — ERC-20, **6 decimals**, USDC-style (EIP-2612 permit, EIP-3009) | qday.io/builder-challenge FAQ; verified live on-chain: `name()` → "tUSD8", `decimals()` → 6, `totalSupply()` ≈ 3.23M tUSD8 |
| Web faucet | https://faucet.qday.info — paste address, claim tQDAY (5 per 24 h per address per the challenge page) + tUSD8; no ETH/stablecoin holdings required | qday.io/builder-challenge FAQ |
| In-docs faucet contract | 0xE5074CBbd046AFb491EB8692abD6cF7ECCC6dEE5 (widget in the wiki; the claim is itself a transaction, so a 0-balance wallet cannot use it for its first claim) | PQA Labs guide; bytecode verified on-chain. Holds 0 tUSD8 / 0 tQDAY when checked (likely mints on claim) |
| Discord faucet | `/faucet` in the QDay Discord #faucet channel → 1 tQDAY + 5 tUSD8, once | qday.io/builder-challenge FAQ |
| Starter kit | github.com/qday-io/aevum-starter-kit (docs: aevum-starter-kit.vercel.app/docs) | Official |

## Funding status — BLOCKED for live use (honest)

- Hub wallet `0x688485685188d6A2982E52582D15eF1E7C0DcaC5` on Aevum Testnet: **0 tQDAY, 0 tUSD8** (verified via RPC).
- https://faucet.qday.info is gated by **Cloudflare Turnstile + reCAPTCHA** (verified in the page source) → human-captcha path: STOPPED per rules (no bypass).
- The in-docs contract faucet cannot bootstrap a zero-balance wallet (claim costs gas the wallet doesn't have).
- The Discord faucet needs a Discord account action → not usable from scripts.
- **Fallback (same pattern as the accepted Reactive Sentinel entry):** verify the complete payment flow on a **local fork of Aevum Testnet** (Hardhat fork of the real RPC — real tUSD8 contract, real chain state), funded on the fork only by impersonating a real tUSD8 holder. The app/agent code is identical for live use; only the RPC endpoint + funding differ. All read-only live checks (chain ID, token metadata, balances) were run against the real testnet.

## Concept — AevumPay Links

A payment-links app for merchants on Aevum Testnet:

1. **Merchant (index.html):** enter amount (tUSD8) + memo → app generates a payment link + QR code. The link carries merchant address, amount, memo, and a 4-digit reference code. The exact payable amount embeds the reference in the micro-digits (tUSD8 has 6 decimals: amount due `25.00` + ref `0042` → pay `25.000042`), so a plain ERC-20 transfer — no contract, no approval — is self-reconciling on-chain.
2. **Payer (pay.html):** opens the link, sees amount/memo/merchant, connects a wallet on chain 44005, clicks Pay → one plain `tUSD8.transfer(merchant, amountWithRef)`. The page then verifies the transaction receipt + the Transfer log and shows a receipt (tx hash + explorer link).
3. **Agent cashier (agent/cashier.js):** a Node agent that watches a merchant address for incoming tUSD8 Transfer events, decodes the reference from the amount, matches it against issued links, and logs an acknowledgement ("✅ PAID ref 0042 — 25.00 tUSD8 — memo '…' — tx 0x…") to console + `payments-log.jsonl`. Read-only: it never signs anything.
4. **Merchant dashboard (in index.html):** lists incoming payments found on-chain for the merchant address (Transfer-log scan), decoded refs, and match status against locally issued links.

Safety rails in code: every script/page asserts chainId == 44005 before any transfer; plain transfers only (zero approvals); the hub key is loaded from `~/workspace/elysium-work/wallet.json` by local scripts only and is never printed, committed, or used by the web app (the web app uses the visitor's own wallet).

## Build steps

- [x] Verify challenge + network facts from official sources (above)
- [x] Probe live testnet read-only (chain ID, tUSD8 metadata, hub balances)
- [x] Faucet attempt → captcha-gated → documented, fallback chosen
- [x] Static web app (index.html, pay.html, config.js, app logic) — vanilla JS + ethers v6 CDN
- [x] Agent cashier (Node + ethers v6)
- [x] Fork verification: fund payer+merchant on fork, pay a link end-to-end, agent detects + acknowledges, dashboard data verified; save transcript
- [x] Headless-browser check of both pages (zero JS errors)
- [x] GitHub repo `aevumpay-links` (public, MIT) + GitHub Pages
- [x] Demo video (~90 s, PIL frames with real fork-run data, Aria TTS) → demo/aevumpay-demo.mp4
- [x] SUBMISSION.md (ready-to-paste DoraHacks fields)
- [x] Final status in this file

## Final status

## Final status — BUILD COMPLETE (3 Dec 2026)

- **App:** static web app in this repo (merchant link creator + on-chain dashboard, payer page with receipt verification), vanilla JS + ethers v6 CDN, zero approvals, chainId 44005 asserted everywhere.
- **Agent:** `agent/cashier.js` — read-only watcher/acknowledger, JSONL log, refuses non-44005 chains.
- **Verification:**
  - Live testnet, read-only: chainId 44005 ✓, tUSD8 name/decimals/totalSupply ✓, hub balances 0/0 ✓.
  - Local fork (real tUSD8 contract + state): full flow PASSED — link payment tx `0xd45463000dd2cd1c4f98aa04a5ba0d8617561fb264c1631a0c8542e91baaa999` (block 4726528, 25.004242 tUSD8), unmatched payment tx `0x17072ec1fa5994dd7cd681802c63e4776aafa9406c9ce8acd27b9dbfebdfb4d8` (ref 7777), agent acknowledged + matched both correctly, balance delta exact (+35.012019). Transcript: `demo/transcript.txt`.
  - Real UI (Playwright, wallet shim on the fork): merchant created a link, dashboard found + matched payments, payer connected on 44005 and paid through the page's own Pay button; receipt verified on-chain (tx `0x1eccb9390fd751ae25a4e96fba20be8f51acb53024df6d4e21e0d165d3586087`, block 4726533). Zero JS errors.
  - Chain quirks found + handled: Aevum RPC caps `eth_getLogs` at 1000 blocks (code chunks at 900); Hardhat fork of chain 44005 needs Shanghai hardfork history pinned (in `scripts/hardhat.config.js`).
- **Live testnet payment:** NOT run — funding blocker unchanged (captcha-gated web faucet; contract faucet can't bootstrap a 0-balance wallet; Discord faucet needs an account). One faucet claim by a human makes the identical code live.
- **Repo:** https://github.com/Devinricho22/aevumpay-links (public, MIT) · **Pages:** https://devinricho22.github.io/aevumpay-links/ (HTTP 200 verified)
- **Video:** `demo/aevumpay-demo.mp4`, 93.6 s, Aria narration, frames labelled "local fork verification", real run data only. NOT uploaded to YouTube (parent handles upload + DoraHacks submission).
- **Submission copy:** `SUBMISSION.md` (track: Invoice Payments; video marked PENDING-UPLOAD).
- **Parent must know:** (1) Demo Day 15 Dec 06:00 UTC is a LIVE video call for the top 5 — a top-5 finish needs Devin on that call; (2) if Devin (or anyone) makes one faucet claim to the hub address, a live-testnet payment can be run in minutes with the same code and the README/SUBMISSION updated before the 11 Dec deadline.

