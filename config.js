// AevumPay Links — shared configuration.
// Network facts verified 3 Dec 2026 against the live testnet and official sources
// (see PLAN.md / README.md for sources).
window.AEVUMPAY = {
  chainId: 44005,
  chainIdHex: "0xabe5",
  chainName: "QDay Aevum Testnet",
  rpcUrl: "https://rpc-test.qday.info",
  explorer: "https://explorer-test.qday.info",
  nativeSymbol: "tQDAY",
  tusd8: "0x456569838f1d43009A91ebA4263147Afd7233483",
  tusd8Decimals: 6,
  tusd8Symbol: "tUSD8",
};

// The read RPC can be overridden for local testing (e.g. a local fork of the
// testnet) by setting localStorage "aevumpay_rpc". The default is always the
// real Aevum Testnet RPC above. Wallet payments always go through the
// visitor's own wallet on chain 44005 regardless of this setting.
window.AEVUMPAY_RPC = (function () {
  try {
    return localStorage.getItem("aevumpay_rpc") || window.AEVUMPAY.rpcUrl;
  } catch (e) {
    return window.AEVUMPAY.rpcUrl;
  }
})();

// Minimal ERC-20 ABI — the only functions AevumPay Links uses.
// Payments are plain `transfer` calls: no approvals, no custom contract.
window.AEVUMPAY_ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];

// Reference-code scheme: tUSD8 has 6 decimals. An amount due is a whole number
// of "cents" (multiple of 10,000 micro-units). A 4-digit reference code
// (1–9999) is added into the micro-digits, so the exact payable amount is
// self-reconciling on-chain:  due 25.00 + ref 0042  ->  pay 25.004242 tUSD8.
window.AEVUMPAY_REF = {
  encode: function (dueMicro, ref) {
    return dueMicro + ref;
  },
  decode: function (payableMicro) {
    var ref = payableMicro % 10000;
    return { dueMicro: payableMicro - ref, ref: ref };
  },
};

window.aevumpayFmt = function (micro) {
  // micro: integer in tUSD8 micro-units (6 decimals) -> "25.00" style string,
  // showing the reference dust digits when present.
  var neg = micro < 0;
  var m = Math.abs(micro);
  var whole = Math.floor(m / 1000000);
  var frac = m % 1000000;
  var fracStr = ("000000" + frac).slice(-6);
  var out;
  if (frac % 10000 === 0) {
    out = whole + "." + fracStr.slice(0, 2);
  } else {
    out = whole + "." + fracStr;
  }
  return (neg ? "-" : "") + out;
};

window.aevumpayShort = function (addr) {
  if (!addr) return "";
  return addr.slice(0, 6) + "…" + addr.slice(-4);
};
