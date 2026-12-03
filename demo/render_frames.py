#!/usr/bin/env python3
"""Render the demo-video frames (1920x1080) recreating the AevumPay Links UI
with ONLY real data from the verification runs (demo/run-data.json + the UI
test receipt). Frames are labelled as local-fork verification."""
import json
import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
RUN = json.load(open(os.path.join(HERE, "run-data.json")))

W, H = 1920, 1080
BG = (11, 15, 26)
PANEL = (18, 24, 40)
PANEL2 = (24, 32, 54)
LINE = (38, 49, 77)
TEXT = (232, 237, 247)
MUTED = (147, 161, 189)
ACCENT = (79, 140, 255)
GREEN = (34, 197, 139)
WARN = (255, 176, 32)
WHITE = (255, 255, 255)
TERM = (8, 11, 20)

FD = "/usr/share/fonts/truetype/dejavu"
def font(name, size):
    return ImageFont.truetype(os.path.join(FD, name), size)
FB = lambda s: font("DejaVuSans-Bold.ttf", s)
FR = lambda s: font("DejaVuSans.ttf", s)
FM = lambda s: font("DejaVuSansMono.ttf", s)
FMB = lambda s: font("DejaVuSansMono-Bold.ttf", s)

HUB = RUN["merchant"]
HUB_SHORT = HUB[:6] + "…" + HUB[-4:]
UI_TX = "0x1eccb9390fd751ae25a4e96fba20be8f51acb53024df6d4e21e0d165d3586087"
UI_PAYER = "0x3bE2e96830a7F79C39DF02D258faFc2b75A47d32"
UI_BLOCK = 4726533


def base():
    img = Image.new("RGB", (W, H), BG)
    return img, ImageDraw.Draw(img)


def header(d, sub):
    d.rounded_rectangle([70, 56, 126, 126], 16, fill=(99, 102, 241))
    d.text((88, 74), "A", font=FB(44), fill=WHITE)
    d.text((146, 62), "AevumPay Links", font=FB(40), fill=TEXT)
    d.text((148, 112), sub, font=FR(24), fill=MUTED)
    badge = "chain 44005 · QDay Aevum Testnet · local fork verification"
    tw = d.textlength(badge, font=FR(23))
    d.rounded_rectangle([W - 90 - tw - 36, 64, W - 90, 118], 27, outline=LINE, width=2)
    d.text((W - 90 - tw - 18, 79), badge, font=FR(23), fill=MUTED)


def panel(d, box, title=None):
    d.rounded_rectangle(box, 18, fill=PANEL, outline=LINE, width=2)
    if title:
        d.text((box[0] + 36, box[1] + 30), title, font=FB(30), fill=TEXT)


def field(d, x, y, w, label, value, mono=False):
    d.text((x, y), label, font=FR(22), fill=MUTED)
    d.rounded_rectangle([x, y + 36, x + w, y + 106], 10, fill=PANEL2, outline=LINE, width=2)
    d.text((x + 20, y + 58), value, font=FM(25) if mono else FR(25), fill=TEXT)


def button(d, x, y, text, primary=True, w=None):
    tw = d.textlength(text, font=FB(25))
    bw = w or int(tw) + 56
    d.rounded_rectangle([x, y, x + bw, y + 66], 10, fill=ACCENT if primary else PANEL2,
                        outline=None if primary else LINE, width=2)
    d.text((x + 28, y + 18), text, font=FB(25), fill=WHITE if primary else TEXT)
    return bw


def save(img, name):
    img.save(os.path.join(HERE, name))
    print("wrote", name)


# ---------- Frame 1: title ----------
img, d = base()
d.rounded_rectangle([810, 300, 1110, 600], 60, fill=(99, 102, 241))
d.text((905, 385), "A", font=FB(190), fill=WHITE)
d.text((660, 660), "AevumPay Links", font=FB(84), fill=TEXT)
tag = "Stablecoin payment links that reconcile themselves"
d.text(((W - d.textlength(tag, font=FR(36))) / 2, 780), tag, font=FR(36), fill=MUTED)
sub = "tUSD8 · QDay Aevum Testnet · chain 44005 · Aevum Builder Challenge #1"
d.text(((W - d.textlength(sub, font=FM(27))) / 2, 850), sub, font=FM(27), fill=ACCENT)
save(img, "frame1.png")

