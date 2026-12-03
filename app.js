// AevumPay Links — merchant page logic.
// Creates payment links and scans the chain for incoming tUSD8 payments.
(function () {
  "use strict";
  var CFG = window.AEVUMPAY;
  var $ = function (id) { return document.getElementById(id); };

  var provider = new ethers.JsonRpcProvider(window.AEVUMPAY_RPC);
  var tokenRead = new ethers.Contract(CFG.tusd8, window.AEVUMPAY_ERC20_ABI, provider);

  // ---------- issued links (local to this device) ----------
  function loadLinks() {
    try { return JSON.parse(localStorage.getItem("aevumpay_links") || "[]"); }
    catch (e) { return []; }
  }
  function saveLink(link) {
    var links = loadLinks();
    links.push(link);
    localStorage.setItem("aevumpay_links", JSON.stringify(links));
  }
  function nextRef() {
    var n = parseInt(localStorage.getItem("aevumpay_refctr") || "1000", 10);
    var ref = n;
    localStorage.setItem("aevumpay_refctr", String(n + 1 > 9999 ? 1000 : n + 1));
    return ref;
  }

  // ---------- wallet (optional, just to fill the merchant address) ----------
  var connectedAccount = null;
  $("useWalletBtn").addEventListener("click", async function () {
    if (!window.ethereum) {
      $("walletState").textContent = "No injected wallet found in this browser — type your address instead.";
      return;
    }
    try {
      var bp = new ethers.BrowserProvider(window.ethereum);
      var signer = await bp.getSigner();
      connectedAccount = await signer.getAddress();
      var net = await bp.getNetwork();
      if (Number(net.chainId) !== CFG.chainId) {
        $("walletState").textContent = "Wallet connected (" + window.aevumpayShort(connectedAccount) + ") but on chain " + net.chainId + " — the payer page enforces chain 44005 at payment time.";
      } else {
        $("walletState").textContent = "Connected: " + connectedAccount + " on Aevum Testnet (44005).";
      }
      $("merchantAddr").value = connectedAccount;
    } catch (e) {
      $("walletState").textContent = "Wallet connection failed: " + (e.shortMessage || e.message);
    }
  });

  // ---------- create link ----------
  $("refCode").value = String(nextRef());
  var lastLink = null;

  $("createBtn").addEventListener("click", function () {
    var st = $("createStatus");
    function fail(msg) { st.className = "status mt show err"; st.textContent = msg; }
    st.className = "status mt"; st.textContent = "";

    var to = $("merchantAddr").value.trim();
    if (!ethers.isAddress(to)) return fail("Merchant address is not a valid Ethereum address.");
    to = ethers.getAddress(to);

    var amtStr = $("amount").value.trim();
    var micro;
    try {
      micro = Number(ethers.parseUnits(amtStr, CFG.tusd8Decimals));
    } catch (e) {
      return fail("Amount is not a valid number.");
    }
    if (!(micro > 0)) return fail("Amount must be greater than zero.");
    if (micro % 10000 !== 0) return fail("Amount due may have at most 2 decimals — the last 4 micro-digits carry the reference code.");

    var ref = parseInt($("refCode").value.trim(), 10);
    if (!(ref >= 1 && ref <= 9999)) return fail("Reference code must be between 1 and 9999.");

    var memo = $("memo").value.trim();
    var payable = window.AEVUMPAY_REF.encode(micro, ref);

    var base = window.location.href.split("?")[0].replace(/index\.html$/, "").replace(/\/?$/, "/");
    var url = base + "pay.html?to=" + to +
      "&pay=" + payable +
      "&due=" + micro +
      "&ref=" + ref +
      (memo ? "&memo=" + encodeURIComponent(memo) : "");

    lastLink = { to: to, dueMicro: micro, ref: ref, memo: memo, url: url, createdAt: Date.now() };
    saveLink(lastLink);

    $("linkOut").style.display = "block";
    $("linkText").textContent = url;
    $("payableText").textContent = window.aevumpayFmt(payable) + " tUSD8";
    $("dueText").textContent = "= amount due " + window.aevumpayFmt(micro) + " tUSD8 + reference code " + ("0000" + ref).slice(-4);
    $("openPay").href = url;
    if (window.QRCode) {
      window.QRCode.toCanvas($("qrCanvas"), url, { width: 168, margin: 1 }, function () {});
    }
    $("refCode").value = String(nextRef());
  });

  $("copyBtn").addEventListener("click", function () {
    if (!lastLink) return;
    if (navigator.clipboard) navigator.clipboard.writeText(lastLink.url);
    $("copyBtn").textContent = "Copied!";
    setTimeout(function () { $("copyBtn").textContent = "Copy link"; }, 1500);
  });

  // ---------- dashboard scan ----------
  $("scanBtn").addEventListener("click", async function () {
    var st = $("scanStatus");
    var rows = $("payRows");
    var to = $("merchantAddr").value.trim();
    if (!ethers.isAddress(to)) {
      st.className = "status mt show err";
      st.textContent = "Enter a valid merchant address first.";
      return;
    }
    to = ethers.getAddress(to);
    $("scanBtn").disabled = true;
    $("scanState").textContent = "Scanning…";
    st.className = "status mt"; st.textContent = "";
    try {
      var latest = await provider.getBlockNumber();
      var fromBlock = Math.max(0, latest - 20000);
      var topic = ethers.id("Transfer(address,address,uint256)");
      var toTopic = ethers.zeroPadValue(to, 32);
      var logs = [];
      var CHUNK = 900; // the Aevum RPC caps eth_getLogs at a 1000-block range
      for (var b = fromBlock; b <= latest; b += CHUNK) {
        var part = await provider.getLogs({
          address: CFG.tusd8, topics: [topic, null, toTopic],
          fromBlock: b, toBlock: Math.min(latest, b + CHUNK - 1),
        });
        logs = logs.concat(part);
        $("scanState").textContent = "Scanning… block " + Math.min(latest, b + CHUNK - 1) + " / " + latest + " — " + logs.length + " payment(s) so far";
      }
      var links = loadLinks();
      var byRef = {};
      links.forEach(function (l) { if (l.to.toLowerCase() === to.toLowerCase()) byRef[l.ref] = l; });

      if (!logs.length) {
        rows.innerHTML = '<tr><td colspan="7" class="muted">No incoming tUSD8 payments found in the last 20,000 blocks. For a complete history, run the agent cashier (agent/cashier.js), which watches continuously.</td></tr>';
      } else {
        // Real block timestamps for the "when" column.
        var blockTimes = {};
        var uniqBlocks = Array.from(new Set(logs.map(function (l) { return l.blockNumber; })));
        for (var bi = 0; bi < uniqBlocks.length; bi++) {
          var blk = await provider.getBlock(uniqBlocks[bi]);
          if (blk) blockTimes[uniqBlocks[bi]] = new Date(blk.timestamp * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
        }
        rows.innerHTML = "";
        logs.slice().reverse().forEach(function (log) {
          var parsed = tokenRead.interface.parseLog(log);
          var value = Number(parsed.args.value);
          var dec = window.AEVUMPAY_REF.decode(value);
          var link = byRef[dec.ref];
          var tr = document.createElement("tr");
          var when = blockTimes[log.blockNumber] || "";
          tr.innerHTML =
            "<td>" + when + "<br><span class='muted'>#" + log.blockNumber + "</span></td>" +
            "<td class='mono'>" + window.aevumpayShort(parsed.args.from) + "</td>" +
            "<td>" + window.aevumpayFmt(value) + "</td>" +
            "<td>" + window.aevumpayFmt(dec.dueMicro) + "</td>" +
            "<td>" + (dec.ref ? ("0000" + dec.ref).slice(-4) : "—") + "</td>" +
            "<td>" + (link ? "<span class='pill ok'>link matched</span><br><span class='small muted'>" + link.memo.replace(/</g, "&lt;") + "</span>"
                          : "<span class='pill'>no local link</span>") + "</td>" +
            "<td><a href='" + CFG.explorer + "/tx/" + log.transactionHash + "' target='_blank' rel='noopener'>view</a></td>";
          rows.appendChild(tr);
        });
      }
      $("scanState").textContent = "Scanned up to block " + latest + " — " + logs.length + " payment(s) found.";
    } catch (e) {
      st.className = "status mt show err";
      st.textContent = "Scan failed: " + (e.shortMessage || e.message);
      $("scanState").textContent = "Scan failed.";
    } finally {
      $("scanBtn").disabled = false;
    }
  });

  // Network badge: confirm the read RPC really is chain 44005.
  provider.getNetwork().then(function (net) {
    if (Number(net.chainId) === CFG.chainId) {
      $("netBadge").innerHTML = "chain <b>44005</b> · QDay Aevum Testnet · live";
    } else {
      $("netBadge").innerHTML = "read RPC reports chain " + net.chainId + " (expected 44005)";
    }
  }).catch(function () {
    $("netBadge").innerHTML = "chain <b>44005</b> · QDay Aevum Testnet · RPC unreachable";
  });
})();
