/* ==========================================================================
   FRAGMENT API — TELEGRAM-STYLE INTERACTIVE CLIENT LOGIC
   Zero heavy animation loops · IntersectionObserver scroll spy · 60fps UI
   ========================================================================== */

(function () {
  const state = {
    theme: 'day',
    simProduct: 'stars',
    simValue: 500,
    simSigning: 'LOCAL_W5R1',
    activeEndpoint: 'stars',
    activeLang: 'curl',
    apiKey: 'frg_live_sandbox_demo_key_94a2',
    marketCategory: 'all',
    marketQuery: '',
    lastResponseJson: '',
    rates: {
      ton_usd: 5.42,
      star_usd: 0.015,
      star_ton: 0.002768,
      premium_ton: { '3': 2.21, '6': 2.95, '12': 5.33 }
    }
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#tgToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2500);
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

  // --- 1. TELEGRAM DAY / NIGHT THEME & MOBILE MENU ---
  function toggleTheme() {
    state.theme = state.theme === 'day' ? 'night' : 'day';
    document.documentElement.setAttribute('data-theme', state.theme);
    const icon = $('#themeIcon');
    if (icon) {
      icon.innerHTML =
        state.theme === 'night'
          ? '<circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />'
          : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />';
    }
    showToast(state.theme === 'night' ? 'Telegram Night theme enabled' : 'Telegram Day theme enabled');
  }

  $('#themeToggleBtn')?.addEventListener('click', toggleTheme);

  const mobileBtn = $('#mobileMenuBtn');
  const mobilePanel = $('#mobileNavPanel');
  function closeMobileMenu() {
    mobilePanel?.classList.remove('is-open');
    mobileBtn?.setAttribute('aria-expanded', 'false');
  }
  mobileBtn?.addEventListener('click', () => {
    const open = mobilePanel.classList.toggle('is-open');
    mobileBtn.setAttribute('aria-expanded', String(open));
  });
  $$('#mobileNavPanel a').forEach((link) => link.addEventListener('click', closeMobileMenu));

  // Lightweight IntersectionObserver nav spy (zero scroll listener overhead)
  const heroSection = $('.hero-section');
  const sections = ['modules', 'playground', 'security', 'market', 'pricing']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          if (entry.target === heroSection) {
            $$('.tg-nav a').forEach((a) => a.classList.remove('is-active'));
          } else {
            $$('.tg-nav a').forEach((a) => {
              a.classList.toggle('is-active', a.getAttribute('href') === `#${entry.target.id}`);
            });
          }
        });
      },
      { rootMargin: '-30% 0px -55% 0px' }
    );
    if (heroSection) obs.observe(heroSection);
    sections.forEach((sec) => obs.observe(sec));
  }

  // Live UTC Clock & TON Mainnet Telemetry
  function updateUtcClock() {
    const el = $('#footerUtcClock');
    if (el) el.textContent = new Date().toISOString().slice(11, 19) + ' UTC';
  }
  updateUtcClock();
  setInterval(updateUtcClock, 1000);

  async function refreshStatus() {
    try {
      const { data } = await window.FRGMNT_API.request('/api/v2/status');
      if (data.ok) {
        const seqEl = $('#liveSeqno');
        if (seqEl) seqEl.textContent = '#' + formatNumber(data.masterchain_seqno);
        if (data.rates) {
          state.rates = { ...state.rates, ...data.rates };
          const badge = $('#heroRateBadge');
          if (badge) badge.textContent = `1 ★ = ${data.rates.star_ton} TON`;
          renderSimQuote();
        }
      }
    } catch {
      // Keep baseline
    }
  }
  refreshStatus();
  setInterval(refreshStatus, 5000);

  // --- 2. HERO TELEGRAM × FRAGMENT BOT SIMULATOR ---
  const SIM_PRESETS = {
    stars: {
      label: 'Select Stars Package',
      items: [
        { val: 50, text: '50 ★' },
        { val: 500, text: '500 ★' },
        { val: 2500, text: '2,500 ★' },
        { val: 10000, text: '10K ★' }
      ],
      defaultVal: 500
    },
    premium: {
      label: 'Select Premium Term',
      items: [
        { val: 3, text: '3 Months' },
        { val: 6, text: '6 Months' },
        { val: 12, text: '12 Months' }
      ],
      defaultVal: 6
    },
    ton: {
      label: 'Select TON Top-Up',
      items: [
        { val: 10, text: '10 TON' },
        { val: 25, text: '25 TON' },
        { val: 100, text: '100 TON' },
        { val: 500, text: '500 TON' }
      ],
      defaultVal: 25
    }
  };

  function renderSimPresets() {
    const cfg = SIM_PRESETS[state.simProduct];
    const container = $('#simPresets');
    const lbl = $('#simPresetLabel');
    if (lbl) lbl.textContent = cfg.label;
    if (!container) return;

    container.style.gridTemplateColumns = `repeat(${cfg.items.length}, 1fr)`;
    container.innerHTML = cfg.items
      .map(
        (item) =>
          `<button type="button" class="preset-chip ${item.val === state.simValue ? 'is-active' : ''}" data-preset-val="${item.val}">${item.text}</button>`
      )
      .join('');

    $$('.preset-chip', container).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.simValue = Number(btn.dataset.presetVal);
        $$('.preset-chip', container).forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        renderSimQuote();
      });
    });
    renderSimQuote();
  }

  function renderSimQuote() {
    let ton = 0;
    if (state.simProduct === 'stars') {
      ton = state.simValue * state.rates.star_ton;
    } else if (state.simProduct === 'premium') {
      ton = state.rates.premium_ton[String(state.simValue)] || 2.95;
    } else {
      ton = state.simValue;
    }
    const fee = state.simSigning === 'MANAGED_RELAY' ? ton * 0.0025 : 0;
    const totalTon = ton + fee;
    const usd = totalTon * state.rates.ton_usd;
    const tonEl = $('#simTonQuote');
    const usdEl = $('#simUsdEstimate');
    if (tonEl) tonEl.textContent = `${totalTon.toFixed(4)} TON`;
    if (usdEl) usdEl.textContent = `≈ $${usd.toFixed(2)}`;
  }

  $$('[data-sim-product]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('[data-sim-product]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.simProduct = btn.dataset.simProduct;
      state.simValue = SIM_PRESETS[state.simProduct].defaultVal;
      renderSimPresets();
    });
  });

  $('#simSigningToggle')?.addEventListener('click', () => {
    state.simSigning = state.simSigning === 'LOCAL_W5R1' ? 'MANAGED_RELAY' : 'LOCAL_W5R1';
    $('#simSigningToggle').textContent =
      state.simSigning === 'LOCAL_W5R1' ? 'Local W5R1 (0%)' : 'Managed Relay (0.25%)';
    renderSimQuote();
  });

  renderSimPresets();

  $('#heroDispatchForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#heroDispatchBtn');
    const username = ($('#heroRecipient')?.value || 'durov').trim();
    if (btn) btn.textContent = 'Signing & Sending…';

    let endpoint = '/api/v2/stars/dispatch';
    let payload = { recipient: username, quantity: state.simValue, signing_mode: state.simSigning };
    if (state.simProduct === 'premium') {
      endpoint = '/api/v2/premium/grant';
      payload = { recipient: username, months: state.simValue, signing_mode: state.simSigning };
    } else if (state.simProduct === 'ton') {
      endpoint = '/api/v2/ton/topup';
      payload = { recipient: username, amount: state.simValue, signing_mode: state.simSigning };
    }

    try {
      const { data } = await window.FRGMNT_API.request(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (data.ok) {
        const bubble = $('#heroReceiptBubble');
        $('#bubbleTime').textContent = 'just now';
        $('#bubbleMessage').innerHTML = `Delivered <strong>${formatNumber(data.order.quantity)} ${data.order.unit}</strong> to <strong>${data.recipient.username}</strong>`;
        $('#bubbleTxMeta').innerHTML = `
          <span>TX ${data.ton_settlement.tx_hash.slice(0, 12)}…</span>
          <span>${data.ton_settlement.finality_ms}ms</span>
          <span>Fee: ${data.order.protocol_fee_ton} TON</span>
        `;
        bubble?.classList.remove('is-fresh');
        void bubble?.offsetWidth;
        bubble?.classList.add('is-fresh');
        loadRecentLedger();
        showToast(`Delivered ${formatNumber(data.order.quantity)} ${data.order.unit} to ${data.recipient.username}`);
      }
    } catch (err) {
      showToast('Sandbox error: ' + err.message);
    } finally {
      if (btn) btn.textContent = 'Send via Fragment API';
    }
  });

  // --- 3. CORE API MODULES SPLIT EXPLORER ---
  $$('.module-item').forEach((item) => {
    item.addEventListener('click', () => {
      const target = item.dataset.module;
      $$('.module-item').forEach((b) => b.classList.remove('is-active'));
      item.classList.add('is-active');
      $$('.detail-pane').forEach((p) => p.classList.toggle('is-active', p.dataset.pane === target));
    });
  });

  // Module Calculators
  const starsRange = $('#calcStarsRange');
  function syncStarsCalc() {
    if (!starsRange) return;
    const qty = Number(starsRange.value);
    const ton = qty * state.rates.star_ton;
    $('#calcStarsQty').textContent = `${formatNumber(qty)} ★`;
    $('#calcStarsTon').textContent = `${ton.toFixed(4)} TON`;
    $('#calcStarsRelayFee').textContent = `${(ton * 0.0025).toFixed(4)} TON`;
  }
  starsRange?.addEventListener('input', syncStarsCalc);
  syncStarsCalc();

  $$('#premTermGrid .term-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('#premTermGrid .term-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      $('#premQuoteVal').textContent = `${btn.dataset.ton} TON`;
      $('#premUsdRef').textContent = btn.dataset.usd;
    });
  });

  const tonRange = $('#calcTonRange');
  function syncTonCalc() {
    if (!tonRange) return;
    const amt = Number(tonRange.value);
    $('#calcTonQty').textContent = `${formatNumber(amt)} TON`;
    $('#calcTonUsd').textContent = `$${formatNumber((amt * state.rates.ton_usd).toFixed(2))}`;
  }
  tonRange?.addEventListener('input', syncTonCalc);
  syncTonCalc();

  async function runHandleProbe() {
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
  $('#probeHandleBtn')?.addEventListener('click', runHandleProbe);

  $$('[data-load-pg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectEndpoint(btn.dataset.loadPg);
      $('#playground')?.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // --- 4. LIVE API PLAYGROUND ---
  const ENDPOINTS = {
    stars: { method: 'POST', path: '/api/v2/stars/dispatch', qtyLabel: 'Stars Quantity', defaultQty: 1000, defaultRecipient: '@durov', showQty: true, showAsset: true, showSigning: true, showIdem: true },
    premium: { method: 'POST', path: '/api/v2/premium/grant', qtyLabel: 'Term (3, 6, 12 Mo)', defaultQty: 6, defaultRecipient: '@durov', showQty: true, showAsset: true, showSigning: true, showIdem: true },
    ton: { method: 'POST', path: '/api/v2/ton/topup', qtyLabel: 'Amount (TON)', defaultQty: 25, defaultRecipient: '@fragment_ops', showQty: true, showAsset: true, showSigning: true, showIdem: true },
    resolve: { method: 'POST', path: '/api/v2/recipient/resolve', qtyLabel: 'N/A', defaultQty: 1, defaultRecipient: '@durov', showQty: false, showAsset: false, showSigning: false, showIdem: false },
    auctions: { method: 'GET', path: '/api/v2/auctions/search', qtyLabel: 'N/A', defaultQty: 1, defaultRecipient: 'vault', showQty: false, showAsset: false, showSigning: false, showIdem: false }
  };

  function getPlaygroundPayload() {
    const ep = state.activeEndpoint;
    const recipient = ($('#pgRecipient')?.value || '@durov').trim();
    const quantity = Number($('#pgQuantity')?.value || 500);
    const asset = $('#pgAsset')?.value || 'TON';
    const signing = $('#pgSigning')?.value || 'LOCAL_W5R1';

    if (ep === 'stars') return { recipient, quantity, payment_asset: asset, signing_mode: signing };
    if (ep === 'premium') return { recipient, months: quantity, payment_asset: asset, signing_mode: signing };
    if (ep === 'ton') return { recipient, amount: quantity, payment_asset: asset, signing_mode: signing };
    if (ep === 'resolve') return { username: recipient };
    return { q: recipient };
  }

  function renderCodeSnippet() {
    const cfg = ENDPOINTS[state.activeEndpoint];
    const payload = getPlaygroundPayload();
    const idem = $('#pgIdemKey')?.value || 'ord_2026_91f2a4';
    const baseUrl = window.FRGMNT_API?.isStaticHost ? 'https://api.fragment-api.io' : window.location.origin;
    const fullUrl = cfg.method === 'GET' ? `${baseUrl}${cfg.path}?q=${encodeURIComponent(payload.q || '')}` : `${baseUrl}${cfg.path}`;

    let code = '';
    if (state.activeLang === 'curl') {
      code =
        cfg.method === 'GET'
          ? `curl -X GET "${fullUrl}" \\\n  -H "Authorization: Bearer ${state.apiKey}"`
          : `curl -X POST "${fullUrl}" \\\n  -H "Authorization: Bearer ${state.apiKey}" \\\n  -H "Content-Type: application/json" \\\n${cfg.showIdem ? `  -H "Idempotency-Key: ${idem}" \\\n` : ''}  -d '${JSON.stringify(payload)}'`;
    } else if (state.activeLang === 'python') {
      code = `import httpx\n\nasync with httpx.AsyncClient() as client:\n    res = await client.${cfg.method.toLowerCase()}(\n        "${fullUrl}",\n        headers={"Authorization": "Bearer ${state.apiKey}"${cfg.showIdem ? `, "Idempotency-Key": "${idem}"` : ''}},\n${cfg.method === 'POST' ? `        json=${JSON.stringify(payload)}\n` : ''}    )\n    print(res.json())`;
    } else if (state.activeLang === 'ts') {
      code = `const res = await fetch("${fullUrl}", {\n  method: "${cfg.method}",\n  headers: {\n    "Authorization": "Bearer ${state.apiKey}",\n    "Content-Type": "application/json"${cfg.showIdem ? `,\n    "Idempotency-Key": "${idem}"` : ''}\n  }${cfg.method === 'POST' ? `,\n  body: JSON.stringify(${JSON.stringify(payload)})` : ''}\n});\nconst data = await res.json();`;
    } else {
      code = `req, _ := http.NewRequest("${cfg.method}", "${fullUrl}", body)\nreq.Header.Set("Authorization", "Bearer ${state.apiKey}")\nreq.Header.Set("Content-Type", "application/json")\n${cfg.showIdem ? `req.Header.Set("Idempotency-Key", "${idem}")\n` : ''}resp, err := http.DefaultClient.Do(req)`;
    }

    const box = $('#pgCodeSnippet');
    if (box) box.textContent = code;
  }

  function selectEndpoint(epKey) {
    const cfg = ENDPOINTS[epKey];
    if (!cfg) return;
    state.activeEndpoint = epKey;
    $$('.pg-tab').forEach((t) => t.classList.toggle('is-active', t.dataset.pgEp === epKey));

    $('#pgQuantityLabel').textContent = cfg.qtyLabel;
    $('#pgQuantity').value = cfg.defaultQty;
    $('#pgRecipient').value = cfg.defaultRecipient;

    $('#pgQuantityWrap').style.display = cfg.showQty ? '' : 'none';
    $('#pgAssetWrap').style.display = cfg.showAsset ? '' : 'none';
    $('#pgSigningWrap').style.display = cfg.showSigning ? '' : 'none';
    $('#pgIdemWrap').style.display = cfg.showIdem ? '' : 'none';
    renderCodeSnippet();
  }

  $$('.pg-tab').forEach((tab) => tab.addEventListener('click', () => selectEndpoint(tab.dataset.pgEp)));
  $$('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.lang-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.activeLang = btn.dataset.lang;
      renderCodeSnippet();
    });
  });

  ['#pgRecipient', '#pgQuantity', '#pgAsset', '#pgSigning', '#pgIdemKey'].forEach((sel) => {
    $(sel)?.addEventListener('input', renderCodeSnippet);
    $(sel)?.addEventListener('change', renderCodeSnippet);
  });

  $('#pgRegenIdem')?.addEventListener('click', () => {
    $('#pgIdemKey').value = 'ord_2026_' + Math.random().toString(16).slice(2, 10);
    renderCodeSnippet();
    showToast('New Idempotency-Key generated');
  });

  $('#copyCodeBtn')?.addEventListener('click', () => copyToClipboard($('#pgCodeSnippet')?.textContent || '', 'Code snippet copied'));
  $('#copyRespBtn')?.addEventListener('click', () => copyToClipboard(state.lastResponseJson || '{}', 'JSON response copied'));

  async function animatePipeline(totalMs) {
    const chips = $$('#pipelineBar .pipe-chip');
    chips.forEach((c) => {
      c.classList.remove('is-running', 'is-done');
      c.querySelector('[data-ms]').textContent = '…';
    });
    const weights = [0.12, 0.14, 0.22, 0.38, 0.14];
    for (let i = 0; i < chips.length; i++) {
      chips[i].classList.add('is-running');
      await new Promise((r) => setTimeout(r, 70));
      chips[i].classList.remove('is-running');
      chips[i].classList.add('is-done');
      chips[i].querySelector('[data-ms]').textContent = `${Math.max(4, Math.round(totalMs * weights[i]))}ms`;
    }
  }

  async function executePlayground() {
    const cfg = ENDPOINTS[state.activeEndpoint];
    const payload = getPlaygroundPayload();
    const idem = $('#pgIdemKey')?.value || 'ord_2026_91f2a4';
    const url = cfg.method === 'GET' ? `${cfg.path}?q=${encodeURIComponent(payload.q || '')}` : cfg.path;

    const statusEl = $('#pgStatusCode');
    if (statusEl) statusEl.textContent = 'Sending…';
    const start = performance.now();

    try {
      const opts = {
        method: cfg.method,
        headers: {
          Authorization: `Bearer ${state.apiKey}`,
          'Content-Type': 'application/json'
        }
      };
      if (cfg.showIdem) opts.headers['Idempotency-Key'] = idem;
      if (cfg.method === 'POST') opts.body = JSON.stringify(payload);

      const { status, data } = await window.FRGMNT_API.request(url, opts);
      const elapsed = Math.max(10, Math.round(performance.now() - start));

      await animatePipeline(data.ton_settlement?.finality_ms || elapsed + 45);
      state.lastResponseJson = JSON.stringify(data, null, 2);
      $('#pgResponseOut').innerHTML = syntaxHighlightJson(data);
      if (statusEl) statusEl.textContent = `${status} OK`;
      $('#pgResponseMs').textContent = `${elapsed}ms`;
      loadRecentLedger();
    } catch (err) {
      if (statusEl) statusEl.textContent = 'ERROR';
      $('#pgResponseOut').textContent = JSON.stringify({ ok: false, error: err.message }, null, 2);
    }
  }

  $('#pgExecuteBtn')?.addEventListener('click', executePlayground);

  async function loadRecentLedger() {
    try {
      const { data } = await window.FRGMNT_API.request('/api/v2/ledger/recent');
      const list = $('#liveLedgerTape');
      if (data.ok && list) {
        list.innerHTML = data.items
          .slice(0, 6)
          .map(
            (item) =>
              `<span class="ledger-pill"><strong>${item.recipient}</strong> · ${formatNumber(item.quantity)} ${item.unit} · ${item.ton_amount} TON</span>`
          )
          .join('');
      }
    } catch {
      // ignore
    }
  }

  selectEndpoint('stars');
  loadRecentLedger();
  executePlayground();

  // --- 5. SECURITY MODE SWITCHER ---
  const ARCH_DATA = {
    local: {
      title: 'Data Boundary · Your 24-word seed never leaves your backend',
      steps: [
        ['Your Backend Enclave', 'Holds your TON mnemonic locally and signs the exact W5R1 Bag-of-Cells (BOC) payload using our open-source SDK.'],
        ['Fragment API Router', 'Resolves the Telegram recipient hash, locks the Fragment order quote, and broadcasts only the signed BOC bytes.'],
        ['TON Mainnet Finality', 'Settles atomically on-chain in ~3.8 seconds and delivers an HMAC-SHA256 verified webhook to your store.']
      ],
      cards: [
        ['Zero Seed Custody', 'Private keys never transit HTTPS or touch our servers. Only deterministic pre-signed W5R1 BOC payloads are relayed.'],
        ['Idempotent Order Protection', 'Attach a stable <code>Idempotency-Key</code> to every order so retries or timeouts safely replay the original receipt without double-charging.'],
        ['Safe Reconciliation Guardrails', 'Uncertain network confirmations enter <code>reconciliation_required</code> rather than blindly re-issuing funds from your wallet.'],
        ['Fernet Encryption & HMAC Webhooks', 'Fragment sessions use rotating AES-128 Fernet encryption at rest; every outbound webhook carries an HMAC-SHA256 signature.']
      ]
    },
    relay: {
      title: 'Turnkey Boundary · Zero KYC setup & instant TON/USDT liquidity pools',
      steps: [
        ['Your Bot or Mini-App', 'Dispatches recipient username and Stars/Premium quantity authenticated with a scoped Bearer API key.'],
        ['Managed Liquidity Vault', 'Locks live TON/USDT pricing and signs settlement transactions from HSM-backed liquidity pools in milliseconds.'],
        ['Instant Fragment Delivery', 'Credits Telegram Stars or Premium immediately and emits an HMAC-SHA256 signed webhook receipt.']
      ],
      cards: [
        ['No Fragment KYC Needed', 'Launch automated Telegram Stars and Premium stores in minutes without maintaining personal Fragment cookies or KYC sessions.'],
        ['TON, USDT & GRAM Funding', 'Top up your relay float in native TON, TON USDT Jetton, or GRAM with real-time low-balance webhook alerts.'],
        ['Flat 0.25% Transparent Spread', 'Fixed 25 bps relay fee itemized transparently on every JSON settlement receipt with zero hidden markup.'],
        ['Rate & Spend Circuit Breakers', 'Configure per-key daily spend limits, IP allowlists, and clean HTTP 429 retry-after headers directly on each token.']
      ]
    }
  };

  $$('[data-arch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = ARCH_DATA[btn.dataset.arch];
      if (!d) return;
      $$('[data-arch]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      $('#archFlowTitle').textContent = d.title;
      $('#archStep1Title').textContent = d.steps[0][0];
      $('#archStep1Desc').textContent = d.steps[0][1];
      $('#archStep2Title').textContent = d.steps[1][0];
      $('#archStep2Desc').textContent = d.steps[1][1];
      $('#archStep3Title').textContent = d.steps[2][0];
      $('#archStep3Desc').textContent = d.steps[2][1];
      $('#archCardsGrid').innerHTML = d.cards
        .map(([h, p]) => `<div class="sec-card"><h4>${h}</h4><p>${p}</p></div>`)
        .join('');
    });
  });

  // --- 6. COLLECTIBLES LIVE MARKET (DESKTOP TABLE + NATIVE MOBILE CARDS) ---
  function buildSparkline(values, w = 88, h = 26) {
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
    return `<svg class="spark-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="#2AABEE" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${pts}" /></svg>`;
  }

  let currentLots = [];

  async function fetchMarket() {
    const params = new URLSearchParams({
      category: state.marketCategory,
      q: state.marketQuery
    });
    try {
      const { data } = await window.FRGMNT_API.request(`/api/v2/auctions/search?${params.toString()}`);
      if (data.ok) {
        currentLots = data.items;
        renderMarket(data.items);
      }
    } catch {
      // ignore
    }
  }

  function renderMarket(items) {
    const tbody = $('#marketTableBody');
    const mobileList = $('#marketMobileList');

    if (tbody) {
      tbody.innerHTML = items
        .map(
          (item, idx) => `
        <tr data-lot-idx="${idx}">
          <td>
            <span class="lot-title">${item.handle}</span>
            <span class="lot-sub">${item.category} · ${item.bids_count} bids</span>
          </td>
          <td><span class="lot-status ${item.status.includes('ACTIVE') || item.status.includes('INSTANT') ? 'is-live' : ''}">${item.status}</span></td>
          <td>
            <span class="lot-ton">${formatNumber(item.current_bid_ton)} TON</span>
            <span class="lot-usd">≈ $${formatNumber(item.usd_estimate)}</span>
          </td>
          <td style="font-family:var(--font-mono); font-size:0.84rem; color:var(--text-secondary);">${item.min_step_ton ? `+${formatNumber(item.min_step_ton)} TON` : 'OTC Fixed'}</td>
          <td>${buildSparkline(item.history)}</td>
          <td style="font-family:var(--font-mono); font-weight:700; color:var(--tg-blue-mid);">${item.rarity_score}</td>
          <td style="font-family:var(--font-mono); font-size:0.82rem; color:var(--text-secondary);">${formatDuration(item.ends_in_sec)}</td>
        </tr>`
        )
        .join('');

      $$('tr', tbody).forEach((row) => {
        row.addEventListener('click', () => openLotDrawer(currentLots[Number(row.dataset.lotIdx)]));
      });
    }

    if (mobileList) {
      mobileList.innerHTML = items
        .map(
          (item, idx) => `
        <div class="mobile-lot-card" data-lot-idx="${idx}">
          <div style="min-width:0;">
            <span class="lot-title">${item.handle}</span>
            <span class="lot-sub">${item.status} · ${formatDuration(item.ends_in_sec)}</span>
          </div>
          <div style="text-align:right; flex-shrink:0;">
            <span class="lot-ton">${formatNumber(item.current_bid_ton)} TON</span>
            <span class="lot-usd">≈ $${formatNumber(item.usd_estimate)}</span>
          </div>
        </div>`
        )
        .join('');

      $$('.mobile-lot-card', mobileList).forEach((card) => {
        card.addEventListener('click', () => openLotDrawer(currentLots[Number(card.dataset.lotIdx)]));
      });
    }
  }

  $$('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      $$('.filter-pill').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.marketCategory = btn.dataset.cat;
      fetchMarket();
    });
  });

  let searchTimer = null;
  $('#marketSearchInput')?.addEventListener('input', (e) => {
    state.marketQuery = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(fetchMarket, 200);
  });

  function openLotDrawer(item) {
    if (!item) return;
    const drawer = $('#lotDrawer');
    const body = $('#drawerBody');
    const backdrop = $('#overlayBackdrop');

    const wssPayload = JSON.stringify(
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
        <span class="lot-status is-live" style="margin-bottom:8px;">${item.status}</span>
        <h3 style="margin:6px 0 4px; font-family:var(--font-display); font-size:1.65rem;">${item.handle}</h3>
        <div style="font-size:0.82rem; color:var(--text-muted);">Custodian <strong style="color:var(--text-primary); font-family:var(--font-mono);">${item.owner_address}</strong> · Rarity ${item.rarity_score}/100</div>
      </div>

      <div class="calc-card" style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
        <div>
          <div class="calc-stat-k">Current Bid / Floor</div>
          <div class="calc-stat-v" style="font-size:1.15rem;">${formatNumber(item.current_bid_ton)} TON</div>
          <div class="lot-usd">≈ $${formatNumber(item.usd_estimate)} USD</div>
        </div>
        <div>
          <div class="calc-stat-k">Time Remaining</div>
          <div class="calc-stat-v is-blue" style="font-size:1.05rem;">${formatDuration(item.ends_in_sec)}</div>
          <div class="lot-usd">${item.bids_count} bids recorded</div>
        </div>
      </div>

      <div>
        <div class="calc-label" style="margin-bottom:8px;">Bid Velocity Trend (TON)</div>
        <div class="calc-card" style="padding:14px;">
          ${buildSparkline(item.history, 360, 84).replace('class="spark-svg"', 'style="width:100%;height:84px;display:block;"')}
        </div>
      </div>

      <div>
        <div class="calc-label" style="margin-bottom:8px;">WebSocket Watcher Subscription</div>
        <pre class="code-box">${wssPayload}</pre>
      </div>

      <button type="button" class="btn btn-primary" id="drawerCopyBtn" style="width:100%; min-height:44px;">
        Copy WebSocket Payload
      </button>
    `;

    $('#drawerCopyBtn')?.addEventListener('click', () => {
      copyToClipboard(wssPayload, `WebSocket watcher for ${item.handle} copied`);
    });

    drawer?.classList.add('is-open');
    drawer?.setAttribute('aria-hidden', 'false');
    backdrop?.classList.add('is-open');
  }

  function closeDrawer() {
    $('#lotDrawer')?.classList.remove('is-open');
    $('#lotDrawer')?.setAttribute('aria-hidden', 'true');
    $('#overlayBackdrop')?.classList.remove('is-open');
  }

  $('#drawerCloseBtn')?.addEventListener('click', closeDrawer);
  $('#overlayBackdrop')?.addEventListener('click', closeDrawer);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDrawer();
      closeMobileMenu();
    }
  });

  fetchMarket();

  // --- 7. PRICING VOLUME SLIDER & API KEY GENERATOR ---
  const volSlider = $('#volSlider');
  function syncVolume() {
    if (!volSlider) return;
    const stars = Number(volSlider.value);
    const usd = stars * state.rates.star_usd;
    const relayFee = usd * 0.0025;
    $('#volStarsDisplay').innerHTML = `${formatNumber(stars)} <span>★ / mo</span>`;
    $('#volUsdDisplay').textContent = `$${formatNumber(Math.round(usd))} / mo`;
    $('#feeRelayMonthly').textContent = `$${relayFee.toFixed(2)} / mo`;
    $('#feeRpsTier').textContent = stars >= 2000000 ? '1,200 RPS Dedicated' : '300 → 1,200 RPS';
  }
  volSlider?.addEventListener('input', syncVolume);
  syncVolume();

  $('#mintKeyBtn')?.addEventListener('click', async () => {
    const label = ($('#mintLabelInput')?.value || 'Telegram Stars Store Bot').trim();
    const scopes = $$('#keyGenerator .scope-item input:checked').map((i) => i.value);
    const btn = $('#mintKeyBtn');
    btn.textContent = 'Generating Key…';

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
        $('#pgAuthBadge').textContent = data.key_id.toUpperCase();
        renderCodeSnippet();
        showToast('Sandbox API key generated & synced to Playground');
      }
    } catch (err) {
      showToast('Key generation error: ' + err.message);
    } finally {
      btn.textContent = 'Generate Live API Key';
    }
  });

  $('#copyMintedKeyBtn')?.addEventListener('click', () => {
    copyToClipboard($('#mintedKeyValue')?.textContent || '', 'API Key copied');
  });
})();
