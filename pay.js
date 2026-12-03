// AevumPay Links — payer page logic.
// Pays a payment link with one plain tUSD8 transfer on Aevum Testnet (44005),
// then verifies the payment from the transaction receipt + Transfer event.
(function () {
  "use strict";
  var CFG = window.AEVUMPAY;
  var $ = function (id) { return document.getElementById(id); };

  var q = new URLSearchParams(window.location.search);
  var to = q.get("to") || "";
  var payMicro = parseInt(q.get("pay") || "0", 10);
  var dueMicro = parseInt(q.get("due") || "0", 10);
  var ref = parseInt(q.get("ref") || "0", 10);
  var memo = q.get("memo") || "";

  var readProvider = new ethers.JsonRpcProvider(window.AEVUMPAY_RPC);
  var tokenRead = new ethers.Contract(CFG.tusd8, window.AEVUMPAY_ERC20_ABI, readProvider);

  var valid = ethers.isAddress(to) && payMicro > 0 && dueMicro > 0 &&
    window.AEVUMPAY_REF.encode(dueMicro, ref) === payMicro;
  if (valid) to = ethers.getAddress(to);

  $("payableText").textContent = valid ? window.aevumpayFmt(payMicro) + " tUSD8" : "Invalid payment link";
  $("dueText").textContent = valid ? window.aevumpayFmt(dueMicro) + " tUSD8" : "—";
  $("refText").textContent = valid ? ("0000" + ref).slice(-4) + " (carried in the amount's micro-digits)" : "—";
  $("memoText").textContent = memo || "—";
  $("toText").textContent = valid ? to : "—";
  if (!valid) {
    $("payStatus").className = "status show err";
    $("payStatus").textContent = "This payment link is malformed (bad address, or the amount does not match its reference code). Ask the merchant for a fresh link.";
    $("connectBtn").disabled = true;
  }

  // ---------- verification (shared by the pay flow and the manual checker) ----------
  async function verifyPayment(txHash) {
    var receipt = await readProvider.getTransactionReceipt(txHash);
    if (!receipt) return { ok: false, why: "Transaction not found (yet) on Aevum Testnet." };
    if (receipt.status !== 1) return { ok: false, why: "Transaction reverted on-chain." };
    for (var i = 0; i < receipt.logs.length; i++) {
      var log = receipt.logs[i];
      if (log.address.toLowerCase() !== CFG.tusd8.toLowerCase()) continue;
      try {
        var parsed = tokenRead.interface.parseLog(log);
        if (parsed.name !== "Transfer") continue;
        if (parsed.args.to.toLowerCase() === to.toLowerCase() && Number(parsed.args.value) === payMicro) {
          return { ok: true, from: parsed.args.from, value: Number(parsed.args.value), block: receipt.blockNumber };
        }
      } catch (e) { /* not a Transfer log */ }
    }
    return { ok: false, why: "Receipt found, but it contains no tUSD8 Transfer of exactly " + window.aevumpayFmt(payMicro) + " tUSD8 to the merchant." };
  }

  function showReceipt(txHash, from, value) {
    $("receipt").style.display = "block";
    $("rcTx").textContent = txHash;
    $("rcFrom").textContent = from;
    $("rcTo").textContent = to;
    $("rcAmt").textContent = window.aevumpayFmt(value) + " tUSD8 (due " + window.aevumpayFmt(dueMicro) + ", ref " + ("0000" + ref).slice(-4) + ")";
    $("rcLink").href = CFG.explorer + "/tx/" + txHash;
  }

  $("verifyBtn").addEventListener("click", async function () {
    var st = $("verifyStatus");
    var h = $("verifyHash").value.trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(h)) {
      st.className = "status show err"; st.textContent = "That doesn't look like a transaction hash.";
      return;
    }
    st.className = "status show info"; st.textContent = "Checking the chain…";
    try {
      var v = await verifyPayment(h);
      if (v.ok) {
        st.className = "status show ok";
        st.textContent = "Verified: this transaction paid the merchant exactly the requested amount (block " + v.block + ").";
        showReceipt(h, v.from, v.value);
      } else {
        st.className = "status show err"; st.textContent = v.why;
      }
    } catch (e) {
      st.className = "status show err"; st.textContent = "Verification failed: " + (e.shortMessage || e.message);
    }
  });

  // ---------- wallet + pay ----------
  var signer = null, account = null;

  async function ensureChain(bp) {
    var net = await bp.getNetwork();
    if (Number(net.chainId) === CFG.chainId) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: CFG.chainIdHex }],
      });
    } catch (e) {
      if (e.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: CFG.chainIdHex,
            chainName: CFG.chainName,
            rpcUrls: [CFG.rpcUrl],
            blockExplorerUrls: [CFG.explorer],
            nativeCurrency: { name: "QDAY", symbol: CFG.nativeSymbol, decimals: 18 },
          }],
        });
      } else { throw e; }
    }
    net = await bp.getNetwork();
    if (Number(net.chainId) !== CFG.chainId) {
      throw new Error("Wallet is on chain " + net.chainId + "; AevumPay only pays on chain 44005.");
    }
  }

  $("connectBtn").addEventListener("click", async function () {
    if (!window.ethereum) {
      $("walletState").textContent = "No injected wallet found. Install MetaMask (or any EIP-1193 wallet), add Aevum Testnet (chain 44005), and reload.";
      return;
    }
    try {
      var bp = new ethers.BrowserProvider(window.ethereum);
      await bp.send("eth_requestAccounts", []);
      await ensureChain(bp);
      signer = await bp.getSigner();
      account = await signer.getAddress();
      $("walletState").textContent = "Connected: " + account + " · chain 44005 ✓";
      var bal = await tokenRead.balanceOf(account);
      $("balText").textContent = window.aevumpayFmt(Number(bal)) + " tUSD8";
      $("payBtn").disabled = !(valid && Number(bal) >= payMicro);
      if (Number(bal) < payMicro) {
        $("payStatus").className = "status show err";
        $("payStatus").textContent = "Insufficient tUSD8 balance for this payment. Claim test tUSD8 from the faucet (faucet.qday.info) first.";
      }
    } catch (e) {
      $("walletState").textContent = "Connection failed: " + (e.shortMessage || e.message);
    }
  });

  $("payBtn").addEventListener("click", async function () {
    if (!signer || !valid) return;
    var st = $("payStatus");
    $("payBtn").disabled = true;
    try {
      // Final chain assertion immediately before signing anything.
      var bp2 = new ethers.BrowserProvider(window.ethereum);
      var net2 = await bp2.getNetwork();
      if (Number(net2.chainId) !== CFG.chainId) throw new Error("Refusing to pay: wallet chain is " + net2.chainId + ", not 44005.");

      var token = new ethers.Contract(CFG.tusd8, window.AEVUMPAY_ERC20_ABI, signer);
      st.className = "status show info";
      st.textContent = "Confirm the transfer in your wallet… (plain tUSD8 transfer, no approval needed)";
      var tx = await token.transfer(to, payMicro);
      st.textContent = "Transaction sent: " + tx.hash + " — waiting for confirmation…";
      var receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) throw new Error("Transaction failed on-chain.");
      var v = await verifyPayment(tx.hash);
      if (v.ok) {
        st.className = "status show ok";
        st.textContent = "Payment confirmed and verified on-chain in block " + v.block + ".";
        showReceipt(tx.hash, v.from, v.value);
      } else {
        st.className = "status show err";
        st.textContent = "Transaction confirmed but verification failed: " + v.why;
      }
    } catch (e) {
      st.className = "status show err";
      st.textContent = "Payment failed: " + (e.shortMessage || e.message);
    } finally {
      $("payBtn").disabled = false;
    }
  });

  // Network badge from the read RPC.
  readProvider.getNetwork().then(function (net) {
    if (Number(net.chainId) === CFG.chainId) {
      $("netBadge").innerHTML = "chain <b>44005</b> · QDay Aevum Testnet · live";
    }
  }).catch(function () {});
})();