# ---------- Frame 2: merchant creates a link ----------
img, d = base()
header(d, "Stablecoin payment links for merchants — settled in tUSD8 on Aevum Testnet")
panel(d, [110, 190, 1180, 990], "1 · Create a payment link")
field(d, 150, 290, 990, "Your merchant address (receives the tUSD8)", HUB, mono=True)
field(d, 150, 440, 990, "Amount due (tUSD8, max 2 decimals)", "25.00")
field(d, 150, 590, 990, "Memo / what is this payment for?", "Invoice #1042 — logo design")
field(d, 150, 740, 480, "Reference code (auto, editable)", "4242")
button(d, 700, 762, "Create payment link")
panel(d, [1230, 190, 1810, 990], "Payment link")
d.text((1266, 290), "Customer pays exactly", font=FR(23), fill=MUTED)
d.text((1266, 326), "25.004242 tUSD8", font=FB(47), fill=TEXT)
d.text((1266, 396), "= 25.00 due + reference 4242", font=FR(23), fill=MUTED)
link_lines = ["pay.html?to=0x688485685188d6A2982E52582D15eF",
              "1E7C0DcaC5&pay=25004242&due=25000000",
              "&ref=4242&memo=Invoice%20%231042…"]
for i, ln in enumerate(link_lines):
    d.text((1266, 480 + i * 38), ln, font=FM(21), fill=ACCENT)
# QR placeholder block (real QR shown in the app screenshots in the repo)
d.rounded_rectangle([1266, 640, 1470, 844], 10, fill=WHITE)
d.text((1290, 726), "QR CODE", font=FB(30), fill=(30, 30, 30))
d.text((1266, 880), "Scan to open the payer page", font=FR(22), fill=MUTED)
save(img, "frame2.png")

# ---------- Frame 3: the reference scheme ----------
img, d = base()
header(d, "How a plain transfer carries its own invoice reference")
panel(d, [110, 220, 1810, 700])
d.text((170, 280), "tUSD8 has 6 decimals — an amount due needs only 2.", font=FR(32), fill=TEXT)
d.text((170, 350), "The last 4 micro-digits carry the reference code:", font=FR(32), fill=TEXT)
d.rounded_rectangle([170, 450, 760, 580], 14, fill=PANEL2, outline=LINE, width=2)
d.text((205, 485), "amount due", font=FR(23), fill=MUTED)
d.text((205, 518), "25.00", font=FMB(44), fill=TEXT)
d.text((800, 492), "+", font=FB(52), fill=MUTED)
d.rounded_rectangle([880, 450, 1180, 580], 14, fill=PANEL2, outline=LINE, width=2)
d.text((915, 485), "reference", font=FR(23), fill=MUTED)
d.text((915, 518), "4242", font=FMB(44), fill=ACCENT)
d.text((1220, 492), "=", font=FB(52), fill=MUTED)
d.rounded_rectangle([1300, 450, 1750, 580], 14, fill=PANEL2, outline=GREEN, width=3)
d.text((1335, 485), "customer pays exactly", font=FR(23), fill=MUTED)
d.text((1335, 518), "25.004242", font=FMB(44), fill=GREEN)
panel(d, [110, 740, 1810, 990])
for i, t in enumerate(["✕  No custom smart contract", "✕  No token approval / allowance",
                       "✓  One plain tUSD8 transfer — wallet to wallet"]):
    d.text((170, 790 + i * 62), t, font=FB(29), fill=GREEN if t.startswith("✓") else MUTED)
save(img, "frame3.png")

# ---------- Frame 4: payer pays ----------
img, d = base()
header(d, "You received a payment link — pay in tUSD8 on Aevum Testnet")
panel(d, [460, 190, 1460, 990], "Payment request")
d.text((500, 300), "You pay exactly", font=FR(23), fill=MUTED)
d.text((500, 336), "25.004242 tUSD8", font=FB(52), fill=TEXT)
rows = [("Amount due", "25.00 tUSD8"),
        ("Reference", "4242 (carried in the amount's micro-digits)"),
        ("Memo", "Invoice #1042 — logo design"),
        ("Merchant", HUB),
        ("Your balance", "50.00 tUSD8")]
y = 440
for k, v in rows:
    d.text((500, y), k, font=FR(24), fill=MUTED)
    d.text((760, y), v, font=FM(23) if k in ("Merchant",) else FR(24), fill=TEXT)
    y += 56
button(d, 500, 760, "Connect wallet")
button(d, 800, 760, "Pay now")
d.text((500, 856), "Connected: " + UI_PAYER + " · chain 44005 ✓", font=FM(21), fill=MUTED)
save(img, "frame4.png")

