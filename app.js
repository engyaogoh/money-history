/* Money 2020–2026 dashboard — vanilla JS + hand-rolled SVG charts, no dependencies. */
const NS = 'http://www.w3.org/2000/svg';
const PALETTE = ['#0d3b52', '#12708a', '#2aa198', '#7fc8b8', '#f2a65a', '#e76f51', '#c1483c',
  '#8d6e63', '#b8a08a', '#6b9080', '#9aa5b1', '#7b7fa3', '#4f6d7a', '#d9bf77', '#a44a3f'];

/* ---------------------------------------------------------------- helpers */
const fmt = {
  money(v, dp = 0) {
    const n = Math.abs(v), s = n.toLocaleString('en-SG', { minimumFractionDigits: dp, maximumFractionDigits: dp });
    return (v < 0 ? '−S$' : 'S$') + s;
  },
  compact(v) {
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return (v / 1e3).toFixed(0) + 'k';
    if (a >= 1e3) return (v / 1e3).toFixed(1) + 'k';
    return v.toFixed(0);
  },
  pct(v, dp = 0) { return (v * 100).toFixed(dp) + '%'; },
  axis(v) { return (v < 0 ? '−' : '') + 'S$' + fmt.compact(Math.abs(v)); },
  int(v) { return Math.round(v).toLocaleString('en-SG'); },
};

function S(tag, attrs = {}, kids = []) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
  (Array.isArray(kids) ? kids : [kids]).forEach(c => {
    if (c === null || c === undefined) return;
    e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  });
  return e;
}
function H(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
const tip = document.getElementById('tip');
function showTip(evt, html) {
  tip.innerHTML = html; tip.classList.add('on');
  const r = tip.getBoundingClientRect();
  let x = evt.clientX + 14, y = evt.clientY - r.height - 10;
  if (x + r.width > innerWidth - 8) x = evt.clientX - r.width - 14;
  if (y < 8) y = evt.clientY + 16;
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}
function hideTip() { tip.classList.remove('on'); }

/* chart registry (redraw on resize) */
const CHARTS = [];
function chart(container, draw) {
  CHARTS.push({ el: container, draw });
  draw();
}
let resizeT; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => CHARTS.forEach(c => { if (c.el.offsetParent !== null) { c.el.innerHTML = ''; c.draw(); } }), 140); });

function newSvg(el, h) {
  el.innerHTML = '';
  const w = Math.max(el.clientWidth || 600, 260);
  const height = h || el.clientHeight || 260;
  const svg = S('svg', { viewBox: `0 0 ${w} ${height}`, role: 'img' });
  el.appendChild(svg);
  return { svg, w, h: height };
}

/* ---------------------------------------------------------------- charts */
function stackedBars(el, opt) {
  const { svg, w, h } = newSvg(el);
  const labels = opt.labels, series = opt.series.filter(s => s.values.some(v => v));
  const m = { l: 46, r: 8, t: 14, b: 26 };
  const cw = w - m.l - m.r, ch = h - m.t - m.b;
  const pctMode = opt.mode === 'pct';
  const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] || 0), 0));
  const max = pctMode ? 1 : Math.max(...totals, 1) * 1.08;
  const step = cw / labels.length, bw = Math.min(step * 0.68, 78);

  for (let k = 0; k <= 4; k++) {
    const y = m.t + ch - (k / 4) * ch;
    svg.appendChild(S('line', { x1: m.l, x2: w - m.r, y1: y, y2: y, class: 'gridline' }));
    svg.appendChild(S('text', { x: m.l - 6, y: y + 3, 'text-anchor': 'end', class: 'axis' },
      pctMode ? Math.round(k / 4 * 100) + '%' : fmt.compact(max * k / 4)));
  }
  labels.forEach((lab, i) => {
    const x = m.l + i * step + (step - bw) / 2;
    let acc = 0;
    const g = S('g', {});
    series.forEach((s, si) => {
      const v = s.values[i] || 0;
      const frac = pctMode ? (totals[i] ? v / totals[i] : 0) : v / max;
      const bh = Math.max(frac * ch, 0);
      const y = m.t + ch - (acc + frac) * ch;
      acc += frac;
      g.appendChild(S('rect', { x, y, width: bw, height: bh, fill: s.color, rx: 1.5, 'data-i': i }));
      if (bh > 3) g.appendChild(S('rect', { x, y, width: bw, height: Math.min(bh, 6), fill: s.color, rx: 1.2 }));
      g.lastChild.addEventListener('mousemove', e => showTip(e,
        `<b>${lab}</b><br>${s.name}: ${fmt.money(v)}` + (pctMode ? ` (${fmt.pct(v / totals[i])})` : '') +
        `<br><span class="k">total ${fmt.money(totals[i])}</span>`));
      g.lastChild.addEventListener('mouseleave', hideTip);
    });
    svg.appendChild(g);
    svg.appendChild(S('text', { x: x + bw / 2, y: h - 8, 'text-anchor': 'middle', class: 'axis' }, lab));
  });
}

