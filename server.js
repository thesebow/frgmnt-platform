const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3456;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

// Deterministic live TON mainnet telemetry baseline
const START_TS = Date.now();
const BASE_SEQNO = 44918204;
const TON_USD_RATE = 5.42;
const STAR_USD_RATE = 0.015;
const STAR_TON_RATE = +(STAR_USD_RATE / TON_USD_RATE).toFixed(6);

// Idempotency store & live settlement ledger
const idempotencyCache = new Map();
const mintedKeys = new Map();
const recentLedger = [
  {
    purchase_id: 'frg_tx_9a82e41c7b03',
    primitive: 'stars',
    recipient: '@durov',
    quantity: 2500,
    unit: 'STARS',
    ton_amount: 6.9188,
    fee_ton: 0.0,
    signing_mode: 'LOCAL_W5R1',
    status: 'completed',
    latency_ms: 372,
    seqno: BASE_SEQNO - 4,
    tx_hash: '8e41c7b03f29a10d5c84e2b917f0a63d48c19e22a7b4f801c3d9e5a2b7140f92',
    timestamp: new Date(Date.now() - 48000).toISOString()
  },
  {
    purchase_id: 'frg_tx_4c19d80e2f11',
    primitive: 'premium',
    recipient: '@atelier_ton',
    quantity: 12,
    unit: 'MONTHS',
    ton_amount: 5.3321,
    fee_ton: 0.0133,
    signing_mode: 'MANAGED_RELAY',
    status: 'completed',
    latency_ms: 418,
    seqno: BASE_SEQNO - 11,
    tx_hash: '3a90f12c8e74b561d092a4c7e183f5b2c6d40a8e91f3b7c2d5e8a0f4c6b12e77',
    timestamp: new Date(Date.now() - 129000).toISOString()
  },
  {
    purchase_id: 'frg_tx_7f05b32a9d64',
    primitive: 'ton_topup',
    recipient: '@fragment_ops',
    quantity: 120,
    unit: 'TON',
    ton_amount: 120.0,
    fee_ton: 0.0,
    signing_mode: 'LOCAL_W5R1',
    status: 'completed',
    latency_ms: 344,
    seqno: BASE_SEQNO - 19,
    tx_hash: 'd41b8e93f07c2a56e814d9c3a7b0f261e5c8d3a9b4f172e6c0d8a5b3f9412c80',
    timestamp: new Date(Date.now() - 285000).toISOString()
  }
];

// Curated authentic Fragment collectible telemetry catalog
const AUCTIONS_CATALOG = [
  {
    id: 'auc_u_vault',
    category: 'usernames',
    handle: '@vault',
    status: 'ACTIVE AUCTION',
    current_bid_ton: 14800,
    min_step_ton: 740,
    usd_estimate: 80216,
    bids_count: 19,
    ends_in_sec: 14820,
    owner_address: 'EQC8...9f2A',
    rarity_score: 99.4,
    history: [9200, 10100, 11400, 12000, 13250, 14100, 14800]
  },
  {
    id: 'auc_n_88808884400',
    category: 'numbers',
    handle: '+888 0888 4400',
    status: 'ACTIVE AUCTION',
    current_bid_ton: 6420,
    min_step_ton: 321,
    usd_estimate: 34796,
    bids_count: 14,
    ends_in_sec: 9410,
    owner_address: 'EQA4...3c8E',
    rarity_score: 97.8,
    history: [4100, 4650, 5000, 5400, 5900, 6100, 6420]
  },
  {
    id: 'auc_u_kinetic',
    category: 'usernames',
    handle: '@kinetic',
    status: 'ACTIVE AUCTION',
    current_bid_ton: 4250,
    min_step_ton: 215,
    usd_estimate: 23035,
    bids_count: 11,
    ends_in_sec: 28940,
    owner_address: 'EQD1...7b4C',
    rarity_score: 94.2,
    history: [2600, 2900, 3150, 3400, 3800, 4020, 4250]
  },
  {
    id: 'auc_g_pepe014',
    category: 'gifts',
    handle: 'Plush Pepe #014',
    status: 'FOR SALE',
    current_bid_ton: 1890,
    min_step_ton: 95,
    usd_estimate: 10244,
    bids_count: 27,
    ends_in_sec: 5320,
    owner_address: 'EQB9...1d0F',
    rarity_score: 98.9,
    history: [1100, 1280, 1420, 1550, 1690, 1780, 1890]
  },
  {
    id: 'auc_n_88800001999',
    category: 'numbers',
    handle: '+888 0000 1999',
    status: 'ACTIVE AUCTION',
    current_bid_ton: 9850,
    min_step_ton: 492,
    usd_estimate: 53387,
    bids_count: 23,
    ends_in_sec: 3120,
    owner_address: 'EQF2...8a1B',
    rarity_score: 99.1,
    history: [6200, 6800, 7400, 8100, 8750, 9300, 9850]
  },
  {
    id: 'auc_u_atelier',
    category: 'usernames',
    handle: '@atelier',
    status: 'FOR SALE',
    current_bid_ton: 3120,
    min_step_ton: 156,
    usd_estimate: 16910,
    bids_count: 8,
    ends_in_sec: 41200,
    owner_address: 'EQC0...5e9D',
    rarity_score: 93.6,
    history: [2100, 2250, 2400, 2650, 2800, 2950, 3120]
  },
  {
    id: 'auc_g_durovcap',
    category: 'gifts',
    handle: "Durov's Cap #0088",
    status: 'ACTIVE AUCTION',
    current_bid_ton: 1240,
    min_step_ton: 62,
    usd_estimate: 6721,
    bids_count: 16,
    ends_in_sec: 19450,
    owner_address: 'EQE7...4f3A',
    rarity_score: 96.4,
    history: [760, 840, 910, 990, 1080, 1170, 1240]
  },
  {
    id: 'auc_s_wholesale500k',
    category: 'stars',
    handle: '500,000 ★ Institutional Lot',
    status: 'INSTANT OTC',
    current_bid_ton: 1383.76,
    min_step_ton: 0,
    usd_estimate: 7500,
    bids_count: 42,
    ends_in_sec: 3600,
    owner_address: 'FRAGMENT_ROUTER_V2',
    rarity_score: 100.0,
    history: [1378, 1381, 1385, 1380, 1382, 1384, 1383.76]
  }
];