# ---------- Frame 5: verified receipt ----------
img, d = base()
header(d, "The payer page verifies the payment on-chain — receipt or it didn't happen")
panel(d, [460, 190, 1460, 990], "Receipt")
d.rounded_rectangle([500, 300, 920, 356], 28, outline=GREEN, width=2)
d.text((528, 315), "PAID & VERIFIED ON-CHAIN", font=FB(23), fill=GREEN)
rows = [("Status", "Payment confirmed and verified in block 4726533"),
        ("Transaction", UI_TX),
        ("From", UI_PAYER),
        ("To (merchant)", HUB),
        ("Amount", "25.004242 tUSD8 (due 25.00, ref 4242)")]
y = 410
for k, v in rows:
    d.text((500, y), k, font=FR(24), fill=MUTED)
    if k in ("Transaction", "From", "To (merchant)"):
        d.text((500, y + 36), v, font=FM(22), fill=TEXT)
        y += 108
    else:
        d.text((760, y), v, font=FR(24), fill=TEXT)
        y += 64
d.text((500, 900), "Verified from the transaction receipt + the tUSD8 Transfer event:", font=FR(22), fill=MUTED)
d.text((500, 932), "exact amount, exact merchant — checked by the page itself.", font=FR(22), fill=MUTED)
save(img, "frame5.png")

# ---------- Frame 6: dashboard + agent ----------
img, d = base()
header(d, "Merchant side: dashboard matching + the agent cashier")
panel(d, [110, 190, 1810, 520], "2 · Payments received — decoded from the chain")
hdr = ["WHEN (BLOCK)", "FROM", "PAID", "DUE", "REF", "MATCH"]
xs = [150, 430, 700, 900, 1060, 1200]
for x, h in zip(xs, hdr):
    d.text((x, 280), h, font=FB(20), fill=MUTED)
d.line([150, 322, 1770, 322], fill=LINE, width=2)
rows = [("#4726528", "0x8498…2957", "25.004242", "25.00", "4242", "link matched — Invoice #1042"),
        ("#4726529", "0x8498…2957", "10.007777", "10.00", "7777", "no local link")]
y = 345
for r in rows:
    for x, v in zip(xs, r):
        d.text((x, y), v, font=FM(22), fill=GREEN if v.startswith("link") else TEXT)
    y += 52
d.rounded_rectangle([110, 560, 1810, 990], 18, fill=TERM, outline=LINE, width=2)
d.text((150, 590), "agent cashier — watching the merchant", font=FMB(24), fill=MUTED)
ack1 = "✓ PAID ref 4242 — 25.00 tUSD8 due, paid 25.004242 — memo \"Invoice #1042 — logo design\" — matched issued link"
ack2 = "✓ PAID ref 7777 — 10.00 tUSD8 due, paid 10.007777 — no matching issued link"
d.text((150, 660), ack1, font=FM(21), fill=GREEN)
d.text((150, 712), "tx 0xd4546300…baaa999 (block 4726528)", font=FM(21), fill=MUTED)
d.text((150, 790), ack2, font=FM(21), fill=WARN)
d.text((150, 842), "tx 0x17072ec1…fbd8 (block 4726529)", font=FM(21), fill=MUTED)
d.text((150, 920), "Merchant balance delta: +35.012019 tUSD8 — reconciled to the micro-unit.", font=FR(23), fill=TEXT)
save(img, "frame6.png")

# ---------- Frame 7: honest status + close ----------
img, d = base()
d.text((110, 120), "Verified end to end — honestly labelled", font=FB(46), fill=TEXT)
items = [
    ("✓", "Full flow on a local fork of Aevum Testnet — the REAL tUSD8 contract"),
    ("✓", "The real web UI paid through its own Pay button; receipt verified on-chain"),
    ("✓", "Agent cashier matched ref 4242 to its invoice; flagged ref 7777"),
    ("✓", "Read-only checks on the live testnet: chain 44005, tUSD8 name/decimals"),
    ("•", "Live payment pending ONE faucet claim: faucet.qday.info is gated by a"),
    ("", "  human captcha (Turnstile + reCAPTCHA) — documented, never bypassed"),
]
y = 230
for mark, t in items:
    d.text((130, y), mark, font=FB(30), fill=GREEN if mark == "✓" else WARN)
    d.text((190, y), t, font=FR(30), fill=TEXT)
    y += 66
panel(d, [110, 700, 1810, 880])
d.text((150, 740), "Live app:  devinricho22.github.io/aevumpay-links", font=FM(28), fill=ACCENT)
d.text((150, 800), "Code:      github.com/Devinricho22/aevumpay-links", font=FM(28), fill=ACCENT)
tag = "AevumPay Links — payment links that reconcile themselves."
d.text(((W - d.textlength(tag, font=FB(34))) / 2, 940), tag, font=FB(34), fill=TEXT)
save(img, "frame7.png")
print("frames done")