function lineChart(el, opt) {
  const { svg, w, h } = newSvg(el);
  const labels = opt.labels, series = opt.series;
  const m = { l: 46, r: 10, t: series.length > 1 ? 28 : 14, b: 26 };
  const cw = w - m.l - m.r, ch = h - m.t - m.b;
  const all = series.flatMap(s => s.values).filter(v => v !== null && v !== undefined);
  let min = opt.min ?? Math.min(...all), max = opt.max ?? Math.max(...all);
  if (opt.zero) { min = Math.min(0, min); max = Math.max(0, max); }
  const pad = (max - min) * 0.12 || 1; max += pad; if (!opt.zero || min < 0) min -= pad;
  const X = i => m.l + (labels.length === 1 ? cw / 2 : (i / (labels.length - 1)) * cw);
  const Y = v => m.t + ch - ((v - min) / (max - min)) * ch;

  for (let k = 0; k <= 4; k++) {
    const v = min + (max - min) * k / 4, y = Y(v);
    svg.appendChild(S('line', { x1: m.l, x2: w - m.r, y1: y, y2: y, class: 'gridline' }));
    svg.appendChild(S('text', { x: m.l - 6, y: y + 3, 'text-anchor': 'end', class: 'axis' },
      opt.yFmt ? opt.yFmt(v) : fmt.compact(v)));
  }
  const every = Math.max(1, Math.ceil(labels.length / 8));
  const lastShown = labels.length - 1 - ((labels.length - 1) % every);
  labels.forEach((lab, i) => {
    if (i % every && !(i === labels.length - 1 && (labels.length - 1 - lastShown) > every * 0.6)) return;
    svg.appendChild(S('text', { x: X(i), y: h - 8, 'text-anchor': 'middle', class: 'axis' }, lab));
  });
  series.forEach(s => {
    const pts = s.values.map((v, i) => v === null ? null : `${X(i)},${Y(v)}`).filter(Boolean);
    if (s.area) svg.appendChild(S('path', { d: `M${X(0)},${Y(Math.max(min, 0))} L` + pts.join(' L ') + ` L${X(labels.length - 1)},${Y(Math.max(min, 0))} Z`, fill: s.color, opacity: 0.10 }));
    svg.appendChild(S('path', { d: 'M' + pts.join(' L '), fill: 'none', stroke: s.color, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
    if (s.dash) svg.lastChild.setAttribute('stroke-dasharray', s.dash);
    s.values.forEach((v, i) => {
      if (v === null) return;
      const c = S('circle', { cx: X(i), cy: Y(v), r: 3.2, fill: '#fff', stroke: s.color, 'stroke-width': 2 });
      c.addEventListener('mousemove', e => showTip(e, `<b>${labels[i]}</b><br>${s.name}: ${opt.tipFmt ? opt.tipFmt(v) : fmt.money(v)}`));
      c.addEventListener('mouseleave', hideTip);
      svg.appendChild(c);
    });
  });
  if (series.length > 1) {
    let lx = m.l + 4;
    series.forEach(s => {
      svg.appendChild(S('rect', { x: lx, y: 4, width: 9, height: 9, fill: s.color, rx: 2 }));
      const t = S('text', { x: lx + 13, y: 13, class: 'axis', fill: '#5b6b7b' }, s.name);
      svg.appendChild(t); lx += 34 + s.name.length * 6.2;
    });
  }
}

function donutChart(el, opt) {
  const { svg, w, h } = newSvg(el);
  const items = opt.items;
  const cx = Math.min(w * 0.34, 190), cy = h / 2, R = Math.min(h * 0.40, 120), r = R * 0.60;
  const total = items.reduce((a, b) => a + b.value, 0);
  let a0 = -Math.PI / 2;
  items.forEach(it => {
    const a1 = a0 + (it.value / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad, ang) => [cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)];
    const [x0, y0] = p(R, a0), [x1, y1] = p(R, a1), [x2, y2] = p(r, a1), [x3, y3] = p(r, a0);
    const path = S('path', {
      d: `M${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 ${large} 0 ${x3},${y3} Z`,
      fill: it.color, stroke: '#fff', 'stroke-width': 1.5
    });
    path.addEventListener('mousemove', e => showTip(e, `<b>${it.name}</b><br>${fmt.money(it.value)} · ${fmt.pct(it.value / total, 1)}`));
    path.addEventListener('mouseleave', hideTip);
    svg.appendChild(path);
    a0 = a1;
  });
  svg.appendChild(S('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', class: 'axis', style: 'font-size:13px;font-weight:650;fill:#0d2b40' }, opt.centerTop || fmt.money(total)));
  svg.appendChild(S('text', { x: cx, y: cy + 13, 'text-anchor': 'middle', class: 'axis' }, opt.centerBottom || 'last 12 months'));
  // legend
  const lx = cx + R + 26, top = Math.max(8, cy - items.length * 9);
  items.slice(0, 14).forEach((it, i) => {
    const y = top + i * 18;
    svg.appendChild(S('rect', { x: lx, y: y - 8, width: 10, height: 10, rx: 2.5, fill: it.color }));
    svg.appendChild(S('text', { x: lx + 16, y: y + 1, class: 'axis', fill: '#33465a', style: 'font-size:11px' },
      it.name.length > 26 ? it.name.slice(0, 25) + '…' : it.name));
    svg.appendChild(S('text', { x: w - 6, y: y + 1, 'text-anchor': 'end', class: 'axis', fill: '#5b6b7b', style: 'font-size:11px' },
      fmt.pct(it.value / total, 0)));
  });
}

function hbarChart(el, opt) {
  const { svg, w, h } = newSvg(el);
  const items = opt.items, max = Math.max(...items.map(i => i.value), 1);
  const rowH = Math.min(26, (h - 8) / items.length);
  const lw = Math.min(190, w * 0.42);
  items.forEach((it, i) => {
    const y = 6 + i * rowH;
    const bw = (it.value / max) * (w - lw - 70);
    svg.appendChild(S('text', { x: lw - 8, y: y + rowH * 0.62, 'text-anchor': 'end', class: 'axis', fill: '#33465a', style: 'font-size:11px' },
      it.name.length > 30 ? it.name.slice(0, 29) + '…' : it.name));
    const rect = S('rect', { x: lw, y: y + rowH * 0.16, width: Math.max(bw, 1.5), height: rowH * 0.62, rx: 3, fill: it.color });
    rect.addEventListener('mousemove', e => showTip(e, `<b>${it.name}</b><br>${fmt.money(it.value)}${it.n ? ' · ' + it.n + ' txns' : ''}`));
    rect.addEventListener('mouseleave', hideTip);
    svg.appendChild(rect);
    svg.appendChild(S('text', { x: lw + bw + 6, y: y + rowH * 0.62, class: 'axis', fill: '#5b6b7b', style: 'font-size:10.5px' }, fmt.money(it.value)));
  });
}

function scatterChart(el, opt) {
  const { svg, w, h } = newSvg(el);
  const m = { l: 46, r: 22, t: 22, b: 42 };
  const cw = w - m.l - m.r, ch = h - m.t - m.b;
  const xs = opt.points.map(p => p.x), ys = opt.points.map(p => p.y);
  const x0 = Math.min(...xs) * 0.92, x1 = Math.max(...xs) * 1.06;
  const y0 = Math.min(...ys) * 0.92, y1 = Math.max(...ys) * 1.06;
  const X = v => m.l + ((v - x0) / (x1 - x0 || 1)) * cw;
  const Y = v => m.t + ch - ((v - y0) / (y1 - y0 || 1)) * ch;
  for (let k = 0; k <= 4; k++) {
    const yv = y0 + (y1 - y0) * k / 4, xv = x0 + (x1 - x0) * k / 4;
    svg.appendChild(S('line', { x1: m.l, x2: w - m.r, y1: Y(yv), y2: Y(yv), class: 'gridline' }));
    svg.appendChild(S('text', { x: m.l - 6, y: Y(yv) + 3, 'text-anchor': 'end', class: 'axis' }, fmt.compact(yv)));
    svg.appendChild(S('text', { x: X(xv), y: h - 18, 'text-anchor': 'middle', class: 'axis' }, fmt.compact(xv)));
  }
  svg.appendChild(S('text', { x: m.l + cw / 2, y: h - 4, 'text-anchor': 'middle', class: 'axis' }, opt.xLab || ''));
  svg.appendChild(S('text', { x: 12, y: m.t + ch / 2, 'text-anchor': 'middle', class: 'axis', transform: `rotate(-90 12 ${m.t + ch / 2})` }, opt.yLab || ''));
  if (opt.line) {
    svg.appendChild(S('line', {
      x1: X(x0), y1: Y(opt.line.a + opt.line.b * x0), x2: X(x1), y2: Y(opt.line.a + opt.line.b * x1),
      stroke: '#c1483c', 'stroke-width': 1.6, 'stroke-dasharray': '5 4'
    }));
  }
  const placed = [];
  opt.points.forEach(p => {
    const c = S('circle', { cx: X(p.x), cy: Y(p.y), r: p.r || 5.5, fill: opt.color || '#12708a', opacity: 0.85 });
    c.addEventListener('mousemove', e => showTip(e, `<b>${p.label}</b><br>${fmt.money(p.x)} → ${fmt.money(p.y)}`));
    c.addEventListener('mouseleave', hideTip);
    svg.appendChild(c);
    const tw = String(p.label).length * 6.4 + 4;
    let lx = X(p.x) + 7, ly = Y(p.y) - 7;
    if (lx + tw > w - 3) lx = X(p.x) - 7 - tw;      // flip to the left of the dot
    if (lx < m.l + 2) lx = m.l + 2;
    if (ly < m.t + 9) ly = m.t + 9;                 // keep inside the top edge
    if (ly > m.t + ch - 3) ly = m.t + ch - 3;
    let guard = 0;
    while (placed.some(q => Math.abs(q[0] - lx) < 30 && Math.abs(q[1] - ly) < 14) && guard < 8) { ly += 12; guard++; }
    placed.push([lx, ly]);
    svg.appendChild(S('text', { x: lx, y: ly, class: 'axis', fill: '#5b6b7b' }, p.label));
  });
}

function barsChart(el, opt) {
  const { svg, w, h } = newSvg(el);
  const m = { l: 44, r: 8, t: 14, b: 26 };
  const cw = w - m.l - m.r, ch = h - m.t - m.b;
  const max = Math.max(...opt.values, 0.0001) * 1.15;
  const min = Math.min(...opt.values, 0) * 1.15;
  const span = max - min;
  const step = cw / opt.values.length, bw = Math.min(step * 0.68, 46);
  for (let k = 0; k <= 4; k++) {
    const v = min + span * k / 4, y = m.t + ch - ((v - min) / span) * ch;
    svg.appendChild(S('line', { x1: m.l, x2: w - m.r, y1: y, y2: y, class: 'gridline' }));
    svg.appendChild(S('text', { x: m.l - 6, y: y + 3, 'text-anchor': 'end', class: 'axis' },
      opt.yFmt ? opt.yFmt(v) : fmt.compact(v)));
  }
  const zeroY = m.t + ch - ((0 - min) / span) * ch;
  opt.values.forEach((v, i) => {
    const x = m.l + i * step + (step - bw) / 2;
    const y = v >= 0 ? m.t + ch - ((v - min) / span) * ch : zeroY;
    const bh = Math.abs(v) / span * ch;
    const rect = S('rect', { x, y, width: bw, height: Math.max(bh, 0.5), rx: 2, fill: v >= (opt.threshold || 0) ? (opt.color || '#12708a') : '#c1483c', opacity: 0.9 });
    rect.addEventListener('mousemove', e => showTip(e, `<b>${opt.labels[i]}</b><br>${opt.tipFmt ? opt.tipFmt(v) : fmt.money(v)}`));
    rect.addEventListener('mouseleave', hideTip);
    svg.appendChild(rect);
    const every = opt.labels.length <= 14 ? 1 : Math.ceil(opt.labels.length / 12);
    if (i % every === 0) svg.appendChild(S('text', { x: x + bw / 2, y: h - 8, 'text-anchor': 'middle', class: 'axis' }, opt.labels[i]));
  });
}

/* ---------------------------------------------------------------- load */
fetch('data.json?t=' + Math.floor(Date.now() / 3600000)).then(r => r.json()).then(D => {
  window.D = D;
  const years = D.meta.years.map(String);
  document.getElementById('subline').textContent =
    `${D.meta.date_min} → ${D.meta.date_max} · ${D.meta.n_rows.toLocaleString()} bank & card lines standardised into ${Object.keys(D.categories).length} spending buckets (+ giving & tax as income adjustments)`

  buildKpis(D, years);
  buildAnnual(D, years);
  buildCum(D);
  buildIncome(D, years);
  buildBook(D, years);
  buildSpending(D, years);
  buildDrill(D, years);
  buildInsights(D, years);
  buildFire(D);
  buildMethod(D, years);
});

/* ---------------------------------------------------------------- overview */
function sum(a) { return a.reduce((x, y) => x + (y || 0), 0); }

function kpi(label, value, foot, dark) {
  return `<div class="kpi${dark ? ' dark' : ''}"><div class="label">${label}</div><div class="value">${value}</div><div class="foot">${foot}</div></div>`;
}

function buildKpis(D, years) {
  const A = D.annual, tInc = sum(A.map(r => r.income)), tExp = sum(A.map(r => r.expense));
  const tSaved = sum(A.map(r => r.savings));
  const tLinked = sum(A.map(r => r.income_linked));
  const f = D.fire;
  document.getElementById('kpis').innerHTML =
    kpi('Gross income · 7 yrs', fmt.money(tInc), `${years[0]}–${years[years.length - 1]} · CAGR ${(D.insights.income_cagr * 100).toFixed(1)}%/yr`) +
    kpi('Living spending · 7 yrs', fmt.money(tExp), `giving &amp; IRAS tax (${fmt.compact(tLinked)}) are income adjustments, not spending`) +
    kpi('Kept · 7 yrs', fmt.money(tSaved), `${fmt.pct(tSaved / tInc)} average savings rate · net of giving &amp; tax`) +
    kpi('Last 12 months', fmt.money(f.l12_savings), `living ${fmt.compact(f.l12_living)} + giving/tax ${fmt.compact(f.l12_linked)} · ${fmt.pct(f.l12_savings_rate)} saved`, true) +
    `<div class="kpi dark"><div class="label">FIRE progress</div><div class="value" id="kpi-fire">–</div><div class="foot" id="kpi-fire-foot">adjust assumptions below</div></div>`;
}

function buildAnnual(D, years) {
  const el = document.getElementById('chart-annual');
  chart(el, () => {
    stackedBars(el, {
      labels: years, mode: 'abs',
      series: [
        { name: 'Kept (savings)', color: '#7fc8b8', values: D.annual.map(r => r.savings) },
        { name: 'Living spending', color: '#0d3b52', values: D.annual.map(r => r.expense) },
      ]
    });
  });
}

function buildCum(D) {
  const el = document.getElementById('chart-cum');
  chart(el, () => {
    lineChart(el, {
      labels: D.monthly.map(m => m.ym.slice(2)),
      series: [{ name: 'Cumulative savings', color: '#12708a', values: D.monthly.map(m => m.CumSavings), area: true }],
      yFmt: v => fmt.axis(v), zero: true
    });
  });
  const sr = D.annual.map(r => r.savings_rate);
  document.getElementById('stat-saving').innerHTML =
    `<h3>Savings rate</h3><div class="big">${fmt.pct(Math.min(...sr))} – ${fmt.pct(Math.max(...sr))}</div>
     <p>Avg ${fmt.pct(sr.reduce((a, b) => a + b, 0) / sr.length)}. The 2022 dip (${fmt.pct(sr[2])}) lines up with confinement + helper + newborn costs.</p>`;
  document.getElementById('stat-cagr').innerHTML =
    `<h3>Lifestyle inflation</h3><div class="big">${(D.insights.expense_cagr * 100).toFixed(1)}% <span style="font-size:.9rem;color:#5b6b7b">vs ${(D.insights.income_cagr * 100).toFixed(1)}% income</span></div>
     <p>Spending has grown almost exactly as fast as income. Every extra S$1 of income has pulled about ${fmt.money(D.insights.mpc, 2)} of extra spending.</p>`;
  document.getElementById('stat-where').innerHTML =
    `<h3>Where the money went</h3><div class="big">${fmt.pct(D.insights.top10_merchant_share)}</div>
     <p>of living spending went to your top 10 payees. Giving and IRAS tax (${fmt.pct(D.fire.giving_ratio + D.fire.tax_ratio)} of gross income) are treated as income adjustments, so they are not in any spending chart.</p>`;
}

/* ---------------------------------------------------------------- income */
function buildIncome(D, years) {
  const el = document.getElementById('chart-income');
  const cats = D.income_categories, keys = Object.keys(cats);
  const cols = ['#0d3b52', '#2aa198', '#f2a65a'];
  chart(el, () => {
    stackedBars(el, {
      labels: years, mode: 'abs',
      series: keys.map((k, i) => ({ name: k, color: cols[i % cols.length], values: cats[k].years.map(v => Math.max(v, 0)) }))
    });
  });

  const sal = D.annual.map(r => r.salary), labels = years;
  const el2 = document.getElementById('chart-salary');
  chart(el2, () => barsChart(el2, {
    labels, values: sal, yFmt: v => fmt.axis(v),
    tipFmt: v => fmt.money(v)
  }));

  // table
  const rows = D.annual.map((r, i) => {
    const prev = i ? D.annual[i - 1].salary : null;
    const yoy = prev ? (r.salary / prev - 1) : null;
    return `<tr>
      <td>${r.year}${r.in_progress ? ' <span class="hint">(to 14 Dec)</span>' : ''}</td>
      <td>${fmt.money(r.salary)}</td>
      <td class="${yoy > 0 ? 'up' : 'down'}">${yoy === null ? '–' : (yoy * 100).toFixed(1) + '%'}</td>
      <td>${fmt.money(r.other_income)}</td>
      <td><b>${fmt.money(r.income)}</b></td>
      <td>${fmt.money(r.living)}</td>
      <td>${fmt.money(r.income_linked)}</td>
      <td>${fmt.pct(r.savings_rate)}</td>
    </tr>`;
  }).join('');
  document.getElementById('tbl-income').innerHTML =
    `<thead><tr><th>Year</th><th>Salary & bonus</th><th>YoY</th><th>CPF / interest / rebates</th><th>Total income</th><th>Living expenses</th><th>Giving + tax</th><th>Saved</th></tr></thead><tbody>${rows}</tbody>`;
}

/* ---------------------------------------------------------------- spending */
let spendMode = 'abs';
function buildSpending(D, years) {
  const catNames = Object.keys(D.categories);
  const colorOf = {}; catNames.forEach((n, i) => colorOf[n] = PALETTE[i % PALETTE.length]);
  window.COLOR_OF = colorOf;

  const drawSpend = () => {
    const el = document.getElementById('chart-spend');
    const keep = catNames.slice(0, 9);
    const series = keep.map(n => ({ name: n, color: colorOf[n], values: D.categories[n].years }));
    const otherIdx = catNames.slice(9);
    if (otherIdx.length) series.push({
      name: 'Other (' + otherIdx.length + ')', color: '#c9d3dc',
      values: years.map((_, i) => otherIdx.reduce((a, n) => a + D.categories[n].years[i], 0))
    });
    stackedBars(el, { labels: years, mode: spendMode, series });
  };
  chart(document.getElementById('chart-spend'), () => { });
  const el = document.getElementById('chart-spend');
  chart(el, drawSpend);
  document.querySelectorAll('#toggle-spend button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#toggle-spend button').forEach(x => x.classList.remove('on'));
    b.classList.add('on'); spendMode = b.dataset.mode;
    el.innerHTML = ''; drawSpend();
  });

  // donut for the latest 12 months (use last year column as proxy: 2026 ytd)
  const lastIdx = years.length - 1;
  const items = catNames.map(n => ({ name: n, value: D.categories[n].years[lastIdx], color: colorOf[n] }))
    .filter(i => i.value > 0).sort((a, b) => b.value - a.value);
  const el3 = document.getElementById('chart-donut');
  chart(el3, () => donutChart(el3, { items, centerTop: fmt.money(sum(items.map(i => i.value))), centerBottom: '2026 · Jan–14 Dec' }));

  // merchants
  const el4 = document.getElementById('chart-merchants');
  chart(el4, () => hbarChart(el4, {
    items: D.merchants.slice(0, 16).map((m, i) => ({ name: m.name, value: m.total, n: m.n, color: colorOf[dominantCat(D, m.name)] || '#12708a' }))
  }));

  // savings rate
  const el5 = document.getElementById('chart-sr');
  chart(el5, () => lineChart(el5, {
    labels: years, series: [{ name: 'Savings rate', color: '#1f8a5b', values: D.annual.map(r => r.savings_rate * 100) }],
    yFmt: v => Math.round(v) + '%', zero: false, tipFmt: v => v.toFixed(1) + '%'
  }));
}

