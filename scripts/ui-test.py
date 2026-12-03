#!/usr/bin/env python3
"""
AevumPay Links — browser UI test against the local fork.

Prerequisites (all local):
  - fork node on 127.0.0.1:8545 (scripts/hardhat.config.js)
  - dev server:  node scripts/dev-server.js 8077   (serves app + /rpc proxy)
  - funded payer: node scripts/ui-prep.js          (writes /tmp/ui-test-payer.json)

The test injects an EIP-1193 wallet shim backed by the fork-funded throwaway
payer, so the REAL payer page performs a REAL (fork) tUSD8 transfer through
its own UI: connect -> pay -> receipt verified on-chain.
CDN assets (ethers, qrcode) are served from local node_modules copies via
route interception because the sandbox browser cannot reach the CDN; the
pages themselves are unchanged.
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8077"
HUB = "0x688485685188d6A2982E52582D15eF1E7C0DcaC5"
ROOT = "/home/hatch/workspace/hackathons/aevum"

payer = json.load(open("/tmp/ui-test-payer.json"))
run = json.load(open(f"{ROOT}/demo/run-data.json"))

SHIM = """
(() => {
  const KEY = %KEY%;
  const ADDR = %ADDR%;
  let wallet = null;
  function getWallet() {
    if (!wallet) {
      const prov = new ethers.JsonRpcProvider("http://127.0.0.1:8077/rpc");
      wallet = new ethers.Wallet(KEY, prov);
    }
    return wallet;
  }
  async function rpc(method, params) {
    const r = await fetch("http://127.0.0.1:8077/rpc", {
      method: "POST", headers: {"content-type": "application/json"},
      body: JSON.stringify({jsonrpc: "2.0", id: 1, method, params: params || []})
    });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; throw e; }
    return j.result;
  }
  window.ethereum = {
    isMetaMask: true,
    selectedAddress: ADDR,
    on: () => {}, removeListener: () => {},
    request: async ({method, params}) => {
      switch (method) {
        case "eth_requestAccounts": return [ADDR];
        case "eth_accounts": return [ADDR];
        case "eth_chainId": return "0xabe5";
        case "net_version": return "44005";
        case "wallet_switchEthereumChain": return null;
        case "wallet_addEthereumChain": return null;
        case "eth_sendTransaction": {
          const tx = params[0];
          const sent = await getWallet().sendTransaction({to: tx.to, data: tx.data || "0x", value: tx.value ? BigInt(tx.value) : 0n});
          return sent.hash;
        }
        default: return rpc(method, params);
      }
    }
  };
})();
"""

errors = []


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        # Serve CDN assets locally (sandbox browser cannot reach jsdelivr).
        page.route(
            "https://cdn.jsdelivr.net/npm/ethers@6.13.4/dist/ethers.umd.min.js",
            lambda r: r.fulfill(path=f"{ROOT}/node_modules/ethers/dist/ethers.umd.min.js", content_type="text/javascript"),
        )
        # The qrcode CDN bundle is not in the npm tarball; the page guards on
        # window.QRCode and runs fine without it. For the screenshot we paint
        # a REAL QR of the created link onto the canvas from Python below.

        init = (
            "localStorage.setItem('aevumpay_rpc', 'http://127.0.0.1:8077/rpc');"
            "localStorage.setItem('aevumpay_links', " + json.dumps(json.dumps([{
                "to": HUB, "dueMicro": run["dueMicro"], "ref": run["ref"],
                "memo": run["memo"], "url": "", "createdAt": 1,
            }])) + ");"
            + SHIM.replace("%KEY%", json.dumps(payer["privateKey"])).replace("%ADDR%", json.dumps(payer["address"]))
        )
        page.add_init_script(init)

        # ---- merchant page: create a link ----
        page.goto(f"{BASE}/index.html")
        page.wait_for_selector("text=Create a payment link")
        page.fill("#merchantAddr", HUB)
        page.fill("#amount", "25.00")
        page.fill("#memo", run["memo"])
        page.fill("#refCode", str(run["ref"]))
        page.click("#createBtn")
        page.wait_for_selector("#linkOut:not([style*='none'])", timeout=10000)
        link_text = page.inner_text("#linkText")
        assert "pay=25004242" in link_text and "ref=4242" in link_text, link_text
        print("merchant: link created OK ->", link_text[:110], "...")
        # Paint a genuine QR code of the link (generated in Python) on the canvas.
        import base64
        import io

        import qrcode as qr_lib

        buf = io.BytesIO()
        qr_lib.make(link_text).save(buf, format="PNG")
        data_url = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
        page.evaluate(
            """(url) => new Promise((resolve) => {
              const img = new Image();
              img.onload = () => {
                const c = document.querySelector('#qrCanvas');
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                resolve(true);
              };
              img.src = url;
            })""",
            data_url,
        )
        page.screenshot(path=f"{ROOT}/demo/shot-merchant.png")

        # ---- merchant page: dashboard scan finds the fork payments ----
        page.click("#scanBtn")
        page.wait_for_function(
            "document.querySelector('#scanState').textContent.includes('payment(s) found')",
            timeout=120000,
        )
        state = page.inner_text("#scanState")
        rows = page.inner_text("#payRows")
        assert "4242" in rows and "link matched" in rows, rows[:400]
        print("dashboard:", state, "| matched row present")
        page.screenshot(path=f"{ROOT}/demo/shot-dashboard.png")

        # ---- payer page: connect + pay through the real UI ----
        pay_url = f"{BASE}/pay.html?to={HUB}&pay={run['payableMicro']}&due={run['dueMicro']}&ref={run['ref']}&memo=" + run["memo"].replace(" ", "%20").replace("#", "%23")
        page.goto(pay_url)
        page.wait_for_selector("text=Payment request")
        payable = page.inner_text("#payableText")
        assert "25.004242" in payable, payable
        page.click("#connectBtn")
        page.wait_for_function(
            "document.querySelector('#walletState').textContent.includes('chain 44005')",
            timeout=30000,
        )
        page.wait_for_function(
            "document.querySelector('#balText').textContent.includes('tUSD8')",
            timeout=30000,
        )
        bal = page.inner_text("#balText")
        print("payer: connected, balance shown:", bal)
        assert page.is_enabled("#payBtn"), "pay button should be enabled"
        page.screenshot(path=f"{ROOT}/demo/shot-payer.png")
        page.click("#payBtn")
        page.wait_for_selector("#receipt:not([style*='none'])", timeout=90000)
        rc_tx = page.inner_text("#rcTx")
        status = page.inner_text("#payStatus")
        assert rc_tx.startswith("0x") and len(rc_tx) == 66, rc_tx
        assert "verified" in status.lower(), status
        print("payer: PAID through UI, receipt tx:", rc_tx)
        page.screenshot(path=f"{ROOT}/demo/shot-receipt.png")

        browser.close()

    # Whitelist: the sandbox browser cannot reach the jsdelivr CDN at all
    # (ERR_TUNNEL_CONNECTION_FAILED) — that is the qrcode <script> failing to
    # load, which the page handles by design (window.QRCode guard). The
    # ethers bundle is intercepted and served locally, so all app logic runs.
    real_errors = [
        e for e in errors
        if "favicon" not in e.lower() and "ERR_TUNNEL_CONNECTION_FAILED" not in e
    ]
    if real_errors:
        print("CONSOLE/PAGE ERRORS:", real_errors)
        sys.exit(1)
    print("UI TEST PASSED — zero JS errors")


if __name__ == "__main__":
    main()
