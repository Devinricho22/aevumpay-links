# AevumPay Links — demo narration (voice: Aria, avocado_v2:MAI_01)

All screens show real data from the verification runs on a local fork of
Aevum Testnet (real tUSD8 contract): link payment tx
0xd45463000dd2cd1c4f98aa04a5ba0d8617561fb264c1631a0c8542e91baaa999,
UI receipt tx 0x1eccb9390fd751ae25a4e96fba20be8f51acb53024df6d4e21e0d165d3586087
(block 4726533). Frames are labelled "local fork verification".

## Segment 1 — title
AevumPay Links turns any amount due into a shareable payment link, settled in tUSD8 on QDay Aevum Testnet. Built for the Aevum Builder Challenge.

## Segment 2 — merchant creates a link
A merchant enters the amount and a memo — say, invoice 1042, logo design, twenty-five tUSD8. The app adds a four-digit reference code, and generates a link and a QR code.

## Segment 3 — the reference scheme
Here is the trick: tUSD8 has six decimals, but amounts due need only two. The reference rides in the micro-digits — the customer pays exactly 25.004242. No custom contract. No token approval. One plain transfer.

## Segment 4 — payer pays
The customer opens the link, connects a wallet on chain 44005, and pays. The money moves wallet to wallet — this page never holds funds.

## Segment 5 — verified receipt
Then the page verifies the payment itself, from the transaction receipt and the Transfer event. Paid — and verified on-chain, in block 4726533.

## Segment 6 — dashboard + agent cashier
The merchant's dashboard decodes every reference automatically. And the agent cashier watches around the clock: it matched this payment to invoice 1042 — and flagged a second one, reference 7777, that matched no issued link.

## Segment 7 — honest status + close
Everything you saw was verified end to end on a local fork of Aevum Testnet, with the real tUSD8 contract. The live run is one faucet claim away — the faucet's human captcha is documented in the repo, not hidden. AevumPay Links: payment links that reconcile themselves.
