#!/usr/bin/env python3
"""Assemble the AevumPay Links demo video: PIL frames + Aria TTS narration.
Segment texts match demo/narration.md exactly."""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

SEGMENTS = [
    "AevumPay Links turns any amount due into a shareable payment link, settled in tUSD8 on QDay Aevum Testnet. Built for the Aevum Builder Challenge.",
    "A merchant enters the amount and a memo — say, invoice 1042, logo design, twenty-five tUSD8. The app adds a four-digit reference code, and generates a link and a QR code.",
    "Here is the trick: tUSD8 has six decimals, but amounts due need only two. The reference rides in the micro-digits — the customer pays exactly 25.004242. No custom contract. No token approval. One plain transfer.",
    "The customer opens the link, connects a wallet on chain 44005, and pays. The money moves wallet to wallet — this page never holds funds.",
    "Then the page verifies the payment itself, from the transaction receipt and the Transfer event. Paid — and verified on-chain, in block 4726533.",
    "The merchant's dashboard decodes every reference automatically. And the agent cashier watches around the clock: it matched this payment to invoice 1042 — and flagged a second one, reference 7777, that matched no issued link.",
    "Everything you saw was verified end to end on a local fork of Aevum Testnet, with the real tUSD8 contract. The live run is one faucet claim away — the faucet's human captcha is documented in the repo, not hidden. AevumPay Links: payment links that reconcile themselves.",
]


def run(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        print("FAILED:", " ".join(cmd), "\n", r.stdout[-800:], r.stderr[-1500:])
        sys.exit(1)
    return r


def duration(path):
    r = run(["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", path])
    return float(json.loads(r.stdout)["format"]["duration"])


def main():
    seg_files = []
    total = 0.0
    for i, text in enumerate(SEGMENTS, start=1):
        wav = os.path.join(HERE, f"seg{i}.wav")
        if not os.path.exists(wav):
            run(["/opt/hatch/bin/tts", "--voice", "avocado_v2:MAI_01",
                 "--text-stdin", "--output", wav], input=text)
        dur = duration(wav)
        total += dur + 0.45
        out = os.path.join(HERE, f"seg{i}.mp4")
        run(["ffmpeg", "-y", "-v", "error", "-loop", "1",
             "-i", os.path.join(HERE, f"frame{i}.png"), "-i", wav,
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30",
             "-c:a", "aac", "-b:a", "128k", "-t", f"{dur + 0.45:.2f}", out])
        seg_files.append(out)
        print(f"segment {i}: narration {dur:.1f}s")
    listfile = os.path.join(HERE, "concat.txt")
    with open(listfile, "w") as f:
        for s in seg_files:
            f.write(f"file '{s}'\n")
    final = os.path.join(HERE, "aevumpay-demo.mp4")
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
         "-i", listfile, "-c", "copy", final])
    print(f"TOTAL planned {total:.1f}s · final duration {duration(final):.1f}s -> {final}")


if __name__ == "__main__":
    main()