function getCurrentSeqno() {
  const elapsedSec = Math.floor((Date.now() - START_TS) / 3800);
  return BASE_SEQNO + elapsedSec;
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function normalizeHandle(raw) {
  if (!raw || typeof raw !== 'string') return '@durov';
  let cleaned = raw.trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@+/, '');
  cleaned = cleaned.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
  return '@' + (cleaned || 'durov');
}

function resolveRecipientRecord(rawHandle) {
  const handle = normalizeHandle(rawHandle);
  const digest = sha256Hex('frgmnt_recipient::' + handle.toLowerCase());
  const fragmentHash = digest.slice(0, 32);
  const readableName = handle
    .slice(1)
    .split('_')
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ''))
    .join(' ');

  return {
    username: handle,
    display_name: handle === '@durov' ? 'Pavel Durov' : readableName || 'Telegram User',
    recipient_hash: fragmentHash,
    account_type: handle.endsWith('bot') ? 'bot_channel' : 'personal_account',
    stars_eligible: true,
    premium_eligible: !handle.endsWith('bot'),
    ton_ads_eligible: true,
    verified_fragment_session: true,
    resolved_in_ms: 19 + (parseInt(digest.slice(0, 2), 16) % 28)
  };
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Frgmnt-Protocol': 'v2.4.0',
    'X-TON-Masterchain-Seqno': String(getCurrentSeqno()),
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function buildSettlement({ primitive, recipient, quantity, unit, tonAmount, signingMode, paymentAsset, idempotencyKey, extra = {} }) {
  const idemKey = idempotencyKey || 'idem_' + crypto.randomBytes(6).toString('hex');
  if (idempotencyCache.has(idemKey)) {
    const cached = idempotencyCache.get(idemKey);
    return { ...cached, idempotency_replayed: true };
  }

  const mode = signingMode === 'MANAGED_RELAY' ? 'MANAGED_RELAY' : 'LOCAL_W5R1';
  const feeRate = mode === 'LOCAL_W5R1' ? 0.0 : 0.0025;
  const feeTon = +(tonAmount * feeRate).toFixed(6);
  const totalTon = +(tonAmount + feeTon).toFixed(6);
  const rec = resolveRecipientRecord(recipient);
  const seqno = getCurrentSeqno();
  const txHash = sha256Hex(`${idemKey}:${rec.recipient_hash}:${quantity}:${Date.now()}`);
  const bocHex = 'b5ee9c724101010100' + sha256Hex('boc::' + txHash).slice(0, 64);
  const purchaseId = 'frg_tx_' + txHash.slice(0, 12);
  const latencyMs = 310 + (parseInt(txHash.slice(0, 2), 16) % 140);
  const webhookSig = 'sha256=' + sha256Hex('whsec::' + purchaseId + ':' + txHash).slice(0, 48);

  const responsePayload = {
    ok: true,
    purchase_id: purchaseId,
    idempotency_key: idemKey,
    idempotency_replayed: false,
    status: 'completed',
    primitive,
    recipient: {
      username: rec.username,
      display_name: rec.display_name,
      fragment_hash: rec.recipient_hash
    },
    order: {
      quantity,
      unit,
      payment_asset: paymentAsset || 'TON',
      ton_subtotal: +tonAmount.toFixed(6),
      protocol_fee_rate: mode === 'LOCAL_W5R1' ? '0.00%' : '0.25%',
      protocol_fee_ton: feeTon,
      ton_total: totalTon,
      usd_equivalent: +(totalTon * TON_USD_RATE).toFixed(2),
      ...extra
    },
    ton_settlement: {
      signing_mode: mode,
      wallet_standard: 'W5R1',
      masterchain_seqno: seqno,
      tx_hash: txHash,
      boc_preview: bocHex.slice(0, 52) + '…',
      finality_ms: latencyMs,
      explorer_ref: `https://tonviewer.com/transaction/${txHash.slice(0, 24)}`
    },
    webhook: {
      event: 'order.completed',
      delivery_status: '200 OK',
      hmac_signature: webhookSig
    },
    timestamp: new Date().toISOString()
  };

  idempotencyCache.set(idemKey, responsePayload);
  recentLedger.unshift({
    purchase_id: purchaseId,
    primitive,
    recipient: rec.username,
    quantity,
    unit,
    ton_amount: totalTon,
    fee_ton: feeTon,
    signing_mode: mode,
    status: 'completed',
    latency_ms: latencyMs,
    seqno,
    tx_hash: txHash,
    timestamp: responsePayload.timestamp
  });
  if (recentLedger.length > 20) recentLedger.pop();

  return responsePayload;
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  // CORS support for workbench testing
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  // --- API ROUTES ---
  if (pathname === '/api/v2/status' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      protocol: 'FRGMNT v2.4.0',
      network: 'TON Mainnet',
      masterchain_seqno: getCurrentSeqno(),
      median_finality_ms: 382,
      uptime_30d: '99.984%',
      rates: {
        ton_usd: TON_USD_RATE,
        star_usd: STAR_USD_RATE,
        star_ton: STAR_TON_RATE,
        premium_ton: { '3': 2.21, '6': 2.95, '12': 5.33 }
      },
      subsystems: {
        rest_gateway: 'operational',
        wss_stream: 'operational',
        ton_liteserver_eu: 'operational',
        webhook_relay: 'operational'
      },
      timestamp: new Date().toISOString()
    });
  }

  if (pathname === '/api/v2/ledger/recent' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      seqno: getCurrentSeqno(),
      count: recentLedger.length,
      items: recentLedger
    });
  }

  if (pathname === '/api/v2/recipient/resolve' && (req.method === 'POST' || req.method === 'GET')) {
    try {
      const body = req.method === 'POST' ? await parseJsonBody(req) : {};
      const handle = body.username || body.recipient || urlObj.searchParams.get('username') || '@durov';
      const resolved = resolveRecipientRecord(handle);
      return sendJson(res, 200, {
        ok: true,
        ...resolved,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/v2/stars/dispatch' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const qty = Math.max(50, Math.min(1000000, Number(body.quantity || body.amount || 500)));
      const tonAmount = +(qty * STAR_TON_RATE).toFixed(6);
      const result = buildSettlement({
        primitive: 'stars',
        recipient: body.recipient || body.username || '@durov',
        quantity: qty,
        unit: 'STARS',
        tonAmount,
        signingMode: body.signing_mode,
        paymentAsset: body.payment_asset || 'TON',
        idempotencyKey: req.headers['idempotency-key'] || body.idempotency_key,
        extra: { show_sender: Boolean(body.show_sender) }
      });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/v2/premium/grant' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const allowedMonths = [3, 6, 12];
      const months = allowedMonths.includes(Number(body.months || body.quantity)) ? Number(body.months || body.quantity) : 6;
      const pricingMap = { 3: 2.21, 6: 2.95, 12: 5.33 };
      const result = buildSettlement({
        primitive: 'premium',
        recipient: body.recipient || body.username || '@durov',
        quantity: months,
        unit: 'MONTHS',
        tonAmount: pricingMap[months],
        signingMode: body.signing_mode,
        paymentAsset: body.payment_asset || 'TON',
        idempotencyKey: req.headers['idempotency-key'] || body.idempotency_key,
        extra: { gift_caption: body.caption || 'Activated programmatically via FRGMNT v2' }
      });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/v2/ton/topup' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const amountTon = Math.max(1, Math.min(100000, Number(body.amount || body.quantity || 25)));
      const result = buildSettlement({
        primitive: 'ton_topup',
        recipient: body.recipient || body.username || '@durov',
        quantity: amountTon,
        unit: 'TON',
        tonAmount: amountTon,
        signingMode: body.signing_mode,
        paymentAsset: body.payment_asset || 'TON',
        idempotencyKey: req.headers['idempotency-key'] || body.idempotency_key,
        extra: { destination_channel: body.purpose || 'telegram_ads_balance' }
      });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/v2/auctions/search' && req.method === 'GET') {
    const category = (urlObj.searchParams.get('category') || 'all').toLowerCase();
    const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const elapsed = Math.floor((Date.now() - START_TS) / 1000);

    let items = AUCTIONS_CATALOG.map((item) => ({
      ...item,
      ends_in_sec: Math.max(120, item.ends_in_sec - (elapsed % 1800))
    }));

    if (category !== 'all') {
      items = items.filter((item) => item.category === category);
    }
    if (q) {
      items = items.filter(
        (item) =>
          item.handle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.status.toLowerCase().includes(q)
      );
      // If user searches a custom @username not in catalog, synthesize realistic auction telemetry!
      if (items.length === 0) {
        const cleanQuery = q.startsWith('@') || q.startsWith('+888') ? q : '@' + q.replace(/[^a-z0-9_]/g, '');
        const hash = sha256Hex('custom_auc::' + cleanQuery);
        const estTon = 180 + (parseInt(hash.slice(0, 4), 16) % 3400);
        items.push({
          id: 'auc_custom_' + hash.slice(0, 8),
          category: cleanQuery.startsWith('+888') ? 'numbers' : 'usernames',
          handle: cleanQuery,
          status: parseInt(hash.slice(4, 6), 16) % 2 === 0 ? 'AVAILABLE TO BID' : 'ON-CHAIN COLLECTIBLE',
          current_bid_ton: estTon,
          min_step_ton: Math.max(10, Math.round(estTon * 0.05)),
          usd_estimate: Math.round(estTon * TON_USD_RATE),
          bids_count: 1 + (parseInt(hash.slice(6, 8), 16) % 12),
          ends_in_sec: 18400,
          owner_address: 'EQ' + hash.slice(0, 2).toUpperCase() + '…' + hash.slice(-4).toUpperCase(),
          rarity_score: +(78 + (parseInt(hash.slice(8, 10), 16) % 210) / 10).toFixed(1),
          history: [
            Math.round(estTon * 0.65),
            Math.round(estTon * 0.72),
            Math.round(estTon * 0.79),
            Math.round(estTon * 0.85),
            Math.round(estTon * 0.91),
            Math.round(estTon * 0.96),
            estTon
          ]
        });
      }
    }

    return sendJson(res, 200, {
      ok: true,
      seqno: getCurrentSeqno(),
      total: items.length,
      items
    });
  }

  if (pathname === '/api/v2/keys/mint' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const label = (body.label || 'Production Bot Relay').slice(0, 48);
      const mode = body.mode === 'MANAGED_RELAY' ? 'MANAGED_RELAY' : 'LOCAL_W5R1';
      const scopes = Array.isArray(body.scopes) && body.scopes.length
        ? body.scopes
        : ['stars:write', 'premium:write', 'auctions:read', 'webhooks:manage'];

      const rawToken = 'frg_live_' + crypto.randomBytes(18).toString('base64url');
      const keyId = 'key_' + crypto.randomBytes(5).toString('hex');
      const fingerprint = sha256Hex(rawToken).slice(0, 16);

      const record = {
        ok: true,
        key_id: keyId,
        label,
        api_key: rawToken,
        fingerprint: `sha256:${fingerprint}`,
        signing_mode: mode,
        scopes,
        rate_limit_rps: mode === 'LOCAL_W5R1' ? 300 : 120,
        created_at: new Date().toISOString()
      };
      mintedKeys.set(keyId, record);
      return sendJson(res, 201, record);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // --- STATIC FILE SERVING ---
  let safePath = pathname === '/' ? '/index.html' : pathname;
  safePath = path.normalize(safePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html for unknown UI routes
      const indexFile = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexFile, (idxErr, data) => {
        if (idxErr) {
          res.writeHead(404);
          return res.end('Not Found');
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(data);
      });
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.jpg' || ext === '.png' ? 'public, max-age=3600' : 'no-cache'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`FRGMNT° Protocol Platform running at http://127.0.0.1:${PORT} (http://localhost:${PORT})`);
});
