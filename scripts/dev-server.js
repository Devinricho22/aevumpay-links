#!/usr/bin/env node
/**
 * Local development server for AevumPay Links.
 *
 * Serves the static app and proxies JSON-RPC calls at /rpc to a target node
 * (default: a local fork on http://127.0.0.1:8545), so the pages can be
 * exercised end-to-end in a browser without CORS issues.
 *
 *   node scripts/dev-server.js [port]        # default port 8077
 *   RPC_TARGET=http://127.0.0.1:8545 node scripts/dev-server.js
 *
 * Then in the browser console: localStorage.setItem('aevumpay_rpc', '/rpc')
 * — or set it via your test harness — and reload. For normal use against the
 * real testnet you don't need this server at all: the app is fully static.
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = parseInt(process.argv[2] || "8077", 10);
const TARGET = process.env.RPC_TARGET || "http://127.0.0.1:8545";
const ROOT = path.join(__dirname, "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".md": "text/plain", ".png": "image/png" };

const server = http.createServer((req, res) => {
  if (req.url === "/rpc" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", async () => {
      try {
        const r = await fetch(TARGET, { method: "POST", headers: { "content-type": "application/json" }, body });
        const text = await r.text();
        res.writeHead(200, { "content-type": "application/json" });
        res.end(text);
      } catch (e) {
        res.writeHead(502, { "content-type": "application/json" });
        res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "proxy: " + e.message } }));
      }
    });
    return;
  }
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  const file = path.join(ROOT, urlPath);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end("not found"); return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`AevumPay dev server on http://127.0.0.1:${PORT} (RPC proxy -> ${TARGET})`);
});