function dominantCat(D, merchant) {
  for (const g in D.categories) for (const g2 in D.categories[g].children) {
    if (D.categories[g].children[g2].merchants.some(m => m.name === merchant)) return g;
  }
  return null;
}

/* ---------------------------------------------------------------- drilldown */
function buildDrill(D, years) {
  const root = document.getElementById('drill');
  const cats = D.categories;
  const grand = sum(Object.values(cats).map(c => c.total));
  const names = Object.keys(cats);
  const lastIdx = years.length - 1;

  names.forEach(n => {
    const c = cats[n];
    const row = H('div', 'drill-row');
    const head = H('div', 'drill-g1');
    head.innerHTML = `<span class="chev">▶</span><span class="sw" style="background:${COLOR_OF[n]}"></span>
      <span class="name">${n}</span>
      <span class="bar"><i style="width:${(c.total / grand * 100).toFixed(1)}%;background:${COLOR_OF[n]}"></i></span>
      <span class="amt">${fmt.money(c.total)}</span><span class="pct">${fmt.pct(c.total / grand, 1)}</span>`;
    head.onclick = () => { row.classList.toggle('open'); head.classList.toggle('open'); };

    const body = H('div', 'drill-body');
    const g2names = Object.keys(c.children);
    g2names.forEach(g2 => {
      const child = c.children[g2];
      const r2 = H('div', 'drill-g2');
      r2.innerHTML = `<span class="name">${g2}</span>
        <span class="bar"><i style="width:${(child.total / c.total * 100).toFixed(1)}%"></i></span>
        <span class="amt">${fmt.money(child.total)}</span><span class="pct">${fmt.pct(child.total / grand, 1)}</span>`;
      const g3 = H('div', 'drill-g3');
      const trs = child.merchants.slice(0, 15).map(m => {
        const cells = m.years.map(v => `<td>${v ? fmt.compact(v) : '·'}</td>`).join('');
        return `<tr><td>${m.name}</td>${cells}<td><b>${fmt.money(m.total)}</b></td></tr>`;
      }).join('');
      g3.innerHTML = `<table><thead><tr><th>Merchant / detail</th>${years.map(y => `<th>${String(y).slice(2)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${trs}</tbody></table>`;
      r2.onclick = () => r2.classList.toggle('open');
      body.appendChild(r2); body.appendChild(g3);
    });
    row.appendChild(head); row.appendChild(body);
    root.appendChild(row);
  });
}

/* ---------------------------------------------------------------- insights */
function insightCard(tag, title, body, chartId) {
  return `<div class="insight"><span class="tag">${tag}</span><h3>${title}</h3><p>${body}</p>${chartId ? `<div class="chart" id="${chartId}"></div>` : ''}</div>`;
}

function buildInsights(D, years) {
  const I = D.insights, A = D.annual;
  const adjIncome = A.map(r => r.in_progress ? r.income / D.meta.ytd_2026 : r.income);
  const adjExpense = A.map(r => r.in_progress ? r.expense / D.meta.ytd_2026 : r.expense);
  const el = document.getElementById('insight-cards');

  const seas = Object.keys(I.seasonality_index).map(k => I.seasonality_index[k]);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const tax = Object.keys(I.tax_pct_income).map(y => ({ y, v: I.tax_pct_income[y] }));

  const diningShare = years.map((_, i) => D.categories['Dining Out'].years[i] / sum(Object.values(D.categories).map(c => c.years[i])));
  const groceryShare = years.map((_, i) => D.categories['Groceries'].years[i] / sum(Object.values(D.categories).map(c => c.years[i])));

  el.innerHTML =
    insightCard('correlation', 'Income and spending rise together',
      `Annual <b>Pearson r = ${I.corr_income_expense_annual.toFixed(2)}</b> (Spearman ρ = ${I.corr_income_expense_annual_spearman.toFixed(2)}), so higher income years are higher spending years. The marginal propensity to consume is <span class="num">${I.mpc.toFixed(2)}</span>: each extra S$1 of income has brought about ${(I.mpc * 100).toFixed(0)} cents of extra spending. Monthly correlation is ~${I.corr_income_expense_monthly.toFixed(2)} — income is lumpy (salary + bonus), spending is smooth.`, 'ins-scatter') +
    insightCard('lifestyle inflation', I.expense_cagr > I.income_cagr ? 'Spending is growing faster than your salary' : 'Your spending grows as fast as your salary',
      `Income CAGR <b>${(I.income_cagr * 100).toFixed(1)}%</b> vs living-spending CAGR <b>${(I.expense_cagr * 100).toFixed(1)}%</b> over ${years[0]}–${years[years.length - 1]} (both indexed to 2020 = 100 below). Living costs have outrun income — healthcare, domestic help and two children — but the savings <em>rate</em> has stayed near 60% because giving and tax fell from ${fmt.pct(I.giving_pct_income[years[0]] + I.tax_pct_income[years[0]], 0)} to ${fmt.pct(I.giving_pct_income[String(years[years.length - 1])] + I.tax_pct_income[String(years[years.length - 1])], 0)} of income.`, 'ins-index') +
    insightCard('seasonality', 'May–June and Sep–Oct are the expensive months',
      `Spending is indexed to an average month = 1.0. June runs <b>${(seas[5] * 100 - 100).toFixed(0)}% above average</b>, May ${(seas[4] * 100 - 100).toFixed(0)}% — school holidays and mid-year bills. December is the cheapest (${(seas[11] * 100 - 100).toFixed(0)}%).`, 'ins-season') +
    insightCard('cash-flow rhythm', 'The 6th and 13th of the month carry the bills',
      `Total spend by day of month. The 6th alone accounts for <b>${fmt.money(I.by_dayofmonth[5])}</b> and the 13th ${fmt.money(I.by_dayofmonth[12])} — GIRO/credit-card deductions that land on fixed dates. Everything else is small, steady drip spending.`, 'ins-dom') +
    insightCard('life stage', `Two children, +${Math.round((I.spend_per_year_after_second / I.spend_per_year_pre_kids - 1) * 100)}% household burn`,
      `Spending per year was <b>${fmt.money(I.spend_per_year_pre_kids)}</b> before Esther (to Sep 2021), <b>${fmt.money(I.spend_per_year_after_first)}</b> with one child, and <b>${fmt.money(I.spend_per_year_after_second)}</b> after Lydia (from Jun 2023). Domestic help, healthcare and kids categories are the main difference.`, 'ins-kids') +
    insightCard('tax', 'Effective tax rate is 4–6% of gross income',
      `Income tax paid vs gross income. Because a large part of gross is CPF contributions (not taxable), the rate looks low: it sat at ${(I.tax_pct_income['2020'] * 100).toFixed(1)}–${(I.tax_pct_income['2026'] * 100).toFixed(1)}% across the period.`, 'ins-tax') +
    insightCard('substitution', 'Dining out climbs faster than groceries',
      `Dining went from ${fmt.pct(diningShare[0], 1)} to ${fmt.pct(diningShare[diningShare.length - 1], 1)} of all spending while groceries moved ${fmt.pct(groceryShare[0], 1)} → ${fmt.pct(groceryShare[groceryShare.length - 1], 1)}. Monthly dining vs groceries correlation is only <b>r = ${I.corr_dining_groceries_monthly.toFixed(2)}</b> — they are complements rather than substitutes in your data.`, 'ins-mix') +
    insightCard('concentration', 'Where spending concentrates',
      `Top 10 payees = <b>${fmt.pct(I.top10_merchant_share)}</b> of living spending; the single largest is <b>${D.merchants[0].name}</b>, then ${D.merchants[1].name}. The long tail (thousands of one-off merchants) is the rest.`, 'ins-merch');

  const C = id => document.getElementById(id);

  chart(C('ins-scatter'), () => scatterChart(C('ins-scatter'), {
    points: A.map((r, i) => ({ x: adjIncome[i], y: adjExpense[i], label: String(r.year), r: r.in_progress ? 4 : 5.5 })),
    xLab: 'gross income (annualised)', yLab: 'spending',
    line: regression(adjIncome, adjExpense)
  }));

  const incIdx = adjIncome.map(v => v / adjIncome[0] * 100), expIdx = adjExpense.map(v => v / adjExpense[0] * 100);
  chart(C('ins-index'), () => lineChart(C('ins-index'), {
    labels: years, series: [
      { name: 'Income', color: '#12708a', values: incIdx },
      { name: 'Spending', color: '#e76f51', values: expIdx }],
    yFmt: v => Math.round(v), tipFmt: v => v.toFixed(0) + ' (2020 = 100)'
  }));

  chart(C('ins-season'), () => barsChart(C('ins-season'), {
    labels: months, values: seas, color: '#12708a', threshold: -1,
    yFmt: v => v.toFixed(2), tipFmt: v => (v * 100 - 100).toFixed(0) + '% vs average', labelEvery: 2
  }));

  chart(C('ins-dom'), () => barsChart(C('ins-dom'), {
    labels: Array.from({ length: 31 }, (_, i) => String(i + 1)),
    values: I.by_dayofmonth, color: '#2aa198', yFmt: v => fmt.compact(v), tipFmt: v => fmt.money(v)
  }));


  chart(C('ins-kids'), () => barsChart(C('ins-kids'), {
    labels: ['Pre-kids', '1 child', '2 children'],
    values: [I.spend_per_year_pre_kids, I.spend_per_year_after_first, I.spend_per_year_after_second],
    color: '#e9a23b', yFmt: v => fmt.compact(v), tipFmt: v => fmt.money(v) + ' / yr'
  }));


  chart(C('ins-tax'), () => barsChart(C('ins-tax'), {
    labels: tax.map(t => t.y.slice(2)), values: tax.map(t => t.v * 100), color: '#4f6d7a',
    yFmt: v => Math.round(v) + '%', tipFmt: v => v.toFixed(1) + '% of gross income'
  }));

  chart(C('ins-mix'), () => lineChart(C('ins-mix'), {
    labels: years, series: [
      { name: 'Dining', color: '#e76f51', values: diningShare.map(v => v * 100) },
      { name: 'Groceries', color: '#2aa198', values: groceryShare.map(v => v * 100) }],
    yFmt: v => Math.round(v) + '%', zero: true, tipFmt: v => v.toFixed(1) + '% of spending'
  }));

  chart(C('ins-merch'), () => hbarChart(C('ins-merch'), {
    items: D.merchants.slice(0, 8).map((m, i) => ({
      name: m.name, value: m.total, n: m.n,
      color: ['#0d3b52', '#12708a', '#2aa198', '#7fc8b8', '#f2a65a', '#e76f51', '#c1483c', '#8d6e63'][i]
    }))
  }));
}

function regression(x, y) {
  const n = x.length, mx = sum(x) / n, my = sum(y) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; }
  const b = sxy / sxx; return { a: my - b * mx, b };
}

/* ---------------------------------------------------------------- long game */
function buildBook(D) {
  const B = D.book || [];
  if (!B.length) return;
  const el = document.getElementById('chart-principal');
  chart(el, () => lineChart(el, {
    labels: B.map(b => String(b.year)),
    series: [{ name: 'Net worth (principal)', color: '#0d3b52', values: B.map(b => b.principal), area: true }],
    yFmt: v => fmt.axis(v), zero: true
  }));
  const el2 = document.getElementById('chart-booksave');
  chart(el2, () => lineChart(el2, {
    labels: B.map(b => String(b.year)),
    series: [
      { name: 'Annual saving', color: '#12708a', values: B.map(b => b.saving) },
      { name: 'Investment return', color: '#e9a23b', values: B.map(b => b.inv_return || 0) }],
    yFmt: v => fmt.axis(v), zero: true, tipFmt: v => fmt.money(v)
  }));
  const trs = B.map(b => `<tr>
      <td>${b.year} <span class="hint">· ${b.age}</span></td>
      <td style="text-align:left">${(b.label.split('-')[1] || '')}</td>
      <td>${fmt.money(b.income)}</td>
      <td>${b.tax_tithe ? fmt.money(b.tax_tithe) : '·'}</td>
      <td>${fmt.money(b.saving)}</td>
      <td>${fmt.money(b.spending)}</td>
      <td>${b.living_pct === null ? '·' : fmt.pct(b.living_pct)}</td>
      <td class="${(b.inv_return || 0) < 0 ? 'down' : 'up'}">${b.inv_return === null ? '·' : fmt.money(b.inv_return)}</td>
      <td><b>${fmt.money(b.principal)}</b></td></tr>`).join('');
  document.getElementById('tbl-book').innerHTML =
    `<thead><tr><th>Year · age</th><th>Employer</th><th>Annual income</th><th>Tax + tithe</th><th>Saved</th><th>Living spend</th><th>Living %</th><th>Inv. return</th><th>Principal</th></tr></thead><tbody>${trs}</tbody>`;

  const b20 = B.find(b => b.year === 2020) || B[0], b26 = B[B.length - 1];
  const growth = b26.principal - b20.principal;
  const surplus = D.fire.cum_surplus_since_2020;
  const retSum = sum(B.filter(b => b.year >= 2020).map(b => b.inv_return || 0));
  document.getElementById('book-note').innerHTML =
    `<b>Two ledgers, one story.</b> Book1 starts at age 22 (2010, BDO) with S$3,000 and reaches <b>${fmt.money(b26.principal)}</b> at ${b26.age}. ` +
    `From 2020 to 2026 the principal grew ${fmt.money(growth)}, while this site's bank-flow ledger shows ${fmt.money(surplus)} of income − spending over the same years — ` +
    `the gap is investment return (Book1 books ${fmt.money(retSum)} of it) plus the difference in how each side dates a year. ` +
    `Notice Book1 has always split <em>tax + tithe</em> out of living spend (living % is 21–30% of income since 2019) — the same income-linked treatment used in the FIRE panel.`;
}

/* ---------------------------------------------------------------- FIRE */
function buildFire(D) {
  const f = D.fire;
  const KEY = 'ey-fire-v4';
  const linked0 = Math.round((f.giving_ratio + f.tax_ratio) * 1000) / 10;
  // Defaults set by Eng Yao (Dec 2026): conservative household assumptions.
  const defaults = {
    age: 39, assets: 2100000, living: 90000, spendMult: 1.30,
    linkedPct: linked0, income: f.l12_income, spousePct: 100,
    ret: 6.0, infl: 2.5, swr: 3.0, growth: 3.0,
    retireAge: 42, horizon: 95, postSpend: 1.0
  };
  let st = Object.assign({}, defaults);
  try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) st = Object.assign(st, saved); } catch (e) { }

  const rows = [
    { k: 'age', label: 'Your age', min: 30, max: 70, step: 1, fmt: v => v + ' yrs' },
    { k: 'assets', label: 'Investable net worth (household)', min: 0, max: 6000000, step: 50000, fmt: v => fmt.money(v) },
    { k: 'living', label: 'Living expenses, last 12m (tracked)', min: 20000, max: 200000, step: 1000, fmt: v => fmt.money(v) },
    { k: 'spendMult', label: 'Household living ÷ tracked living', min: 1, max: 2, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { k: 'retireAge', label: 'Age you plan to stop working', min: 35, max: 68, step: 1, fmt: v => v },
    { k: 'horizon', label: 'Plan to (life expectancy)', min: 75, max: 100, step: 1, fmt: v => v },
    { k: 'postSpend', label: 'Spending after FIRE ÷ living', min: 0.7, max: 1.5, step: 0.05, fmt: v => v.toFixed(2) + '×' },
    { k: 'linkedPct', label: 'Giving + tax, % of income while working', min: 0, max: 25, step: 0.5, fmt: v => v.toFixed(1) + '%' },
    { k: 'income', label: 'Your gross annual income', min: 50000, max: 400000, step: 1000, fmt: v => fmt.money(v) },
    { k: 'spousePct', label: "Wife's income, % of yours", min: 0, max: 200, step: 5, fmt: v => v + '%' },
    { k: 'ret', label: 'Expected nominal return', min: 0, max: 12, step: 0.25, fmt: v => v.toFixed(2) + '%' },
    { k: 'infl', label: 'Inflation', min: 0, max: 6, step: 0.1, fmt: v => v.toFixed(1) + '%' },
    { k: 'swr', label: 'Safe withdrawal rate (classic check)', min: 2.5, max: 5, step: 0.1, fmt: v => v.toFixed(1) + '%' },
    { k: 'growth', label: 'Annual growth of your savings', min: 0, max: 10, step: 0.25, fmt: v => v.toFixed(2) + '%' },
  ];

  document.getElementById('fire-inputs').innerHTML = rows.map(r => `
    <label for="in-${r.k}">${r.label}</label>
    <div class="row"><input id="in-${r.k}" type="range" min="${r.min}" max="${r.max}" step="${r.step}" value="${st[r.k]}">
      <span class="val" id="val-${r.k}">${r.fmt(st[r.k])}</span></div>`).join('');

  rows.forEach(r => {
    const el = document.getElementById('in-' + r.k);
    el.addEventListener('input', () => {
      st[r.k] = Number(el.value);
      document.getElementById('val-' + r.k).textContent = r.fmt(st[r.k]);
      localStorage.setItem(KEY, JSON.stringify(st));
      drawFire(st, D);
    });
  });
  document.getElementById('fire-reset').onclick = () => {
    st = Object.assign({}, defaults); localStorage.removeItem(KEY);
    rows.forEach(r => {
      document.getElementById('in-' + r.k).value = st[r.k];
      document.getElementById('val-' + r.k).textContent = r.fmt(st[r.k]);
    });
    drawFire(st, D);
  };

  drawFire(st, D);
}

/* Present value of 1 per year for n years at real return r */
function annuity(n, r) {
  if (n <= 0) return 0;
  return Math.abs(r) < 1e-9 ? n : (1 - Math.pow(1 + r, -n)) / r;
}

/* The model.
   - While age < retireAge: assets earn the real return and you add savings.
   - From retireAge: contributions stop and you draw the post-FIRE living cost.
   - target(age) = PV of post-FIRE living from that age to the horizon: the number
     of years left to fund shrinks as you age, so the target falls with age. */
function fireModel(st, spendMult, retireAge, realReturn, horizon) {
  const incomeHh = st.income * (1 + st.spousePct / 100);
  const livingHh = st.living * spendMult;
  const linked = incomeHh * st.linkedPct / 100;
  const savings = incomeHh - livingHh - linked;
  const post = livingHh * st.postSpend;
  const targetAt = age => post * annuity(horizon - age, realReturn);

  const path = {};
  let a = st.assets;
  for (let age = st.age; age <= horizon; age++) {
    path[age] = a;
    const working = age < retireAge;
    a = a * (1 + realReturn) + (working ? savings * Math.pow(1 + st.growth / 100, age - st.age) : -post);
  }
  let runsOut = null;
  for (let age = st.age; age <= horizon; age++) { if (path[age] <= 0) { runsOut = age; break; } }
  let fiAge = null;
  for (let age = st.age; age <= horizon; age++) { if (path[age] >= targetAt(age)) { fiAge = age; break; } }

  return { incomeHh, livingHh, linked, savings, post, targetAt, path, realReturn, runsOut, fiAge };
}

function drawFire(st, D) {
  const el = document.getElementById('chart-fire');
  const r0 = (1 + st.ret / 100) / (1 + st.infl / 100) - 1;
  const m = fireModel(st, st.spendMult, st.retireAge, r0, st.horizon);
  const targetNow = m.targetAt(st.age), targetAtRetire = m.targetAt(st.retireAge);
  const assetsAtRetire = m.path[st.retireAge] ?? st.assets;
  const fundedRetire = assetsAtRetire / targetAtRetire;
  const fundedNow = st.assets / targetNow;
  const sustainable = assetsAtRetire * st.swr / 100;
  const classic = m.post / (st.swr / 100);

  document.getElementById('fire-out').innerHTML = `
    <div class="lbl">FIRE number if you stop at ${st.retireAge} — ${fmt.money(m.post)} of spending to fund from ${st.retireAge} to ${st.horizon}</div>
    <div class="big">${fmt.money(targetAtRetire)}</div>
    <div class="progress"><i style="width:${Math.min(fundedRetire * 100, 100).toFixed(1)}%"></i></div>
    <div class="lbl">${fmt.pct(fundedRetire, 0)} funded at ${st.retireAge} · projected ${fmt.money(assetsAtRetire)} vs ${fmt.money(targetAtRetire)} needed${m.fiAge === st.age ? ' · <b style="color:#1f8a5b">already financially independent</b>' : ''}</div>
    <div class="mini">
      <div><div class="l">Earliest FI age</div><div class="v">${m.fiAge === null ? '—' : m.fiAge}</div></div>
      <div><div class="l">Net worth at ${st.retireAge}</div><div class="v">${fmt.money(assetsAtRetire)}</div></div>
      <div><div class="l">Safe income at ${st.swr.toFixed(1)}%</div><div class="v">${fmt.money(sustainable)}</div></div>
    </div>
    <p class="hint" style="margin-top:10px">While working: household income ${fmt.money(m.incomeHh)} (you ${fmt.compact(st.income)} + wife ${fmt.compact(m.incomeHh - st.income)}), living ${fmt.money(m.livingHh)}, giving + tax ${fmt.money(m.linked)} (${st.linkedPct.toFixed(1)}% of income), saved ${fmt.money(m.savings)} a year. After FIRE: spend ${fmt.money(m.post)} a year, no giving/tax. Real return ${(r0 * 100).toFixed(2)}%. ${m.runsOut ? `<b style="color:#c0392b">Money runs out at ${m.runsOut}.</b>` : `Money lasts to ${st.horizon}.`}</p>
    <p class="hint">The target falls with age because there are fewer years left to fund: ${fmt.money(targetNow)} today vs ${fmt.money(targetAtRetire)} at ${st.retireAge} (classic ${st.swr.toFixed(1)}% rule would say ${fmt.money(classic)}). On today's ${fmt.money(st.assets)} you could already spend ${fmt.money(st.assets / annuity(st.horizon - st.age, r0))} a year to ${st.horizon} without working another day (vs ${fmt.money(m.post)} planned). Not counted: HDB flat ${fmt.money(D.fire.property_hdb)} (${D.fire.hdb_lease_years} years of lease left) — a home, not an income-producing asset.</p>`;

  const kf = document.getElementById('kpi-fire');
  if (kf) {
    kf.textContent = fmt.pct(fundedRetire, 0);
    document.getElementById('kpi-fire-foot').textContent =
      `funded at ${st.retireAge} · FIRE number ${fmt.money(targetAtRetire)}`;
  }

  /* ---- projection to the horizon ---- */
  const ages = []; for (let a = st.age; a <= st.horizon; a++) ages.push(a);
  const pathVals = ages.map(a => Math.max(m.path[a], 0));
  const targVals = ages.map(a => m.targetAt(a));
  el.innerHTML = '';
  lineChart(el, {
    labels: ages.map(String),
    yFmt: v => fmt.axis(v), zero: true,
    series: [
      { name: 'Projected net worth (today\'s $)', color: '#12708a', values: pathVals, area: true },
      { name: 'FIRE target at that age', color: '#e76f51', values: targVals, dash: '6 4' }]
  });
  // retirement marker
  const svg = el.querySelector('svg');
  if (svg) {
    const vb = svg.getAttribute('viewBox').split(' ').map(Number);
    const w = vb[2], h = vb[3], mL = 46 + 6, mR = 10, mT = 28, mB = 26;
    const x = 46 + ((st.retireAge - st.age) / Math.max(ages.length - 1, 1)) * (w - 46 - 10);
    svg.appendChild(S('line', { x1: x, x2: x, y1: mT, y2: h - mB, stroke: '#0d2b40', 'stroke-width': 1.2, 'stroke-dasharray': '3 3', opacity: .55 }));
    svg.appendChild(S('text', { x: x + 5, y: mT + 10, class: 'axis', fill: '#0d2b40', style: 'font-size:10px;font-weight:600' }, `retire ${st.retireAge}`));
  }

  /* ---- scenario table: retire at different ages ---- */
  const ageOpts = [Math.max(st.age, 38), 40, 42, 45, 50, 55, 60].filter((v, i, a) => v >= st.age && a.indexOf(v) === i);
  document.getElementById('fire-scenarios').innerHTML = `<table class="tbl compact">
    <thead><tr><th>Stop at</th><th>Target then</th><th>Projected</th><th>Funded</th><th>Years worked</th></tr></thead>
    <tbody>${ageOpts.map(ra => {
      const mm = fireModel(st, st.spendMult, ra, r0, st.horizon);
      const tgt = mm.targetAt(ra), proj = mm.path[ra] ?? 0, fnd = proj / tgt;
      return `<tr><td>age ${ra}${ra === st.age ? ' (now)' : ''}</td>
        <td>${fmt.money(tgt)}</td><td>${fmt.money(proj)}</td>
        <td class="${fnd >= 1 ? 'up' : 'down'}">${fmt.pct(fnd, 0)}</td>
        <td>${ra - st.age}</td></tr>`;
    }).join('')}</tbody></table>`;

  /* ---- sensitivity: retire age × real return ---- */
  const mults = ageOpts.slice(0, 6);
  const rets = [2, 3, 4, 5, 6];
  let html = `<table class="tbl compact"><thead><tr><th>stop at</th>${rets.map(x => `<th>${x}%</th>`).join('')}</tr></thead><tbody>`;
  mults.forEach(ra => {
    html += `<tr><td>age ${ra}</td>` + rets.map(x => {
      const mm = fireModel(st, st.spendMult, ra, x / 100, st.horizon);
      const fnd = (mm.path[ra] ?? 0) / mm.targetAt(ra);
      const col = fnd >= 1 ? 'color:#1f8a5b' : 'color:#c0392b';
      return `<td style="${col}">${fmt.pct(fnd, 0)}</td>`;
    }).join('') + '</tr>';
  });
  html += '</tbody></table>';
  document.getElementById('fire-sens').innerHTML = html;

  document.getElementById('fire-note').innerHTML =
    `<b>How to read this.</b> The target is no longer a flat 25× — it is the present value of your post-FIRE spending from the day you stop to age ${st.horizon}, discounted at the real return (${(r0 * 100).toFixed(2)}%). Stop at 40 and the pot has to last 50 years; stop at 55 and only 35 — so the target shrinks as you age (<b>${fmt.money(m.targetAt(38))} at 38 → ${fmt.money(m.targetAt(45))} at 45 → ${fmt.money(m.targetAt(55))} at 55</b>). Contributions stop at the age you pick — the curve is no longer an infinite hockey stick. Living = ${fmt.money(m.livingHh)} a year (${st.spendMult.toFixed(2)}× tracked), giving and IRAS tax (${st.linkedPct.toFixed(1)}% of income) fall away at FIRE, and retirement spending is ${st.postSpend.toFixed(2)}× living. The classic ${st.swr.toFixed(1)}% rule is shown only as a cross-check. Because the draw (${(m.post / Math.max(m.path[st.retireAge], 1) * 100).toFixed(1)}% of the pot) is below the real return, the pot keeps growing after you stop — that is surplus, not an error: spend more after FIRE, stop earlier, or give more.`;
}

/* ---------------------------------------------------------------- method */
function buildMethod(D, years) {
  const exp = D.annual_detail.expense, inc = D.annual_detail.income;
  document.getElementById('method-list').innerHTML = `
    <li><b>One ledger from 5 sources.</b> ${D.meta.n_rows.toLocaleString()} lines from UOBCard, DBS, UOBBank, CPF and FSM were merged and re-dated (Excel serial numbers → dates, 3 Jan 2020 → 14 Dec 2026).</li>
    <li><b>Sign convention.</b> Positive = money out (debit), negative = money in (credit), as printed on the statements. Every line got a <code>Flow</code>: Income, Expense, Investment or Transfer.</li>
    <li><b>Transfers excluded.</b> Card-bill payments, own-account moves (UOB/SCB/OCBC), spouse transfers, cheque deposits, wallet top-ups and T-bill rollovers (DI… GIRO collections) are <code>Transfer</code> — they would otherwise double-count.</li>
    <li><b>Investments excluded from spending.</b> T-bill applications/redemptions, SRS, iFAST/FSM, CPF Investment Scheme and CPF top-ups are <code>Investment</code>; they move wealth, they are not consumption.</li>
    <li><b>Merchant extraction.</b> Where the bank printed a card/terminal number (e.g. NETS 16282362) or generic text, the real payee was taken from the second/third description column, then cleaned of "SINGAPORE SG / PTE LTD" noise and merged by brand.</li>
    <li><b>Three-level hierarchy.</b> Group 1 = 13 spending buckets (plus Giving &amp; Charity and Taxes, kept out of spending), Group 2 = sub-bucket, Group 3 = merchant/brand. The original free-text "Group 1" (51 inconsistent labels, e.g. Grocery vs Groceries, Home-Cook vs Groceries) was used only as a fallback signal.</li>
    <li><b>Income includes CPF.</b> Salary is as credited (net of employee CPF); CPF contributions from the CPF statement are added back, so "Earned income" is gross. Interest, rebates and government payouts are separate Group 2s.</li>
    <li><b>Refunds stay net.</b> Negative amounts inside an expense category (insurance claims, returns) reduce that category instead of becoming income.</li>
    <li><b>Income-linked, not spending.</b> Cornerstone giving and IRAS tax are treated as an income adjustment: they are excluded from every spending chart, category and correlation, and shown only beside income. Savings = income − living − giving/tax.</li>
    <li><b>Long-run ledger.</b> <code>Book1.xlsx</code> (your own savings history 2010–2026, age 22 → 38) adds what bank statements cannot: the years before 2020 and investment returns. Its 2026 principal (S$1,501,794) is the per-person figure; the FIRE panel defaults to a deliberately conservative S$2.1M household instead.</li>`;

  const cm = D.categories['Cash & Miscellaneous'] || { years: [], children: {} };
  const cash = sum(cm.years || []);
  const atm = (cm.children['Cash Withdrawal'] || { total: 0 }).total;
  const dcs = D.categories['Groceries'].children['DCS Card (unitemised)'] ? D.categories['Groceries'].children['DCS Card (unitemised)'].total : 0;
  document.getElementById('caveats').innerHTML = `
    <li><b>Expenses are shared with your wife, but only your accounts are in this file.</b> Anything she pays from her own cards/accounts is invisible here, which is why the FIRE panel multiplies tracked spend by an adjustable factor (default 1.30×).</li>
    <li><b>Cash is a black box.</b> Of ${fmt.money(cash)} in "Cash & Miscellaneous", ${fmt.money(atm)} is ATM cash withdrawals (NETS) — the spending behind that cash is unknown. The rest is small peer transfers and misc.</li>
    <li><b>DCS card bills are unitemised.</b> ${fmt.money(dcs)} of "Bill Payment 361542332" was originally tagged Groceries by you; it is kept in Groceries as "DCS Card (unitemised)" — the individual purchases are not in the statements.</li>
    <li><b>Two different lenses.</b> The Overview wealth curve is cash-flow only (income − spending since Jan 2020, no returns, nothing before 2020). Book1 is the opposite: it carries the whole 2010–2026 history and books returns each year. Read them together — the gap between them is investment return.</li>
    <li><b>2026 is partial</b> (1 Jan → 14 Dec, ${fmt.pct(D.meta.ytd_2026)} of the year). All 2026 bars are as-recorded; correlations and CAGR use the annualised figure, and the FIRE panel uses the last-12-months window (14 Dec 2025 → 14 Dec 2026) instead.</li>
    <li><b>Giving and tax are income-linked.</b> They are subtracted from income, not counted as spending, so no spending chart includes them; the FIRE number capitalises living expenses only — the ${fmt.pct(D.fire.giving_ratio + D.fire.tax_ratio, 1)} of gross income they take while you work is assumed to disappear when income does. If you plan to keep giving after FIRE, fold it into the "spending after FIRE ÷ living" slider.</li>
    <li><b>The FIRE target is not a flat multiple.</b> It is the present value of post-FIRE spending from the age you stop to your life horizon (default 90), so it falls as you age (52 years to fund at 38, 35 at 55). The chart stops contributions at the retirement-age slider and draws the pot down afterwards — no infinite compounding.</li>
    <li><b>HDB flat ${fmt.money(D.fire.property_hdb)}</b> (61 years of lease left) is excluded from investable net worth: it is your home, and leasehold value decays. With the panel's default S$2.1M household portfolio, total net worth including the flat would be S$2,477,500; at S$1.5M each (S$3.0M) it would be S$3,377,500.</li>`;

  // taxonomy table
  const names = Object.keys(D.categories);
  const grand = sum(names.map(n => D.categories[n].total));
  let html = `<table class="tbl"><thead><tr><th>Group 1</th><th>Group 2 (n)</th><th>7-yr total</th><th>Share</th><th>${years.map(y => String(y).slice(2)).join('</th><th>')}</th></tr></thead><tbody>`;
  names.forEach(n => {
    const c = D.categories[n];
    const kids = Object.keys(c.children);
    html += `<tr><td><b>${n}</b></td><td style="text-align:left;white-space:normal;max-width:420px;font-size:.78rem;color:#5b6b7b">${kids.join(' · ')}</td>
      <td style="text-align:right">${fmt.money(c.total)}</td><td style="text-align:right">${fmt.pct(c.total / grand, 1)}</td>
      ${c.years.map(v => `<td style="text-align:right">${v ? fmt.compact(v) : '·'}</td>`).join('')}</tr>`;
  });
  html += `</tbody></table>`;
  document.getElementById('taxonomy').innerHTML = html;
}
