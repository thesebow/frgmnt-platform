/* ==========================================================================
   FRGMNT° — INTERACTIVE FRAGMENT API PLATFORM APPLICATION LOGIC
   Connects every architectural instrument to the live Node.js /api/v2 server
   ========================================================================== */

(function () {
  const state = {
    theme: 'alabaster',
    activeEndpoint: 'stars',
    activeLang: 'curl',
    apiKey: 'frg_live_sandbox_demo_key_94a2',
    auctionCategory: 'all',
    auctionQuery: '',
    lastResponseJson: '',
    rates: {
      ton_usd: 5.42,
      star_usd: 0.015,
      star_ton: 0.002768
    }
  };

  // --- UTILITIES ---
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#atelierToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  function formatNumber(n) {
    return Number(n).toLocaleString('en-US');
  }

  function formatDuration(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }

  function syntaxHighlightJson(obj) {
    const raw = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
    const escaped = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return escaped.replace(
      /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
      (match) => {
        let cls = 'json-num';
        if (/^"/.test(match)) {
          cls = /:$/.test(match) ? 'json-key' : 'json-str';
        } else if (/true|false|null/.test(match)) {
          cls = 'json-bool';
        }
        return `<span class="${cls}">${match}</span>`;
      }
    );
  }

  async function copyToClipboard(text, message = 'Copied to clipboard') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(message);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(message);
    }
  }

  // --- 1. STUDIO THEME TOGGLE (ALABASTER ⇄ BASALT) ---
  function toggleTheme() {
    state.theme = state.theme === 'alabaster' ? 'basalt' : 'alabaster';
    document.documentElement.setAttribute('data-theme', state.theme);
    const lbl = $('#themeLabel');
    if (lbl) lbl.textContent = state.theme === 'alabaster' ? 'Alabaster' : 'Basalt';
    showToast(`Studio lighting switched to ${state.theme.toUpperCase()}`);
  }

  $('#themeToggleBtn')?.addEventListener('click', toggleTheme);
  $('#openMintScrollBtn')?.addEventListener('click', () => {
    $('#mintPanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => $('#mintLabelInput')?.focus(), 500);
  });

  // --- 2. CALIBRATION RAIL, LIVE CLOCK & TON MAINNET TELEMETRY ---
  const railFill = $('#railGaugeFill');
  const railChapter = $('#railChapter');
  const railCoords = $('#railCoords');

  window.addEventListener('mousemove', (e) => {
    if (!railCoords) return;
    const x = String(Math.round(e.clientX)).padStart(4, '0');
    const y = String(Math.round(e.clientY)).padStart(4, '0');
    railCoords.textContent = `X:${x} Y:${y}`;
  });

  const chapterMap = [
    { id: 'hero', roman: '0 / V' },
    { id: 'primitives', roman: 'I / V' },
    { id: 'workbench', roman: 'II / V' },
    { id: 'architecture', roman: 'III / V' },
    { id: 'auctions', roman: 'IV / V' },
    { id: 'ledger', roman: 'V / V' }
  ];

  function updateScrollGauge() {
    const docH = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
    if (railFill) railFill.style.height = `${pct}%`;

    const mid = window.scrollY + window.innerHeight * 0.35;
    let activeId = 'hero';
    for (const c of chapterMap) {
      const el = document.getElementById(c.id);
      if (el && el.offsetTop <= mid) activeId = c.id;
    }
    const found = chapterMap.find((c) => c.id === activeId);
    if (railChapter && found) railChapter.textContent = found.roman;

    $$('.nav-link').forEach((link) => {
      link.classList.toggle('is-active', link.getAttribute('href') === `#${activeId}`);
    });
  }
  window.addEventListener('scroll', updateScrollGauge, { passive: true });
  updateScrollGauge();

  function updateUtcClock() {
    const el = $('#footerUtcClock');
    if (el) {
      el.textContent = new Date().toISOString().slice(11, 19) + ' UTC';
    }
  }
  updateUtcClock();
  setInterval(updateUtcClock, 1000);

  async function refreshStatus() {
    try {
      const { data } = await window.FRGMNT_API.request('/api/v2/status');
      if (data.ok) {
        const seqEl = $('#liveSeqno');
        const latEl = $('#liveLatency');
        if (seqEl) seqEl.textContent = '#' + formatNumber(data.masterchain_seqno);
        if (latEl) latEl.textContent = `${data.median_finality_ms}ms`;
        if (data.rates) {
          state.rates = data.rates;
          const badge = $('#heroRateBadge');
          if (badge) badge.textContent = `1 ★ = ${data.rates.star_ton} TON`;
        }
      }
    } catch {
      // Keep graceful baseline
    }
  }
  refreshStatus();
  setInterval(refreshStatus, 4000);

  // --- 3. HERO QUICK-DISPATCH INSTRUMENT ---
  $('#heroDispatchForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#heroDispatchBtn');
    const receiptEl = $('#heroReceipt');
    const username = ($('#heroRecipient')?.value || 'durov').trim();
    const product = $('#heroProduct')?.value || 'stars';
    const signing = $('#heroSigning')?.value || 'LOCAL_W5R1';

    if (window.FRGMNT_PRISM) window.FRGMNT_PRISM.pulseCleave();
    if (btn) btn.textContent = 'Signing…';

    let endpoint = '/api/v2/stars/dispatch';
    let payload = { recipient: username, quantity: 500, signing_mode: signing };
    if (product === 'premium') {
      endpoint = '/api/v2/premium/grant';
      payload = { recipient: username, months: 6, signing_mode: signing };
    } else if (product === 'ton') {
      endpoint = '/api/v2/ton/topup';
      payload = { recipient: username, amount: 25, signing_mode: signing };
    }

    try {
      const { data } = await window.FRGMNT_API.request(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (data.ok && receiptEl) {
        receiptEl.innerHTML = `
          <span><span class="receipt-tag">COMPLETED</span> · ${data.recipient.username} (${data.order.quantity} ${data.order.unit})</span>
          <span>TX ${data.ton_settlement.tx_hash.slice(0, 12)}… · ${data.ton_settlement.finality_ms}ms · FEE ${data.order.protocol_fee_ton} TON</span>
        `;
        receiptEl.classList.add('is-visible');
        loadRecentLedger();
        showToast(`Dispatched ${data.order.quantity} ${data.order.unit} to ${data.recipient.username}`);
      }
    } catch (err) {
      showToast('Sandbox dispatch error: ' + err.message);
    } finally {
      if (btn) btn.textContent = 'Simulate ↗';
    }
  });

  // --- 4. MECHANICAL SPECIMEN VAULT (EXPANDING MONOLITH BLADES) ---
  const blades = $$('.vault-blade');
  blades.forEach((blade) => {
    blade.addEventListener('click', (e) => {
      // Allow clicking interactive controls inside an open blade without collapsing
      if (blade.classList.contains('is-open')) return;
      blades.forEach((b) => b.classList.remove('is-open'));
      blade.classList.add('is-open');
    });
  });

  // Blade 01: Stars calculator
  const starsRange = $('#calcStarsRange');
  function syncStarsCalc() {
    if (!starsRange) return;
    const qty = Number(starsRange.value);
    const ton = qty * state.rates.star_ton;
    const relayFee = ton * 0.0025;
    $('#calcStarsQty').textContent = `${formatNumber(qty)} ★`;
    $('#calcStarsTon').textContent = `${ton.toFixed(4)} TON`;
    $('#calcStarsRelayFee').textContent = `${relayFee.toFixed(4)} TON`;
  }
  starsRange?.addEventListener('input', syncStarsCalc);
  syncStarsCalc();

  // Blade 02: Premium terms
  $$('#premTierPills .tier-pill').forEach((pill) => {
    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      $$('#premTierPills .tier-pill').forEach((p) => p.classList.remove('is-selected'));
      pill.classList.add('is-selected');
      $('#premQuoteVal').textContent = `${pill.dataset.ton} TON`;
      $('#premUsdRef').textContent = pill.dataset.usd;
    });
  });

  // Blade 03: TON Ads calculator
  const tonRange = $('#calcTonRange');
  function syncTonCalc() {
    if (!tonRange) return;
    const amt = Number(tonRange.value);
    $('#calcTonQty').textContent = `${formatNumber(amt)} TON`;
    $('#calcTonUsd').textContent = `$${formatNumber((amt * state.rates.ton_usd).toFixed(2))}`;
  }
  tonRange?.addEventListener('input', syncTonCalc);
  syncTonCalc();

  // Blade 04: Live Username Floor Probe
  async function runUsernameProbe() {
    const q = ($('#probeHandleInput')?.value || 'vault').trim();
    try {
      const { data } = await window.FRGMNT_API.request(`/api/v2/auctions/search?q=${encodeURIComponent(q)}`);
      if (data.ok && data.items.length > 0) {
        const item = data.items[0];
        $('#probeHandleOut').textContent = `${item.handle} · ${formatNumber(item.current_bid_ton)} TON`;
        $('#probeStatus').textContent = item.status;
        $('#probeStep').textContent = `+${formatNumber(item.min_step_ton)} TON`;
        $('#probeRarity').textContent = `${item.rarity_score} / 100`;
      }
    } catch {
      // ignore
    }
  }
  $('#probeHandleBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    runUsernameProbe();
  });

  // "Load in Workbench" hooks across blades & footer
  $$('[data-load-wb]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = btn.getAttribute('data-load-wb');
      selectWorkbenchEndpoint(target);
      $('#workbench')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // --- 5. LIVE API WORKBENCH & CRYPTOGRAPHIC PIPELINE ---
  const ENDPOINT_CONFIG = {
    stars: {
      method: 'POST',
      path: '/api/v2/stars/dispatch',
      qtyLabel: 'Stars Quantity (50–1M)',
      defaultQty: 1000,
      defaultRecipient: '@durov',
      showQty: true,
      showAsset: true,
      showSigning: true,
      showIdem: true
    },
    premium: {
      method: 'POST',
      path: '/api/v2/premium/grant',
      qtyLabel: 'Term (3, 6, or 12 Mo)',
      defaultQty: 6,
      defaultRecipient: '@durov',
      showQty: true,
      showAsset: true,
      showSigning: true,
      showIdem: true
    },
    ton: {
      method: 'POST',
      path: '/api/v2/ton/topup',
      qtyLabel: 'Amount (TON)',
      defaultQty: 25,
      defaultRecipient: '@fragment_ops',
      showQty: true,
      showAsset: true,
      showSigning: true,
      showIdem: true
    },
    resolve: {
      method: 'POST',
      path: '/api/v2/recipient/resolve',
      qtyLabel: 'N/A',
      defaultQty: 1,
      defaultRecipient: '@durov',
      showQty: false,
      showAsset: false,
      showSigning: false,
      showIdem: false
    },
    auctions: {
      method: 'GET',
      path: '/api/v2/auctions/search',
      qtyLabel: 'N/A',
      defaultQty: 1,
      defaultRecipient: 'vault',
      showQty: false,
      showAsset: false,
      showSigning: false,
      showIdem: false
    }
  };

  function getWorkbenchPayload() {
    const ep = state.activeEndpoint;
    const recipient = ($('#wbRecipient')?.value || '@durov').trim();
    const quantity = Number($('#wbQuantity')?.value || 500);
    const asset = $('#wbAsset')?.value || 'TON';
    const signing = $('#wbSigning')?.value || 'LOCAL_W5R1';

    if (ep === 'stars') return { recipient, quantity, payment_asset: asset, signing_mode: signing };
    if (ep === 'premium') return { recipient, months: quantity, payment_asset: asset, signing_mode: signing };
    if (ep === 'ton') return { recipient, amount: quantity, payment_asset: asset, signing_mode: signing };
    if (ep === 'resolve') return { username: recipient };
    return { q: recipient };
  }

  function renderCodeSnippet() {
    const cfg = ENDPOINT_CONFIG[state.activeEndpoint];
    const payload = getWorkbenchPayload();
    const idem = $('#wbIdemKey')?.value || 'ord_2026_88a41f';
    const baseUrl = window.FRGMNT_API?.isStaticHost ? 'https://api.frgmnt.io' : window.location.origin;
    const fullUrl = cfg.method === 'GET'
      ? `${baseUrl}${cfg.path}?q=${encodeURIComponent(payload.q || '')}`
      : `${baseUrl}${cfg.path}`;

    let snippet = '';
    if (state.activeLang === 'curl') {
      if (cfg.method === 'GET') {
        snippet = `curl -X GET "${fullUrl}" \\\n  -H "Authorization: Bearer ${state.apiKey}"`;
      } else {
        snippet = `curl -X POST "${fullUrl}" \\\n  -H "Authorization: Bearer ${state.apiKey}" \\\n  -H "Content-Type: application/json" \\\n${cfg.showIdem ? `  -H "Idempotency-Key: ${idem}" \\\n` : ''}  -d '${JSON.stringify(payload)}'`;
      }
    } else if (state.activeLang === 'python') {
      snippet = `import httpx\n\nasync with httpx.AsyncClient() as client:\n    res = await client.${cfg.method.toLowerCase()}(\n        "${fullUrl}",\n        headers={"Authorization": "Bearer ${state.apiKey}"${cfg.showIdem ? `, "Idempotency-Key": "${idem}"` : ''}},\n${cfg.method === 'POST' ? `        json=${JSON.stringify(payload, null, 8).replace(/\n/g, '\n        ')}\n` : ''}    )\n    print(res.json())`;
    } else if (state.activeLang === 'ts') {
      snippet = `const res = await fetch("${fullUrl}", {\n  method: "${cfg.method}",\n  headers: {\n    "Authorization": "Bearer ${state.apiKey}",\n    "Content-Type": "application/json"${cfg.showIdem ? `,\n    "Idempotency-Key": "${idem}"` : ''}\n  }${cfg.method === 'POST' ? `,\n  body: JSON.stringify(${JSON.stringify(payload)})` : ''}\n});\nconst settlement = await res.json();`;
    } else {
      snippet = `req, _ := http.NewRequest("${cfg.method}", "${fullUrl}", payloadBuf)\nreq.Header.Set("Authorization", "Bearer ${state.apiKey}")\nreq.Header.Set("Content-Type", "application/json")\n${cfg.showIdem ? `req.Header.Set("Idempotency-Key", "${idem}")\n` : ''}resp, err := http.DefaultClient.Do(req)`;
    }

    const codeEl = $('#wbCodeSnippet');
    if (codeEl) codeEl.textContent = snippet;
  }

  function selectWorkbenchEndpoint(epKey) {
    if (!ENDPOINT_CONFIG[epKey]) return;
    state.activeEndpoint = epKey;
    const cfg = ENDPOINT_CONFIG[epKey];

    $$('.wb-tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.dataset.wbEndpoint === epKey);
    });

    $('#wbQuantityLabel').textContent = cfg.qtyLabel;
    $('#wbQuantity').value = cfg.defaultQty;
    $('#wbRecipient').value = cfg.defaultRecipient;

    $('#wbQuantityWrap').style.display = cfg.showQty ? '' : 'none';
    $('#wbAssetWrap').style.display = cfg.showAsset ? '' : 'none';
    $('#wbSigningWrap').style.display = cfg.showSigning ? '' : 'none';
    $('#wbIdemWrap').style.display = cfg.showIdem ? '' : 'none';

    renderCodeSnippet();
  }

  $$('.wb-tab').forEach((tab) => {
    tab.addEventListener('click', () => selectWorkbenchEndpoint(tab.dataset.wbEndpoint));
  });

  $$('.sdk-lang').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.sdk-lang').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.activeLang = btn.dataset.lang;
      renderCodeSnippet();
    });
  });

  ['#wbRecipient', '#wbQuantity', '#wbAsset', '#wbSigning', '#wbIdemKey'].forEach((sel) => {
    $(sel)?.addEventListener('input', renderCodeSnippet);
    $(sel)?.addEventListener('change', renderCodeSnippet);
  });

  $('#wbRegenIdem')?.addEventListener('click', () => {
    const rnd = Math.random().toString(16).slice(2, 10);
    $('#wbIdemKey').value = `ord_2026_${rnd}`;
    renderCodeSnippet();
    showToast('Fresh Idempotency-Key generated');
  });

  $('#copyCodeBtn')?.addEventListener('click', () => {
    copyToClipboard($('#wbCodeSnippet')?.textContent || '', 'Code snippet copied');
  });

  $('#copyRespBtn')?.addEventListener('click', () => {
    copyToClipboard(state.lastResponseJson || '{}', 'Response JSON copied');
  });

  async function animatePipeline(totalMs) {
    const nodes = $$('#pipelineSteps .pipe-node');
    nodes.forEach((n) => {
      n.classList.remove('is-running', 'is-done');
      n.querySelector('[data-ms]').textContent = '…';
    });

    const weights = [0.12, 0.14, 0.22, 0.38, 0.14];
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].classList.add('is-running');
      await new Promise((r) => setTimeout(r, 95));
      nodes[i].classList.remove('is-running');
      nodes[i].classList.add('is-done');
      const stageMs = Math.max(4, Math.round(totalMs * weights[i]));
      nodes[i].querySelector('[data-ms]').textContent = `${stageMs} ms`;
    }
  }

  async function executeWorkbench() {
    const cfg = ENDPOINT_CONFIG[state.activeEndpoint];
    const payload = getWorkbenchPayload();
    const idem = $('#wbIdemKey')?.value || 'ord_2026_88a41f';
    const url = cfg.method === 'GET'
      ? `${cfg.path}?q=${encodeURIComponent(payload.q || '')}`
      : cfg.path;

    if (window.FRGMNT_PRISM) window.FRGMNT_PRISM.pulseCleave();

    const start = performance.now();
    const statusBadge = $('#wbStatusCode');
    if (statusBadge) statusBadge.textContent = 'EXECUTING…';

    try {
      const opts = {
        method: cfg.method,
        headers: {
          'Authorization': `Bearer ${state.apiKey}`,
          'Content-Type': 'application/json'
        }
      };
      if (cfg.showIdem) opts.headers['Idempotency-Key'] = idem;
      if (cfg.method === 'POST') opts.body = JSON.stringify(payload);

      const { status, data } = await window.FRGMNT_API.request(url, opts);
      const elapsed = Math.max(12, Math.round(performance.now() - start));

      await animatePipeline(data.ton_settlement?.finality_ms || elapsed + 48);

      state.lastResponseJson = JSON.stringify(data, null, 2);
      $('#wbResponseOut').innerHTML = syntaxHighlightJson(data);
      if (statusBadge) statusBadge.textContent = `${status} OK`;
      $('#wbResponseMs').textContent = `${elapsed}ms RTT`;
      loadRecentLedger();
    } catch (err) {
      if (statusBadge) statusBadge.textContent = 'ERROR';
      $('#wbResponseOut').textContent = JSON.stringify({ ok: false, error: err.message }, null, 2);
    }
  }

  $('#wbExecuteBtn')?.addEventListener('click', executeWorkbench);

  async function loadRecentLedger() {
    try {
      const { data } = await window.FRGMNT_API.request('/api/v2/ledger/recent');
      const tape = $('#liveLedgerTape');
      if (data.ok && tape) {
        tape.innerHTML = data.items
          .slice(0, 6)
          .map(
            (item) =>
              `<span class="ledger-chip"><strong>${item.recipient}</strong> · ${formatNumber(item.quantity)} ${item.unit} · ${item.ton_amount} TON (${item.signing_mode})</span>`
          )
          .join('');
      }
    } catch {
      // ignore
    }
  }

  // Initialize workbench with a live initial call so response pane is rich immediately
  selectWorkbenchEndpoint('stars');
  loadRecentLedger();
  executeWorkbench();

  // --- 6. ARCHITECTURE CUSTODY MODE COMPARATOR ---
  const ARCH_MODES = {
    local: {
      title: 'DATA BOUNDARY // YOUR SEED NEVER CROSSES THE WIRE',
      step1: 'Holds 24-word seed locally. Signs exact W5R1 BOC payload via open-source SDK.',
      step2: 'Verifies recipient hash, locks Fragment session quote, broadcasts signed BOC only.',
      step3: 'Executes atomic settlement & returns verified masterchain tx_hash in ~3.8s.',
      guarantees: [
        ['Zero Seed Custody', 'Our servers never receive, log, or cache your TON mnemonic. Only pre-signed Bag-of-Cells (BOC) bytes transit HTTPS.'],
        ['Idempotency Lock', 'Pass a stable <code>Idempotency-Key</code> per shop order. Network timeouts replay the exact receipt without double-charging.'],
        ['Reconciliation State', 'Ambiguous chain delays enter <code>reconciliation_required</code> rather than blindly re-issuing funds — protecting your float.'],
        ['Fernet + HMAC', 'Session cookies are encrypted at rest with rotating AES-128 Fernet envelopes; every webhook carries HMAC-SHA256 verification.']
      ]
    },
    relay: {
      title: 'TURNKEY BOUNDARY // ZERO KYC & INSTANT LIQUIDITY POOL',
      step1: 'Your bot dispatches recipient + quantity authenticated by scoped Bearer token.',
      step2: 'FRGMNT Liquidity Vault quotes live TON/USDT rate & signs from HSM-backed hot pools.',
      step3: 'Instant delivery on Fragment + HMAC-SHA256 webhook confirmation in ~420ms.',
      guarantees: [
        ['No Fragment KYC', 'Launch Telegram Stars & Premium stores in 5 minutes without maintaining verified Fragment sessions or Tonkeeper cookies.'],
        ['Multi-Asset Funding', 'Fund your liquidity float in native TON, USDT (TON Jetton), or GRAM with automatic rebalancing alerts.'],
        ['Transparent 0.25% Cap', 'Flat 25 bps relay spread shown explicitly in every JSON receipt — zero hidden spread slippage.'],
        ['Circuit Breakers', 'Per-key daily spend caps, IP allowlists, and automatic 429 retry-after backoff headers built into the gateway.']
      ]
    }
  };

  $$('[data-arch-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.archMode;
      const cfg = ARCH_MODES[m];
      if (!cfg) return;
      $$('[data-arch-mode]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');

      $('#archSchematicTitle').textContent = cfg.title;
      $('#archStep1').textContent = cfg.step1;
      $('#archStep2').textContent = cfg.step2;
      $('#archStep3').textContent = cfg.step3;
      $('#archGuarantees').innerHTML = cfg.guarantees
        .map(([k, v]) => `<li><strong>${k}</strong><span>${v}</span></li>`)
        .join('');
    });
  });

  // --- 7. COLLECTIBLE AUCTION TELEMETRY ORDERBOOK & SLIDE-OVER DRAWER ---
  function buildSparklineSvg(values, w = 96, h = 26) {
    if (!values || values.length < 2) return '';
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values
      .map((v, i) => {
        const x = (i / (values.length - 1)) * (w - 4) + 2;
        const y = h - 3 - ((v - min) / span) * (h - 6);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return `<svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="var(--brass)" stroke-width="1.6" points="${pts}" /></svg>`;
  }

  let currentAuctions = [];

  async function fetchAuctions() {
    const params = new URLSearchParams({
      category: state.auctionCategory,
      q: state.auctionQuery
    });
    try {
      const { data } = await window.FRGMNT_API.request(`/api/v2/auctions/search?${params.toString()}`);
      if (data.ok) {
        currentAuctions = data.items;
        renderAuctionsTable(data.items);
      }
    } catch {
      // ignore
    }
  }

  function renderAuctionsTable(items) {
    const tbody = $('#auctionTableBody');
    if (!tbody) return;
    tbody.innerHTML = items
      .map(
        (item, idx) => `
      <tr data-auction-idx="${idx}">
        <td>
          <span class="ob-handle">${item.handle}</span>
          <span class="ob-cat">${item.category} · ${item.bids_count} bids</span>
        </td>
        <td><span class="ob-status ${item.status.includes('ACTIVE') || item.status.includes('INSTANT') ? 'is-live' : ''}">${item.status}</span></td>
        <td>
          <span class="ob-price">${formatNumber(item.current_bid_ton)} TON</span>
          <span class="ob-usd">≈ $${formatNumber(item.usd_estimate)}</span>
        </td>
        <td style="font-family:var(--font-mono); color:var(--ink-secondary);">${item.min_step_ton ? `+${formatNumber(item.min_step_ton)} TON` : 'FIXED OTC'}</td>
        <td>${buildSparklineSvg(item.history)}</td>
        <td style="font-family:var(--font-mono); font-weight:600; color:var(--brass);">${item.rarity_score}</td>
        <td style="font-family:var(--font-mono); font-size:0.8rem;">${formatDuration(item.ends_in_sec)}</td>
      </tr>`
      )
      .join('');

    $$('#auctionTableBody tr').forEach((row) => {
      row.addEventListener('click', () => {
        const item = currentAuctions[Number(row.dataset.auctionIdx)];
        if (item) openSpecimenDrawer(item);
      });
    });
  }

  $$('.filter-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.filter-tab').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.auctionCategory = btn.dataset.cat;
      fetchAuctions();
    });
  });

  let searchDebounce = null;
  $('#auctionSearchInput')?.addEventListener('input', (e) => {
    state.auctionQuery = e.target.value;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(fetchAuctions, 220);
  });

  function openSpecimenDrawer(item) {
    const drawer = $('#specimenDrawer');
    const body = $('#drawerBody');
    const backdrop = $('#overlayBackdrop');
    if (!drawer || !body) return;

    const wssSnippet = JSON.stringify(
      {
        op: 'subscribe',
        channel: `auctions.${item.category}`,
        target: item.handle,
        events: ['bid.placed', 'auction.closing_5m', 'settlement.finalized']
      },
      null,
      2
    );

    body.innerHTML = `
      <div>
        <div style="font-family:var(--font-mono); font-size:0.7rem; letter-spacing:0.12em; color:var(--brass); text-transform:uppercase; margin-bottom:6px;">
          ${item.category} // ${item.status}
        </div>
        <h3 style="margin:0 0 8px; font-family:var(--font-display); font-size:2.1rem; letter-spacing:-0.03em;">${item.handle}</h3>
        <div style="font-family:var(--font-mono); font-size:0.78rem; color:var(--ink-muted);">
          CUSTODIAN: <strong style="color:var(--ink);">${item.owner_address}</strong> · RARITY ${item.rarity_score}/100
        </div>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; border-top:1px solid var(--hairline); border-bottom:1px solid var(--hairline); padding:18px 0;">
        <div>
          <div class="inst-stat-label">CURRENT FLOOR / BID</div>
          <div style="font-family:var(--font-mono); font-size:1.35rem; font-weight:700;">${formatNumber(item.current_bid_ton)} TON</div>
          <div style="font-family:var(--font-mono); font-size:0.75rem; color:var(--ink-muted);">≈ $${formatNumber(item.usd_estimate)} USD</div>
        </div>
        <div>
          <div class="inst-stat-label">REMAINING WINDOW</div>
          <div style="font-family:var(--font-mono); font-size:1.25rem; font-weight:600; color:var(--ruby);">${formatDuration(item.ends_in_sec)}</div>
          <div style="font-family:var(--font-mono); font-size:0.75rem; color:var(--ink-muted);">${item.bids_count} on-chain bids</div>
        </div>
      </div>

      <div>
        <div class="inst-stat-label" style="margin-bottom:10px;">7-STEP BID TRAJECTORY (TON)</div>
        <div style="border:1px solid var(--hairline-strong); padding:18px; background:var(--bg);">
          ${buildSparklineSvg(item.history, 380, 90).replace('class="sparkline-svg"', 'style="width:100%;height:90px;display:block;"')}
        </div>
      </div>

      <div>
        <div class="inst-stat-label" style="margin-bottom:8px;">WEBSOCKET WATCHER PAYLOAD</div>
        <pre class="code-plate" style="max-height:180px;">${wssSnippet}</pre>
      </div>

      <button type="button" class="dispatch-submit" id="drawerCopyWss" style="padding:14px 18px; width:100%;">
        Copy WebSocket Subscription ↗
      </button>
    `;

    $('#drawerCopyWss')?.addEventListener('click', () => {
      copyToClipboard(wssSnippet, `WebSocket watcher for ${item.handle} copied`);
    });

    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop?.classList.add('is-open');
  }

  function closeOverlays() {
    $('#specimenDrawer')?.classList.remove('is-open');
    $('#specimenDrawer')?.setAttribute('aria-hidden', 'true');
    $('#cmdModal')?.classList.remove('is-open');
    $('#overlayBackdrop')?.classList.remove('is-open');
  }

  $('#drawerCloseBtn')?.addEventListener('click', closeOverlays);
  $('#overlayBackdrop')?.addEventListener('click', closeOverlays);

  fetchAuctions();

  // --- 8. FEE LEDGER VOLUME ARCHITECT & LIVE API KEY FOUNDRY ---
  const volSlider = $('#volSlider');
  function syncVolumeArchitect() {
    if (!volSlider) return;
    const stars = Number(volSlider.value);
    const usd = stars * state.rates.star_usd;
    const relayFee = usd * 0.0025;
    $('#volStarsDisplay').innerHTML = `${formatNumber(stars)} <span>★ / mo</span>`;
    $('#volUsdDisplay').textContent = `$${formatNumber(Math.round(usd))} / mo`;
    $('#feeRelayMonthly').textContent = `$${relayFee.toFixed(2)} / mo`;
    $('#feeRpsTier').textContent = stars >= 2000000 ? '1,200 RPS DEDICATED' : '300 → 1,200 RPS';
  }
  volSlider?.addEventListener('input', syncVolumeArchitect);
  syncVolumeArchitect();

  $('#mintKeyBtn')?.addEventListener('click', async () => {
    const label = ($('#mintLabelInput')?.value || 'Production Stars Bot').trim();
    const scopes = $$('#mintPanel .scope-chip input:checked').map((i) => i.value);
    const btn = $('#mintKeyBtn');
    btn.textContent = 'Minting Credential…';

    try {
      const { data } = await window.FRGMNT_API.request('/api/v2/keys/mint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, scopes, mode: 'LOCAL_W5R1' })
      });
      if (data.ok) {
        state.apiKey = data.api_key;
        $('#mintedKeyValue').textContent = data.api_key;
        $('#mintedKeyMeta').textContent = `${data.key_id} · ${data.fingerprint} · ${data.rate_limit_rps} req/s`;
        $('#mintedKeyOutput').classList.add('is-visible');
        $('#wbAuthBadge').textContent = `AUTH: ${data.key_id.toUpperCase()}`;
        renderCodeSnippet();
        showToast('Live sandbox API key minted & injected into Workbench');
      }
    } catch (err) {
      showToast('Mint error: ' + err.message);
    } finally {
      btn.textContent = 'Mint Live API Key ↗';
    }
  });

  $('#copyMintedKeyBtn')?.addEventListener('click', () => {
    copyToClipboard($('#mintedKeyValue')?.textContent || '', 'API Key copied');
  });

  // --- 9. ⌘K COMMAND PALETTE ---
  const COMMANDS = [
    { label: 'Execute POST /api/v2/stars/dispatch', hint: 'WORKBENCH', action: () => { selectWorkbenchEndpoint('stars'); $('#workbench').scrollIntoView({ behavior: 'smooth' }); } },
    { label: 'Execute POST /api/v2/premium/grant', hint: 'WORKBENCH', action: () => { selectWorkbenchEndpoint('premium'); $('#workbench').scrollIntoView({ behavior: 'smooth' }); } },
    { label: 'Execute POST /api/v2/ton/topup', hint: 'WORKBENCH', action: () => { selectWorkbenchEndpoint('ton'); $('#workbench').scrollIntoView({ behavior: 'smooth' }); } },
    { label: 'Switch Studio Lighting (Alabaster ⇄ Basalt)', hint: 'THEME', action: toggleTheme },
    { label: 'Trigger 3D Crystal Facet Cleave', hint: 'VISUAL', action: () => { window.FRGMNT_PRISM?.pulseCleave(); $('#hero').scrollIntoView({ behavior: 'smooth' }); } },
    { label: 'Mint New Scoped Sandbox API Key', hint: 'FOUNDRY', action: () => { $('#mintPanel').scrollIntoView({ behavior: 'smooth' }); $('#mintKeyBtn').click(); } },
    { label: 'Inspect Collectible Auction Orderbook', hint: 'TELEMETRY', action: () => { $('#auctions').scrollIntoView({ behavior: 'smooth' }); } },
    { label: 'Inspect Zero-Custody W5R1 Architecture', hint: 'SECURITY', action: () => { $('#architecture').scrollIntoView({ behavior: 'smooth' }); } }
  ];

  function renderCommands(filter = '') {
    const list = $('#cmdList');
    if (!list) return;
    const q = filter.trim().toLowerCase();
    const matched = COMMANDS.filter(
      (c) => !q || c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
    );
    list.innerHTML = matched
      .map(
        (c, i) =>
          `<li class="cmd-item" data-cmd-idx="${i}"><span>${c.label}</span><span>${c.hint}</span></li>`
      )
      .join('');
    $$('.cmd-item', list).forEach((el, idx) => {
      el.addEventListener('click', () => {
        closeOverlays();
        matched[idx].action();
      });
    });
  }

  function openCmdPalette() {
    closeOverlays();
    $('#cmdModal')?.classList.add('is-open');
    $('#overlayBackdrop')?.classList.add('is-open');
    const inp = $('#cmdInput');
    if (inp) {
      inp.value = '';
      renderCommands('');
      setTimeout(() => inp.focus(), 40);
    }
  }

  $('#cmdPaletteBtn')?.addEventListener('click', openCmdPalette);
  $('#cmdInput')?.addEventListener('input', (e) => renderCommands(e.target.value));

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if ($('#cmdModal')?.classList.contains('is-open')) closeOverlays();
      else openCmdPalette();
    } else if (e.key === 'Escape') {
      closeOverlays();
    }
  });
})();
