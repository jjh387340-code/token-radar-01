// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the ranked board, the filters, a per-protocol detail
// drawer with the model's own inputs and the protocol's farm plan, and the
// live-token set kept apart. No network: every byte it shows is in data.js.
//
// Motion: the page renders once, then every later change swaps only the table
// region (the header, hero and controls never re-render), rows arrive with a
// short stagger, the drawer slides on a transform, and all numbers count up.
// Nothing reflows, nothing flashes. With prefers-reduced-motion every
// transition becomes instant.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) {
    if (app) app.innerHTML = '<p style="padding:40px">Token Radar could not load its data.</p>';
    return;
  }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null, watchOnly: false };
  var firstPaint = true;

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtFull(n) { return usd0.format(n); }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // The model in one function, mirroring lib/model.ts: the page recomputes a
  // row from the snapshot figures and checks the number board.json carries, so
  // the page's code and the board's data are visibly the same arithmetic.
  // (The stored factors are rounded to four decimals, so the recompute can sit
  // a few dollars from the board's number; the drawer says so when it does.)
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var breadth = 1 + m.breadth_step * Math.min(Math.max((row.chains || []).length - 1, 0), m.breadth_cap);
    var risk = row.risk_multiplier === null || row.risk_multiplier === undefined ? 1 : row.risk_multiplier;
    return Math.max(1, Math.round(row.tvl_usd * row.multiple * growthMult * maturity * breadth * risk));
  }

  // The farm plan is the same derivation main.ts writes to board.json: the
  // category, the chains, the TVL and the age decide the action, the capital,
  // the hold and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('aggregator') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0 || c.indexOf('basis') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('asset management') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the vault shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0 || c.indexOf('real world') >= 0) return "Mint $" + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    if (c.indexOf('privacy') >= 0) return 'Deposit $' + capital + ' into ' + name + "'s shielded pool on " + chain + ' and keep the receipt.';
    if (c.indexOf('launchpad') >= 0) return "Stake $" + capital + " through " + name + "'s launch pool on " + chain + ' and join one sale.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  // Each risk flag in the plain words the farm plan uses (mirrors lib/model.ts).
  var RISK_TEXT = {
    'growth-unverified': 'its 7-day change is not reported',
    'age-unknown': 'its listing date is not in the record',
    'single-chain': 'it runs on one chain only',
    'extreme-move': 'its 7-day move is unusually large',
    'too-young': 'it is under 90 days old',
    'small-tvl': 'its TVL is under $10M'
  };
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var steps = [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' }
    ];
    if (p.chains && p.chains.length > 1) {
      steps.push({ text: 'Repeat the same position on ' + p.chains[1] + ' with half the capital, so the activity shows on two chains.', cost: '$' + Math.floor(capital / 2) + ' of capital and about $4 of gas', time: '10 minutes' });
    }
    steps.push(
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' }
    );
    if (p.risk_flags && p.risk_flags.length) {
      var items = p.risk_flags.map(function (f) { return RISK_TEXT[f] || f; }).join('; ');
      steps.push({ text: "Check the record before sizing up: " + items + ". Verify each one on the protocol's own page before putting in more than this position's capital.", cost: 'no fee to check', time: '10 minutes' });
    }
    steps.push(
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    );
    return steps.map(stepText);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // A number that counts up once, ease-out, then rests on its final text.
  function countUp(node, target, format) {
    if (reduceMotion || !isFinite(target)) { node.textContent = format(target); return; }
    var start = null, dur = 900;
    function frame(t) {
      if (start === null) start = t;
      var p = Math.min(1, (t - start) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      node.textContent = format(target * e);
      if (p < 1) requestAnimationFrame(frame);
      else node.textContent = format(target);
    }
    requestAnimationFrame(frame);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab') === 'live' ? 'live' : 'pre-token';
    if (params.get('watch') === '1') state.watchOnly = true;
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.watchOnly) params.set('watch', '1');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    var url = next ? '#' + next : window.location.pathname + window.location.search;
    if (window.location.hash !== '#' + next && (next || window.location.hash)) {
      window.history.replaceState(null, '', url);
    }
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  // ---- static regions: built once, never re-rendered, so filters never flicker ----
  function renderTopMeta() {
    var meta = document.getElementById('top-meta');
    meta.appendChild(el('span', { class: 'chip' }, el('i', { class: 'dot' }), 'Snapshot ', el('b', { text: DATA.as_of })));
    meta.appendChild(el('span', { class: 'chip' }, 'Model ', el('b', { text: DATA.model_version })));
    meta.appendChild(el('span', { class: 'chip' }, el('b', { text: String(DATA.board_size) }), ' rows'));
    document.getElementById('as-of').textContent = DATA.as_of;
  }

  function renderStats() {
    var total = DATA.rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
    var stats = document.getElementById('stats');
    var defs = [
      { label: 'Watchlist covered', value: DATA.watchlist_size, format: function (v) { return Math.round(v) + ' / ' + DATA.watchlist_size; } },
      { label: 'Pre-token rows', value: DATA.board_size, format: function (v) { return String(Math.round(v)); } },
      { label: 'Early rows below floor', value: DATA.early_size, format: function (v) { return String(Math.round(v)); } },
      { label: 'Total implied value', value: total, format: function (v) { return fmtUsd(v); } },
    ];
    defs.forEach(function (d, i) {
      var b = el('b', { text: d.format(0) });
      var box = el('div', { class: 'stat rise rise-' + (i + 1) }, el('span', { text: d.label }), b);
      stats.appendChild(box);
      countUp(b, d.value, d.format);
    });
    document.getElementById('chart-total').textContent = 'Board total ' + fmtUsd(total);
  }

  function renderBars() {
    var list = DATA.rows.slice(0, 10);
    var max = list.length ? list[0].implied_value_usd : 1;
    var ol = document.getElementById('top-bars');
    list.forEach(function (r, i) {
      var pct = Math.max(2.5, (r.implied_value_usd / max) * 100);
      var bar = el('i', { style: 'width:' + pct.toFixed(1) + '%; animation-delay:' + (120 + i * 70) + 'ms' });
      ol.appendChild(el('li', { class: 'rise rise-' + Math.min(4, i + 1) },
        el('span', { class: 'bar-name' }, el('b', { text: '#' + r.rank + ' ' }), document.createTextNode(r.name)),
        el('span', { class: 'track' }, bar),
        el('span', { class: 'bar-val' }, el('b', { text: fmtUsd(r.implied_value_usd) }))
      ));
    });
  }

  function renderControls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var catSel = document.getElementById('category');
    var chainSel = document.getElementById('chain');
    catSel.appendChild(el('option', { value: 'all', text: 'All categories' }));
    cats.forEach(function (c) { catSel.appendChild(el('option', { value: c, text: c })); });
    chainSel.appendChild(el('option', { value: 'all', text: 'All chains' }));
    chains.forEach(function (c) { chainSel.appendChild(el('option', { value: c, text: c })); });
    catSel.value = state.category;
    chainSel.value = state.chain;
    var q = document.getElementById('q');
    q.value = state.q;
    document.getElementById('watch-only').checked = state.watchOnly;

    var deb = null;
    q.addEventListener('input', function () {
      state.q = q.value;
      if (deb) clearTimeout(deb);
      deb = setTimeout(function () { writeHash(); renderTable(); }, 140);
    });
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); renderTable(); });
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); renderTable(); });
    document.getElementById('watch-only').addEventListener('change', function (e) { state.watchOnly = e.target.checked; writeHash(); renderTable(); });
    document.getElementById('tab-pre').addEventListener('click', function () { setTab('pre-token'); });
    document.getElementById('tab-live').addEventListener('click', function () { setTab('live'); });
  }

  function setTab(tab) {
    if (state.tab === tab) return;
    state.tab = tab;
    document.getElementById('tab-pre').setAttribute('aria-pressed', tab === 'pre-token' ? 'true' : 'false');
    document.getElementById('tab-live').setAttribute('aria-pressed', tab === 'live' ? 'true' : 'false');
    document.getElementById('model-panel').style.display = tab === 'pre-token' ? '' : 'none';
    writeHash();
    renderTable();
  }

  function renderModelPanel() {
    var m = DATA.model;
    var panel = document.getElementById('model-panel');
    panel.appendChild(el('h2', { text: 'How implied value is computed' }));
    panel.appendChild(el('p', { text: 'One function scores every row, from the snapshot alone. The category multiple is the market\u2019s own price for a dollar of TVL in that business: the median mcap / TVL of the live-token protocols in the same category, shrunk toward the global median (' + DATA.global_multiple.toFixed(4) + ') when a category has few live names, clamped to ' + m.multiple_floor + '\u2013' + m.multiple_cap + '. No protocol name is special-cased.' }));
    panel.appendChild(el('div', { class: 'formula', html:
      'implied = round( tvl_usd \u00d7 <b>multiple</b> \u00d7 (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 \u00d7 ' + m.growth_weight + ') \u00d7 (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' \u00d7 ' + m.maturity_range + ') \u00d7 (1 + ' + m.breadth_step + ' \u00d7 min(chains \u2212 1, ' + m.breadth_cap + ')) \u00d7 <b>risk</b> )' }));
    var dl = el('dl');
    [
      ['Category multiple', 'Median mcap / TVL of live tokens in the category; ' + DATA.global_multiple.toFixed(4) + ' global when a category has none.'],
      ['Growth', 'Seven-day TVL change, clamped to ' + m.growth_floor + '%\u2026+' + m.growth_cap + '%, weighted \u00d7' + m.growth_weight + '.'],
      ['Maturity', 'Time since first listing with no token: ' + m.maturity_floor + ' at day zero, rising to 1.00 over ' + m.maturity_days + ' days; unknown age uses ' + m.unknown_age_days + ' days.'],
      ['Breadth', 'Each extra chain adds ' + (m.breadth_step * 100) + '% of reach, capped at +' + (m.breadth_step * m.breadth_cap * 100) + '%.'],
      ['Risk', 'Missing, stale or extreme fields discount the value: an unreported 7-day change, an unknown listing date, one chain only, a weekly move over ' + m.risk_extreme_pct + '%, under ' + m.risk_young_days + ' days old, or TVL under $10M each cost 2\u20135%, floored at \u00d7' + m.risk_floor + '.'],
      ['Factor scores', 'Five 0\u2013100 scores, NEXUS-inspired \u2014 TVL growth ' + (m.weight_tvl_growth * 100) + '%, launch potential ' + (m.weight_launch_potential * 100) + '%, activity ' + (m.weight_activity * 100) + '%, ecosystem ' + (m.weight_ecosystem * 100) + '%, risk quality ' + (m.weight_risk_quality * 100) + '% \u2014 combine into one composite over the factors present; under ' + m.confidence_ready + '% confidence a row is provisional.'],
    ].forEach(function (pair) { dl.appendChild(el('div', null, el('dt', { text: pair[0] }), el('dd', { text: pair[1] }))); });
    panel.appendChild(dl);
    panel.appendChild(el('p', { text: 'Three NEXUS factors are not scored: user growth, smart money and funding. The snapshot carries no user counts, no wallet data and no funding data, so they are not scored and their weights were redistributed to TVL growth, launch potential and risk quality rather than guessed from a proxy that does not exist.' }));
    document.getElementById('fineprint').textContent =
      'Source: ' + DATA.source + '. \u201cRecords no token\u201d means the snapshot carries no market cap, CoinGecko id or symbol for the protocol \u2014 it is the record, not proof that no token exists. The snapshot carries no parent-protocol field, so that one exclusion cannot be re-derived here. Implied value is a model built from the snapshot\u2019s own figures, not a price, a prediction of a launch, or financial advice. Farm steps are a starting plan, not a guarantee of any airdrop.';
  }

  // ---- the table region: the only part that ever re-renders ----
  function sortHeader(key, label) {
    var arrow = state.sort === key ? el('span', { class: 'arrow' + (state.dir > 0 ? ' flip' : ''), 'aria-hidden': 'true', text: '\u25be' }) : null;
    return el('th', { scope: 'col', class: key === 'implied' || key === 'tvl' || key === 'growth' || key === 'age' ? 'num' : null },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } renderTable(); } }, label, arrow));
  }

  function renderTable() {
    // No whole-table crossfade here: re-triggering one on every keystroke
    // made the board flash while filtering. Rows still arrive with their
    // own short stagger, and the header, hero and controls never re-render,
    // so a filter change reads as the rows settling, not the page blinking.
    var wrap = document.getElementById('table-wrap');
    var title = document.getElementById('board-title');
    var count = document.getElementById('row-count');

    if (state.tab === 'live') {
      title.textContent = 'Live tokens \u2014 set aside';
      count.textContent = DATA.live.length + ' protocols already trade';
      var lbody = el('tbody');
      DATA.live.forEach(function (r, i) {
        var tr = el('tr', { style: 'animation-delay:' + Math.min(i * 12, 240) + 'ms' },
          el('td', { class: 'num rank-cell', text: 'live' }),
          el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' \u00b7 ' + ((r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain') }))),
          el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
          el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
          el('td', { class: 'num', text: '\u2014' }),
          el('td', null, el('div', { class: 'implied' }, el('span', { class: 'val', text: fmtUsd(r.mcap_usd) }), el('span', { class: 'sub', text: 'market cap, not a model' }))),
          el('td', null, el('span', { class: 'status live', text: 'already trades' }))
        );
        lbody.appendChild(tr);
      });
      wrap.textContent = '';
      wrap.appendChild(el('table', null,
        el('caption', { text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are kept apart from the pre-token ranking.' }),
        el('thead', null, el('tr', null,
          el('th', { scope: 'col', class: 'num', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', class: 'num', text: 'TVL' }),
          el('th', { scope: 'col', class: 'num', text: '7d' }), el('th', { scope: 'col', class: 'num', text: 'Age' }),
          el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
        lbody));
      return;
    }

    var list = sortedRows(filteredRows());
    title.textContent = 'The board';
    count.textContent = list.length + ' of ' + DATA.board_size + ' rows shown';
    if (list.length === 0) {
      wrap.textContent = '';
      wrap.appendChild(el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () {
          state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchOnly = false;
          document.getElementById('q').value = ''; document.getElementById('category').value = 'all';
          document.getElementById('chain').value = 'all'; document.getElementById('watch-only').checked = false;
          writeHash(); renderTable();
        } })));
      return;
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r, i) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        style: 'animation-delay:' + Math.min(i * 12, 300) + 'ms',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rank-cell' + (r.rank <= 3 ? ' top3' : ''), text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' \u00b7 ' + ((r.chains || []).slice(0, 2).join(', ') || 'an unnamed chain') + (r.watchlist ? ' \u00b7 watchlist' : '') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'val', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', { class: 'num', title: (r.risk_flags && r.risk_flags.length ? r.risk_flags.join(', ') : 'no risk flags'), text: '\u00d7' + r.risk_multiplier.toFixed(2) }),
        el('td', null, el('span', { class: 'status' + (r.watchlist ? ' watch' : ''), text: r.watchlist ? 'watchlist \u00b7 no token' : 'no token' }))
      );
      tbody.appendChild(tr);
    });
    wrap.textContent = '';
    wrap.appendChild(el('table', null,
      el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model breakdown and farm plan.' }),
      el('thead', null, el('tr', null,
        sortHeader('implied', 'Rank'),
        sortHeader('name', 'Protocol'),
        sortHeader('tvl', 'TVL'),
        sortHeader('growth', '7d'),
        sortHeader('age', 'Age'),
        sortHeader('implied', 'Implied value'),
        el('th', { scope: 'col', class: 'num', text: 'Risk' }),
        el('th', { scope: 'col', text: 'Token' })
      )),
      tbody));
  }

  // ---- detail drawer: slides in on a transform, backdrop fades, focus moves in ----
  var drawer = document.getElementById('drawer');
  var backdrop = document.getElementById('backdrop');
  var lastFocus = null;
  var closeTimer = null;

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    lastFocus = document.activeElement;
    drawer.innerHTML = '';
    var recomputed = impliedOf(row);
    var checkNote = recomputed === row.implied_value_usd
      ? 'The page recomputes this row as ' + fmtFull(recomputed) + ' \u2014 the same number board.json carries.'
      : 'The page recomputes this row as ' + fmtFull(recomputed) + ' \u2014 within ' + fmtFull(Math.abs(recomputed - row.implied_value_usd)) + ' of the board\u2019s number; the stored factors are rounded to four decimals.';

    drawer.appendChild(el('div', { class: 'drawer-head' },
      el('div', null,
        el('span', { class: 'kicker', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? ' \u00b7 Watchlist' : ' \u00b7 Early radar') }),
        el('h2', { id: 'drawer-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' \u00b7 ' + ((row.chains || []).join(', ') || 'an unnamed chain') })
      ),
      el('button', { class: 'close-btn', type: 'button', 'aria-label': 'Close details', text: '\u00d7', onclick: closeDetail })
    ));
    var chips = el('div', { class: 'chip-row' });
    chips.appendChild(el('span', { class: 'chip' }, 'TVL ', el('b', { text: fmtUsd(row.tvl_usd) })));
    chips.appendChild(el('span', { class: 'chip' }, '7d ', el('b', { text: fmtPct(row.change_7d) })));
    chips.appendChild(el('span', { class: 'chip' }, 'Age ', el('b', { text: fmtAge(row.age_days) })));
    chips.appendChild(el('span', { class: 'chip' }, 'Multiple ', el('b', { text: '\u00d7' + row.multiple })));
    drawer.appendChild(chips);
    var big = el('div', { class: 'big-value' }, el('span', { text: 'Implied value at launch' }), el('b', { text: fmtFull(row.implied_value_usd) }));
    drawer.appendChild(big);

    // Risk & confidence: the NEXUS-inspired factor scores, the status badge,
    // and the record's unverified items in plain words.
    drawer.appendChild(el('h3', { text: 'Risk & confidence' }));
    var riskLine = el('div', { class: 'risk-line' });
    riskLine.appendChild(el('span', { class: 'status' + (row.status === 'ready' ? '' : ' watch'), text: row.status }));
    riskLine.appendChild(document.createTextNode('Confidence ' + Math.round(row.confidence) + '% \u00b7 composite ' + row.composite.toFixed(1) + ' / 100'));
    drawer.appendChild(riskLine);
    if (row.risk_flags && row.risk_flags.length) {
      var flags = el('ul', { class: 'flags' });
      row.risk_flags.forEach(function (f) { flags.appendChild(el('li', { text: RISK_TEXT[f] || f })); });
      drawer.appendChild(flags);
    } else {
      drawer.appendChild(el('p', { class: 'wf-note', text: 'No risk flags \u2014 every field the model needs is on record.' }));
    }
    var fac = el('div', { class: 'waterfall' });
    var m2 = DATA.model;
    var facDefs = [
      ['TVL growth', 'tvl_growth', m2.weight_tvl_growth],
      ['Launch potential', 'launch_potential', m2.weight_launch_potential],
      ['Activity', 'activity', m2.weight_activity],
      ['Ecosystem', 'ecosystem', m2.weight_ecosystem],
      ['Risk quality', 'risk_quality', m2.weight_risk_quality],
    ];
    facDefs.forEach(function (fd) {
      var score = row.factors ? row.factors[fd[1]] : null;
      var bar = el('i', { style: 'width:' + (score === null ? 0 : Math.max(4, score)).toFixed(1) + '%' });
      fac.appendChild(el('div', { class: 'wf-row' },
        el('span', { class: 'lbl', text: fd[0] + ' \u00b7 ' + Math.round(fd[2] * 100) + '%' }),
        el('span', { class: 'track' }, bar),
        el('span', { class: 'v', text: score === null ? 'n/a' : score.toFixed(0) })));
    });
    drawer.appendChild(fac);
    drawer.appendChild(el('p', { class: 'wf-note', text: 'Scores are 0\u2013100; a missing score means the snapshot carries no field for it, and the composite is weighted over the scores present. User growth, smart money and funding are not scored \u2014 the snapshot has no fields for them.' }));

    drawer.appendChild(el('h3', { text: 'How the value is built' }));
    var wf = el('div', { class: 'waterfall' });
    var wfRows = [
      ['TVL', fmtUsd(row.tvl_usd), 1],
      ['Category multiple', '\u00d7' + row.multiple, row.multiple / DATA.model.multiple_cap],
      ['Growth multiplier', '\u00d7' + row.growth_multiplier, row.growth_multiplier / 1.5],
      ['Maturity multiplier', '\u00d7' + row.maturity_multiplier, row.maturity_multiplier],
      ['Breadth multiplier', '\u00d7' + row.breadth_multiplier, (row.breadth_multiplier - 1) / 0.2],
      ['Risk multiplier', '\u00d7' + row.risk_multiplier.toFixed(2), (row.risk_multiplier - DATA.model.risk_floor) / (1 - DATA.model.risk_floor)],
    ];
    wfRows.forEach(function (w, i) {
      var bar = el('i', { style: 'width:0%' });
      wf.appendChild(el('div', { class: 'wf-row' },
        el('span', { class: 'lbl', text: w[0] }), el('span', { class: 'track' }, bar), el('span', { class: 'v', text: w[1] })));
      setTimeout(function () { bar.style.width = Math.max(4, Math.min(100, w[2] * 100)).toFixed(1) + '%'; }, reduceMotion ? 0 : 60 + i * 70);
    });
    wf.appendChild(el('div', { class: 'wf-row total' },
      el('span', { class: 'lbl', text: 'Implied value' }), el('span', { class: 'track' }, el('i', { style: 'width:100%' })), el('span', { class: 'v', text: fmtUsd(row.implied_value_usd) })));
    drawer.appendChild(wf);
    drawer.appendChild(el('p', { class: 'wf-note', text: checkNote + ' This is a model estimate, not a price.' }));

    drawer.appendChild(el('h3', { text: 'Farm plan' }));
    var steps = farmSteps(row);
    var ol = el('ol', { class: 'steps' });
    steps.forEach(function (s, i) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      var costHtml = tail.replace(/Cost: ([^.]*\.)/, 'Cost: <b>$1</b>.').replace(/Time: ([^.]*\.)/, 'Time: <b>$1</b>.');
      var li = el('li', { style: 'animation-delay:' + (i * 60) + 'ms' }, el('b', { text: action }), el('span', { class: 'cost', html: costHtml }));
      ol.appendChild(li);
    });
    drawer.appendChild(ol);
    drawer.appendChild(el('p', { class: 'note', text: 'This protocol records no token in the snapshot \u2014 no market cap, no CoinGecko id, no symbol. That is the record, not proof that no token exists, and nothing here promises a launch or an airdrop. Never pay to claim, and never connect a wallet holding funds you cannot lose.' }));

    drawer.hidden = false;
    backdrop.hidden = false;
    void drawer.offsetWidth;
    drawer.classList.add('open');
    backdrop.classList.add('show');
    document.body.classList.add('locked');
    var closeBtn = drawer.querySelector('.close-btn');
    if (closeBtn) closeBtn.focus();
    renderTableSelection();
  }

  function renderTableSelection() {
    var rows = document.querySelectorAll('#table-wrap tbody tr');
    rows.forEach(function (tr, i) {
      var row = sortedRows(filteredRows())[i];
      tr.setAttribute('data-selected', row && row.slug === state.selected ? 'true' : 'false');
    });
  }

  function closeDetail() {
    if (drawer.hidden) return;
    state.selected = null;
    writeHash();
    drawer.classList.remove('open');
    backdrop.classList.remove('show');
    document.body.classList.remove('locked');
    closeTimer = setTimeout(function () {
      drawer.hidden = true;
      backdrop.hidden = true;
      drawer.innerHTML = '';
    }, reduceMotion ? 0 : 340);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    renderTable();
  }

  backdrop.addEventListener('click', closeDetail);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !drawer.hidden) closeDetail();
  });

  // ---- init: build the static regions once, then the table ----
  readHash();
  renderTopMeta();
  renderStats();
  renderBars();
  renderControls();
  renderModelPanel();
  if (state.tab === 'live') {
    document.getElementById('tab-pre').setAttribute('aria-pressed', 'false');
    document.getElementById('tab-live').setAttribute('aria-pressed', 'true');
    document.getElementById('model-panel').style.display = 'none';
  }
  renderTable();
  app.setAttribute('aria-busy', 'false');
  if (state.selected) {
    // Open on the next frame so the first paint settles before the drawer slides in.
    requestAnimationFrame(function () { openDetail(state.selected); });
  }
  firstPaint = false;
})();
