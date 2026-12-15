// Bros Cafe · admin: live sales. Today on one track (takings, usual, forecast, break-even), four figures, the hours,
// the comparison with earlier days/weeks/months, products, Instagram posts, and the past days folded away.
// Styles: admin-live.css (.lv). Endpoints: GET /admin/live-sales, PUT/DELETE /admin/live-sales/unusual/{day} and /posts/{day}.
(() => {
  const BA = window.BA; const { T, esc, ft, k, signed } = BA;
  const CPS = ['9', '12', '15'];

  // WMO weather codes, roughly: 0-1 clear, 2 partly cloudy, 3 overcast, 45-48 fog, 51-67 and 80-82 rain, 71-77 and 85-86 snow, 95+ storm.
  const wIcon = (c) => (c == null ? '' : c >= 95 ? '⛈️' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? '🌨️' : c >= 51 ? '🌧️' : c >= 45 ? '🌫️' : c === 3 ? '☁️' : c === 2 ? '⛅' : '☀️');
  const weather = (w) => (w ? `<span title="${esc(T('admin.live.weather'))}">${wIcon(w.code)} ${Math.round(w.temp)}°<span class="ad-muted"> · ${esc(w.rain_mm > 0 ? T('admin.live.rain', { mm: w.rain_mm }) : T('admin.live.dry'))}</span></span>` : '');
  const PAYDAY_DAYS = 3;
  function context(ctx, w) {
    const out = [];
    if (ctx && ctx.school_break) out.push(['🎒', T(`admin.live.schoolBreak.${ctx.school_break}`)]);
    if (ctx && ctx.days_since_payday === 0) out.push(['💰', T('admin.live.payday')]);
    else if (ctx && ctx.days_since_payday <= PAYDAY_DAYS) out.push(['💰', T('admin.live.afterPayday', { n: ctx.days_since_payday })]);
    if (w && w.sunset) out.push(['🌇', T('admin.live.sunset', { time: w.sunset })]);
    return out;
  }
  const dayName = (d) => (BA.lang === 'hu' ? d && d.name_hu : d && d.name) || (d && d.name) || '';
  const change = (pct) => (pct == null ? '' : `<span class="${pct >= 0 ? 'ad-pos' : 'ad-neg'}">${pct >= 0 ? '▲' : '▼'} ${esc(signed(pct))}</span>`);
  const pctOf = (a, b) => (b ? ((a - b) / b) * 100 : null);
  const clampPct = (v) => Math.max(0, Math.min(v * 100, 100));
  const explain = (text) => `<details class="lv-how"><summary>${esc(T('admin.live.explain'))}</summary><p class="ad-small">${text}</p></details>`;
  const head = (title, extra) => `<div class="lv-head"><h3 class="ad-card__t">${esc(title)}</h3>${extra || ''}</div>`;
  /** Previous / next with "1–7 / 30". Page 0 is the newest. The ends stay focusable (aria-disabled), so the keyboard focus never drops. */
  const pager = (key, page, size, total) => {
    if (total <= size) return '';
    const last = Math.ceil(total / size) - 1;
    const btn = (step, off, label, sign) => `<button type="button" class="lv-pg" data-pg="${key}:${step}" aria-disabled="${off ? 'true' : 'false'}" aria-label="${esc(T(label))}" title="${esc(T(label))}">${sign}</button>`;
    return `<div class="lv-pager" role="group" aria-label="${esc(T('admin.live.pages'))}">${btn(-1, page <= 0, 'admin.live.prevPage', '‹')}<span class="lv-pager__n ad-num" aria-live="polite">${page * size + 1}–${Math.min((page + 1) * size, total)} / ${total}</span>${btn(1, page >= last, 'admin.live.nextPage', '›')}</div>`;
  };
  const errCls = (p) => (p == null ? 'ad-muted' : Math.abs(p) <= 5 ? 'ad-err-ok' : Math.abs(p) <= 15 ? 'ad-err-mid' : 'ad-err-bad');

  function hourRows(s) {
    const hours = [...Object.keys(s.hours || {}), ...Object.keys(s.average_hours || {})].map(Number);
    if (!hours.length) return null;
    const rows = [];
    for (let h = Math.min(...hours); h <= Math.max(...hours); h += 1) rows.push({ h, today: (s.hours || {})[h] ?? null, usual: (s.average_hours || {})[h] ?? null });
    return rows;
  }

  /** "141,6k", "142k" when tight, "1,27M" from a million. */
  const short = (v, tight) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('hu-HU', { maximumFractionDigits: 2 })}M` : tight && v >= 1e5 ? `${Math.round(v / 1000)}k` : k(v));
  const DEFS = `<defs><pattern id="lv-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="p0" width="6" height="6"/><rect class="p1" width="3" height="6"/></pattern>
    <pattern id="lv-dots" width="6" height="6" patternUnits="userSpaceOnUse"><rect class="p2" width="6" height="6"/><circle class="p3" cx="3" cy="3" r="1.1"/></pattern></defs>`;

  /**
   * Bars with a second line under the label. items: { label, under, v, cls, rest (stacked up to), ghost (expected up to), tick, top, cur, tip, on }.
   * ref: a level across the chart. pick: the columns are buttons (data-bar), otherwise they carry a tooltip.
   */
  function barsSvg(w, { h, items, ref, yFmt, pick }) {
    const m = { t: 20, r: 4, b: items.some((i) => i.under) ? 36 : 22, l: 38 };
    const iw = w - m.l - m.r; const ih = h - m.t - m.b;
    const max = Math.max(0, ref || 0, ...items.flatMap((i) => [i.v, i.rest, i.ghost, i.tick]).filter((v) => v != null)) * 1.08 || 4;
    const p = 10 ** Math.floor(Math.log10(max / 4)); const step = [1, 2, 5, 10].map((f) => f * p).find((s) => max / s <= 4);
    const y = (v) => m.t + ih - (v / max) * ih; const band = iw / items.length; const bw = Math.min(band * 0.7, 46);
    let grid = ''; let bars = ''; let text = ''; let hits = '';
    for (let g = 0; g <= max; g += step) grid += `<line class="ad-grid" x1="${m.l}" x2="${w - m.r}" y1="${y(g)}" y2="${y(g)}"/><text class="ad-ax" x="${m.l - 6}" y="${y(g) + 4}" text-anchor="end">${esc(yFmt(g))}</text>`;
    items.forEach((it, i) => {
      const cx = m.l + band * (i + 0.5); const x = cx - bw / 2;
      const rect = (cls, v, from = 0) => (v > from ? `<rect class="ad-bar ${cls}" x="${x}" y="${y(v)}" width="${bw}" height="${y(from) - y(v)}" rx="3"/>` : '');
      bars += rect('ghost', it.ghost || 0, it.v || 0) + rect('soft', it.rest || 0, it.v || 0) + rect(it.cls || '', it.v || 0);
      if (it.tick) bars += `<line class="lv-tick" x1="${x - 3}" x2="${x + bw + 3}" y1="${y(it.tick)}" y2="${y(it.tick)}"/>`;
      const peak = Math.max(it.v || 0, it.rest || 0, it.ghost || 0, it.tick || 0);
      if (it.top) text += `<text class="lv-val${it.cur ? ' cur' : ''}" x="${cx}" y="${y(peak) - 6}" text-anchor="middle">${esc(it.top)}</text>`;
      text += `<text class="ad-ax${it.cur ? ' cur' : ''}" x="${cx}" y="${m.t + ih + 15}" text-anchor="middle">${esc(it.label)}</text>`;
      if (it.under) text += `<text class="ad-ax${it.cur ? ' cur' : ''}" x="${cx}" y="${m.t + ih + 29}" text-anchor="middle">${esc(it.under)}</text>`;
      hits += `<rect class="ad-hit${it.on ? ' on' : ''}" ${pick ? `data-bar="${i}" role="button" tabindex="0" aria-pressed="${it.on ? 'true' : 'false'}" aria-label="${esc(it.tip)}"` : `data-tip="${esc(it.tip)}"`} x="${m.l + band * i}" y="0" width="${band}" height="${h}" rx="6"/>`;
    });
    // the level goes under the figures, which carry a halo, so no label is struck through
    const level = ref ? `<line class="lv-ref" x1="${m.l}" x2="${w - m.r}" y1="${y(ref)}" y2="${y(ref)}"/>` : '';
    return `<svg class="ad-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="${pick ? 'group' : 'img'}">${DEFS}${grid}${bars}${level}${text}${hits}</svg>`;
  }

  const O = (key, vars) => T(`admin.live.orders.${key}`, vars);

  function drawHours(el, s) {
    const rows = hourRows(s); const now = BA.hourBudapest(s.updated_at); const n = (h) => (s.receipt_hours || {})[h];
    BA.chart(el, (w) => barsSvg(w, {
      h: 200, yFmt: k,
      items: rows.map((r) => ({
        label: String(r.h), cur: r.h === now, tick: r.usual, v: r.h === now ? 0 : r.today, ghost: r.h === now ? r.today : 0, cls: (r.today ?? 0) >= (r.usual ?? 0) ? '' : 'soft',
        top: n(r.h) ? String(n(r.h)) : '',
        tip: `${r.h}:00–${r.h + 1}:00\n${T('admin.live.series.today')}: ${ft(r.today ?? 0)}${n(r.h) ? ` (${O('perHour', { n: n(r.h) })})` : ''}\n${T('admin.live.series.usual')}: ${ft(r.usual ?? 0)}`,
      })),
    }));
  }

  // ---------- comparison: c = data.compare, every period cut at the same point (worker/src/services/compare.ts) ----------
  const C = (key, vars) => T(`admin.live.cmp.${key}`, vars);
  const numDay = (iso) => (BA.lang === 'hu' ? `${Number(iso.slice(5, 7))}.${Number(iso.slice(8))}.` : `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`);
  const measure = (x, metric) => (metric === 'basket' ? (x.receipts ? x.gross / x.receipts : 0) : x[metric]);
  const show = (v, metric) => (metric === 'receipts' ? C('pcs', { n: BA.num(Math.round(v)) }) : ft(v));

  function cmpModel(c, st, s) {
    const list = c[st.period]; const cur = list[list.length - 1]; const metric = st.metric;
    const full = st.full && metric !== 'basket';
    const before = list.slice(0, -1).filter((p) => !p.partial_history && (st.period === 'month' || !p.flags.length));
    const last = before.slice(-4);
    const avg = last.length ? last.reduce((a, p) => a + measure(p.slice, metric), 0) / last.length : null;
    // how much a whole period is above the slice, from the earlier ones; a day has its own forecast
    const sumOf = (key) => before.reduce((a, p) => a + p[key][metric === 'receipts' ? 'receipts' : 'gross'], 0);
    let finish = 0;
    if (full) finish = st.period === 'day' && metric === 'gross' && c.live && s.forecast ? s.forecast.value : sumOf('slice') ? (measure(cur.slice, metric) * sumOf('full')) / sumOf('slice') : 0;
    return { list, cur, metric, full, last, avg, finish, sel: st.sel ?? Math.max(list.length - 2, 0) };
  }

  const periodName = (p, period) => (period === 'day' ? BA.shortDay(p.start, { month: 'short', day: 'numeric', weekday: 'long' })
    : period === 'week' ? `${BA.shortDay(p.start, { month: 'short', day: 'numeric' })} – ${BA.shortDay(p.end, { month: 'short', day: 'numeric' })}`
      : BA.shortDay(p.start, { year: 'numeric', month: 'long' }));

  function drawCompare(el, c, st, s) {
    const m = cmpModel(c, st, s); const now = measure(m.cur.slice, m.metric);
    const fmt = (v, tight) => (m.metric === 'gross' ? short(v, tight) : BA.num(Math.round(v)));
    BA.chart(el, (w) => barsSvg(w, {
      h: 226, pick: true, ref: now, yFmt: (v) => fmt(v),
      items: m.list.map((p, i) => {
        const v = measure(p.slice, m.metric); const whole = measure(p.full, m.metric); const d = p.current || p.partial_history ? null : pctOf(now, v);
        const under = p.current ? C(c.live ? 'now' : 'latest') : p.partial_history ? C('partial') : d == null ? '' : `${d >= 0 ? '▲' : '▼'}${Math.abs(Math.round(d))}%${p.flags.length ? '⚑' : ''}`;
        const label = st.period === 'month' ? BA.shortDay(p.start, { month: 'short' }) : numDay(p.start);
        const shown = !m.full ? v : p.current ? Math.max(m.finish, v) : whole;
        return {
          label, under, v, cur: p.current, on: m.sel === i, cls: p.partial_history ? 'part' : p.current ? '' : 'prev',
          rest: m.full && !p.current ? whole : 0, ghost: m.full && p.current ? m.finish : 0,
          top: shown ? `${m.full && p.current && m.finish > v ? '≈' : ''}${fmt(shown, w / m.list.length < 60)}` : '', tip: `${periodName(p, st.period)}: ${show(v, m.metric)}${under ? `, ${under}` : ''}`,
        };
      }),
    }));
  }

  function cmpHead(c, st, s) {
    const m = cmpModel(c, st, s); const now = measure(m.cur.slice, m.metric); const prev = m.list[m.list.length - 2];
    const time = c.live ? C('until', { time: BA.clock(s.updated_at) }) : '';
    const wd = (d) => BA.shortDay(d, { weekday: 'short' });
    const monday = m.cur.start; const until = st.period === 'month' ? [C('openDays', { n: c.open_days }), time].filter(Boolean).join(', ')
      : st.period === 'week' ? `${monday === c.anchor ? wd(monday) : `${wd(monday)}–${wd(c.anchor)}`} ${time}` : time;
    const title = c.live ? C({ day: 'nowDay', week: 'nowWeek', month: 'nowMonth' }[st.period]) : periodName(m.cur, st.period);
    const vsPrev = prev && !prev.partial_history ? change(pctOf(now, measure(prev.slice, m.metric))) : '';
    const prevText = C({ day: 'prevDay', week: 'prevWeek', month: 'prevMonth' }[st.period], { day: BA.shortDay(c.anchor, { weekday: 'long' }) });
    return `<p><span class="ad-small">${esc([title, until].filter(Boolean).join(' · '))}</span><b>${esc(show(now, m.metric))}</b></p>
      <p class="lv-cmp__vs">${vsPrev ? `<span>${vsPrev} ${esc(prevText)}</span>` : ''}${m.last.length > 1 && m.avg ? `<span>${change(pctOf(now, m.avg))} ${esc(C('avg', { n: m.last.length }))}</span>` : ''}</p>`;
  }

  /** The picked column in words. */
  function cmpRead(c, st, s) {
    const m = cmpModel(c, st, s); const p = m.list[m.sel]; const v = measure(p.slice, m.metric); const now = measure(m.cur.slice, m.metric);
    const bits = [`${esc(C('same'))} <b>${esc(show(v, m.metric))}</b>`];
    if (!p.current) bits.push(esc(C('total', { v: show(measure(p.full, m.metric), m.metric) })));
    if (st.period === 'month') bits.push(esc(C('perDay', { n: p.full.days })));
    if (!p.current && !p.partial_history && v) bits.push(`${esc(C('nowVs'))} ${change(pctOf(now, v))}`);
    const names = p.flags.map((f) => `${BA.shortDay(f.date, { month: 'short', day: 'numeric' })} ${dayName(f) || T(`admin.live.dayKind.${f.kind}`)}`).join(', ');
    const note = p.partial_history ? C('partialNote') : p.flags.length ? `${C(st.period === 'month' ? 'flaggedMonth' : 'flagged')}: ${names}` : '';
    return `<b>${esc(periodName(p, st.period))}</b>: ${bits.join(' · ')}${note ? `<br><span class="ad-muted">${esc(note)}</span>` : ''}`;
  }

  function cmpLegend(st) {
    const full = st.full && st.metric !== 'basket';
    return `<span><i></i>${esc(C('legSame'))}</span>${full ? `<span><i class="soft"></i>${esc(C('legRest'))}</span><span><i class="ghost"></i>${esc(C('legGhost'))}</span>` : ''}<span><i class="dash"></i>${esc(C('legNow'))}</span><span>${esc(C('legArrow'))}</span>`;
  }

  function compareCard(c) {
    const seg = (key, label, list) => `<div class="ad-seg" role="group" aria-label="${esc(C(label))}">${list.map((v) => `<button type="button" data-${key}="${v}">${esc(C(v))}</button>`).join('')}</div>`;
    return `<section class="ad-card lv-cmp" id="lv-cmp">${head(C('title'), `<div class="lv-ctl">${seg('period', 'period', ['day', 'week', 'month'])}${seg('metric', 'metric', ['gross', 'receipts', 'basket'])}<button type="button" class="ad-btn ad-btn--ghost" data-full>${esc(C('full'))}</button></div>`)}
      <div class="lv-cmp__now" id="lv-cmp-now"></div><div id="lv-cmp-chart"></div><p class="lv-read" id="lv-cmp-read" aria-live="polite"></p>
      <div class="lv-foot"><div class="ad-legend" id="lv-cmp-legend"></div>${explain(esc(C('how')))}</div></section>`;
  }

  /** Faint trend of the break-even: the past days' closing values, then today's. */
  function beSpark(s) {
    const v = [...(s.target_days || []).filter((d) => d.date < s.date).map((d) => d.target), s.target];
    if (v.length < 2) return '';
    const lo = Math.min(...v); const hi = Math.max(...v); const W = 100; const H = 22;
    const pts = v.map((x, i) => `${((i / (v.length - 1)) * W).toFixed(1)},${(hi === lo ? H / 2 : 2 + (1 - (x - lo) / (hi - lo)) * (H - 4)).toFixed(1)}`);
    return `<svg class="lv-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(' ')}"/><circle cx="${pts[pts.length - 1].split(',')[0]}" cy="${pts[pts.length - 1].split(',')[1]}" r="2"/></svg>`;
  }

  /** Gross shares per VAT rate in whole %, or null when the till gave no split. */
  const shares = (b) => {
    const all = b ? (b['5'] || 0) + (b['18'] || 0) + (b['27'] || 0) : 0;
    if (!all) return null;
    const t27 = Math.round((b['27'] / all) * 100); const t18 = Math.round((b['18'] / all) * 100);
    return { dine: 100 - t27 - t18, t27, t18 };
  };

  /** How today's break-even is worked out: net need × gross/net ratio, where the ratio comes from, the 5/27% mix. */
  function beDetails(s) {
    const c = s.target_calc; if (!c) return;
    const r = c.receipts || { count: 0 };
    const take = Math.round(Math.min(Math.max((c.ratio - 1.05) / 0.22, 0), 1) * 100);
    const split = shares(r.by_rate);
    const src = c.source === 'today' ? T('admin.live.beSourceToday', { n: r.count })
      : T(c.source === 'usual' ? 'admin.live.beSourceUsual' : 'admin.live.beSourceDefault', { n: r.count, min: c.min_receipts, days: c.usual_days });
    const hrs = Object.keys(s.target_hours || {}).map(Number).sort((a, b) => a - b);
    const first = hrs.length ? s.target_hours[hrs[0]] : s.target;
    const moved = first !== s.target ? T('admin.live.beMoved', { first: ft(first), from: `${hrs[0]}:00`, now: ft(s.target) }) : T('admin.live.beSame');
    const rows = [...(s.target_days || []).filter((d) => d.date < s.date)].reverse().map((d) => {
      const sp = shares(d.by_rate);
      const take = sp ? `${sp.t27 + sp.t18}%` : `≈ ${Math.round(Math.min(Math.max((d.ratio - 1.05) / 0.22, 0), 1) * 100)}%`;
      return `<tr><td>${esc(BA.shortDay(d.date))}</td><td class="r ad-num">${d.ratio.toLocaleString(BA.locale, { minimumFractionDigits: 3 })}</td><td class="r ad-num">${take}</td><td class="r ad-num">${esc(ft(d.target))}</td></tr>`;
    }).join('');
    BA.dialog({
      title: T('admin.live.beTitle'),
      html: `<div class="lv-be">
        <p>${esc(T('admin.live.beFormula', { net: ft(c.net) }))}</p>
        <p class="lv-be__f ad-num">${esc(ft(c.net))} × ${c.ratio.toLocaleString(BA.locale, { minimumFractionDigits: 3 })} = <b>${esc(ft(s.target))}</b></p>
        <p class="ad-small">${esc(src)}</p>
        <p>${esc(split ? T('admin.live.beSplit', split) : T('admin.live.beMix', { dine: 100 - take, take }))}</p>
        <p class="ad-small">${esc(T('admin.live.beWhy'))}</p>
        <p><b>${esc(moved)}</b></p>
        ${rows ? `${beSpark(s)}<h3 class="ad-card__t">${esc(T('admin.live.beDays'))}</h3><table class="ad-t"><thead><tr><th>${esc(T('admin.live.beDay'))}</th><th class="r">${esc(T('admin.live.beRatio'))}</th><th class="r">${esc(T('admin.live.beTake'))}</th><th class="r">${esc(T('admin.live.breakEven'))}</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
      </div>`,
    });
  }

  /** The saved forecasts of today and how good they usually are. */
  function fcDetails(data) {
    const { checkpoints, forecast } = data.summary;
    const cps = CPS.map((cp) => { const c = (checkpoints || {})[cp];
      return `<div class="ad-cp"><small>${cp}:00</small>${c ? `<b>${k(c.value)}</b><small>${k(c.low)}–${k(c.high)}</small>${c.late ? `<small class="ad-neg">${esc(T('admin.live.late'))}</small>` : ''}` : `<small>${esc(T('admin.live.notYet'))}</small>`}</div>`; }).join('');
    const rows = CPS.map((cp) => { const a = (data.accuracy || {})[cp] || {};
      return `<tr><td>${cp}:00</td><td class="r ad-num">±${a.mean_abs_error ?? '–'}%</td><td class="r ad-num">${a.within_range ?? '–'} / ${a.days ?? '–'}</td><td class="r ad-num">±${a.last_week_abs_error ?? '–'}%</td></tr>`; }).join('');
    BA.dialog({
      title: T('admin.live.forecastTitle'),
      html: `<div class="lv-be">${forecast ? `<p>${esc(T('admin.live.forecastNow'))}: <b>≈ ${esc(ft(forecast.value))}</b> <span class="ad-muted">(${k(forecast.low)}–${k(forecast.high)})</span></p>` : ''}
        <div class="ad-cps">${cps}</div>
        <h3 class="ad-card__t">${esc(T('admin.live.scorecardTitle'))}</h3>
        <table class="ad-t"><thead><tr><th>${esc(T('admin.live.accWhen'))}</th><th class="r">${esc(T('admin.live.accError'))}</th><th class="r">${esc(T('admin.live.accIn'))}</th><th class="r">${esc(T('admin.live.accWeek'))}</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="ad-small">${esc(T('admin.live.forecastHow'))}</p></div>`,
    });
  }

  /** Today on one bar: takings, the usual by now, the forecast range and the break-even. */
  function hero(s) {
    const reached = Boolean(s.target_reached_at); const f = s.forecast;
    const scale = Math.max(s.total, s.target || 0, f ? f.high : 0, s.average_so_far || 0) * 1.04 || 1;
    const at = (v) => `${clampPct(v / scale).toFixed(1)}%`;
    // the two estimates are made differently: no arrival time when the forecast says we won't get there
    const eta = s.target_eta && (!f || f.value >= s.target) ? ` <span class="ad-muted">· ≈ ${esc(s.target_eta)}</span>` : '';
    const badge = s.record_ever || s.record_weekday ? ` <b class="ad-pos">🏆 ${esc(T(s.record_ever ? 'admin.live.recordEver' : 'admin.live.recordWeekday'))}</b>` : '';
    return `<section class="ad-card lv-hero"><div class="lv-hero__top"><div><span class="lv-kpi__l">${esc(T('admin.live.today'))}</span><b class="lv-hero__v">${esc(ft(s.total))}</b></div>
        <p>${s.diff_pct == null ? '' : `${change(s.diff_pct)} ${esc(T(`admin.live.vsBasis.${(s.day && s.day.basis) || 'weekday'}`, { n: s.compared_days }))}`}${badge}</p></div>
      <div class="lv-track" role="img" aria-label="${esc(T('admin.live.trackLabel', { total: ft(s.total), target: s.target ? ft(s.target) : '–', forecast: f ? ft(f.value) : '–' }))}">
        ${f ? `<i class="fc" style="left:${at(f.low)};width:calc(${at(f.high)} - ${at(f.low)})"></i>` : ''}<i class="fill" style="width:${at(s.total)}"></i>
        ${s.average_so_far ? `<i class="us" style="left:${at(s.average_so_far)}"></i>` : ''}
        ${s.target ? `<i class="be" style="left:${at(s.target)}"></i><span class="be" style="--x:${at(s.target)}">${esc(T('admin.live.breakEvenAt', { amount: k(s.target) }))}</span>` : ''}
        ${f ? `<i class="fv" style="left:${at(f.value)}"></i><span class="fv" style="--x:${at(f.value)}">${esc(T('admin.live.atClose', { amount: k(f.value) }))}</span>` : ''}</div>
      <div class="lv-stats">
        ${s.target ? `<button type="button" class="lv-stat" ${s.target_calc ? `data-be title="${esc(T('admin.live.beHint'))}"` : 'disabled'}><i class="be"></i><span>${reached ? `${esc(T('admin.live.breakEven'))} <b class="ad-pos">✓ ${esc(T('admin.live.reached'))}</b> <span class="ad-muted">· ${esc(s.target_reached_at)}</span>` : `${esc(T('admin.live.toBreakEven'))} <b>${esc(ft(s.target_missing))}</b>${eta}`}</span><span aria-hidden="true">›</span></button>` : ''}
        <button type="button" class="lv-stat" data-fc><i class="fc"></i><span>${esc(T('admin.live.forecastTitle'))} <b>${f ? `≈ ${esc(ft(f.value))}` : '–'}</b>${f ? ` <span class="ad-muted">· ${k(f.low)}–${k(f.high)}</span>` : ''}</span><span aria-hidden="true">›</span></button>
        ${s.average_so_far != null ? `<div class="lv-stat"><i class="us"></i><span>${esc(T('admin.live.usualNow'))} <b>${esc(ft(s.average_so_far))}</b> <span class="ad-muted">· ${esc(T('admin.live.wholeDay', { amount: k(s.average_day) }))}</span></span></div>` : ''}
      </div></section>`;
  }

  /** The four figures: basket with its trend, takeaway share, week and month with a fill strip. */
  function tiles(s, c) {
    const tile = (label, value, sub, bg, go) => { const tag = go ? 'button' : 'div';
      return `<${tag} ${go === 'orders' ? `type="button" data-orders="${esc(s.date)}" title="${esc(O('open'))}"` : go ? `type="button" data-go="${go}"` : ''} class="lv-kpi">${bg}<span class="lv-kpi__l">${esc(label)}${go ? '<span aria-hidden="true">›</span>' : ''}</span><b class="lv-kpi__v">${value}</b><span class="lv-kpi__s">${sub}</span></${tag}>`; };
    const strip = (share, cls = '', mark) => `<span class="lv-strip ${cls}" aria-hidden="true"><i style="width:${clampPct(share).toFixed(1)}%"></i>${mark == null ? '' : `<b style="left:${clampPct(mark).toFixed(1)}%"></b>`}</span>`;

    const trend = [...((c && c.baskets) || [])]; let spark = '';
    if (trend.length > 1) {
      const lo = Math.min(...trend) * 0.97; const hi = Math.max(...trend);
      const pts = trend.map((v, i) => `${((i / (trend.length - 1)) * 100).toFixed(1)} ${(28 - ((v - lo) / (hi - lo)) * 26).toFixed(1)}`).join('L');
      spark = `<svg class="lv-area" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="M${pts}L100 30L0 30Z"/><path class="l" d="M${pts}"/></svg>`;
    }
    const basket = tile(T('admin.live.basket'), s.basket ? esc(ft(s.basket)) : '–', `<b>${esc(T('admin.live.receipts', { n: s.receipts }))}</b>${s.basket && s.usual_basket ? ` · ${change(pctOf(s.basket, s.usual_basket))} <span class="ad-muted">(${esc(ft(s.usual_basket))})</span>` : ''}<br><span class="ad-muted">${esc(O('hint'))}</span>`, spark, 'orders');

    const by = s.target_calc && s.target_calc.receipts && s.target_calc.receipts.by_rate; const sp = shares(by);
    const take = sp ? tile(T('admin.live.takeShare'), `${100 - sp.dine}%`, `${esc(T('admin.live.takeSplit', { take: k((by['18'] || 0) + (by['27'] || 0)), dine: k(by['5'] || 0) }))}<br><span class="ad-muted">${esc(T('admin.live.takeWhy'))}</span>`, strip(1 - sp.dine / 100, 'take'))
      : tile(T('admin.live.takeShare'), '–', `<span class="ad-muted">${esc(T('admin.live.takeNone'))}</span>`, strip(0, 'take'));

    // before Monday's first sale the comparison still ends last week: no percentage then
    const wk = c && c.week.length > 1 && s.week.days.length && c.week[c.week.length - 1].start === s.week.days[0].date ? c.week : null;
    const prev = wk && !wk[wk.length - 2].partial_history ? wk[wk.length - 2] : null;
    const week = tile(T('admin.live.weekTitle'), esc(ft(s.week.total)), prev ? `${change(pctOf(wk[wk.length - 1].slice.gross, prev.slice.gross))} <span class="ad-muted">${esc(T('admin.live.weekSame'))}<br>${esc(T('admin.live.weekOfFull', { pct: Math.round((s.week.total / prev.full.gross) * 100) }))}</span>` : '', strip(prev ? s.week.total / prev.full.gross : 0), c ? 'week' : '');

    const m = s.month; let month = '';
    if (m && m.target) {
      const d = m.total - m.target_to_date;
      month = tile(T('admin.live.monthTitle'), esc(ft(m.total)), `${esc(T('admin.live.monthCovered', { pct: Math.round((m.total / m.target) * 100) }))}<br><span class="${d >= 0 ? 'ad-pos' : 'ad-neg'}">${d >= 0 ? '▲' : '▼'} ${esc(T(d >= 0 ? 'admin.live.ahead' : 'admin.live.behind', { amount: k(Math.abs(d)) }))}</span> <span class="ad-muted">· ${esc(T('admin.live.markHint'))}</span>`, strip(m.total / m.target, '', m.target_to_date / m.target), c ? 'month' : '');
    } else month = tile(T('admin.live.monthTitle'), m ? esc(ft(m.total)) : '–', '', strip(0), c ? 'month' : '');
    return `<div class="lv-kpis">${basket}${take}${week}${month}</div>`;
  }

  /** Every receipt of a day, read from the till when opened; ‹ › goes to the open day before or after. */
  function openOrders(first) {
    const cache = {}; const st = { date: first, filter: 'all', sort: 'time', open: null };
    const kindOf = (o) => { const take = o.by_rate['18'] + o.by_rate['27'] > 0; return take && o.by_rate['5'] > 0 ? 'mixed' : take ? 'take' : 'dine'; };
    const minutes = (o) => Math.round((new Date(o.paid_at.replace(' ', 'T')) - new Date(o.opened_at.replace(' ', 'T'))) / 60000);
    const hm = (at) => `${Number(at.slice(11, 13))}:${at.slice(14, 16)}`;
    const items = (o) => o.lines.map((l) => `${l.qty > 1 ? `${l.qty}× ` : ''}${l.name}${l.extras.length ? ` (${l.extras.map((x) => x.name).join(', ')})` : ''}`).join(', ');

    const list = (d) => {
      if (d.withheld) return `<p>${esc(O('withheld'))}</p>`;
      if (!d.orders.length) return `<p class="ad-muted">${esc(O('empty'))}</p>`;
      const all = d.orders.map((o, i) => ({ ...o, i, kind: kindOf(o) })); const split = d.takeaway_rates;
      const sum = (l, f) => l.reduce((a, o) => a + f(o), 0); const total = sum(all, (o) => o.total);
      const sorted = all.map((o) => o.total).sort((a, b) => a - b); const mid = sorted.length >> 1;
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      const of = (kind) => all.filter((o) => o.kind === kind);
      const shown = all.filter((o) => st.filter === 'all' || !split || o.kind === st.filter).sort((a, b) => (st.sort === 'time' ? b.i - a.i : b.total - a.total));
      const max = Math.max(...all.map((o) => o.total), 1);
      const fig = (label, v) => `<div><small>${esc(O(label))}</small><b>${esc(v)}</b></div>`;
      const seg = (key, label, opts) => `<div class="ad-seg" role="group" aria-label="${esc(O(label))}">${opts.map(([v, tx]) => `<button type="button" data-o-${key}="${v}" aria-pressed="${st[key] === v}">${esc(tx)}</button>`).join('')}</div>`;
      const filters = ['dine', 'take', 'mixed'].filter((x) => of(x).length).map((x) => [x, `${O(x)} ${of(x).length}`]);
      return `<div class="lv-figs">${fig('count', BA.num(all.length))}${fig('avg', ft(total / all.length))}${fig('median', ft(median))}${split ? fig('take', `${total ? Math.round((sum(all, (o) => o.by_rate['18'] + o.by_rate['27']) / total) * 100) : 0}%`) : ''}${fig('disc', ft(sum(all, (o) => o.discount)))}${fig('tips', ft(sum(all, (o) => o.tip)))}</div>
        <div class="lv-ctl">${split && filters.length > 1 ? seg('filter', 'filter', [['all', `${O('all')} ${all.length}`], ...filters]) : ''}${seg('sort', 'sort', [['time', O('byTime')], ['amount', O('byAmount')]])}</div>
        <ol class="lv-orders">${shown.map((o) => `<li><button type="button" data-o-row="${o.i}" aria-expanded="${st.open === o.i}" style="--w:${clampPct(o.total / max).toFixed(0)}%">
            <span class="ad-num">${hm(o.paid_at)}</span><span class="it">${esc(items(o))}</span><b class="ad-num">${esc(ft(o.total))}</b>
            <span class="meta">${split ? `<i class="${o.kind}">${esc(O(o.kind))}</i>` : ''}<span>${esc(O('items', { n: sum(o.lines, (l) => l.qty) }))}</span>${o.discount ? `<span>${esc(O('discount', { n: BA.num(o.discount) }))}</span>` : ''}${o.tip ? `<span>${esc(O('tip', { n: BA.num(o.tip) }))}</span>` : ''}</span></button>
          ${st.open === o.i ? `<div class="more">${o.lines.map((l) => `<p><span>${l.qty}× ${esc(l.name)}</span><span class="ad-num">${esc(ft(l.qty * l.price))}</span></p>${l.extras.map((x) => `<p class="x"><span>+ ${esc(x.name)}</span><span class="ad-num">${x.price ? `${esc(ft(l.qty * x.price))} ${esc(O('inPrice'))}` : ''}</span></p>`).join('')}`).join('')}${o.discount ? `<p><span>${esc(O('disc'))}</span><span class="ad-num">−${esc(ft(o.discount))}</span></p>` : ''}
            <p><b>${esc(O('paid', { time: o.paid_at.slice(11, 19) }))}</b><b class="ad-num">${esc(ft(o.total))}</b></p>${o.tip ? `<p class="x"><span>${esc(O('tipNote'))}</span><span class="ad-num">${esc(ft(o.tip))}</span></p>` : ''}${o.opened_at && minutes(o) > 0 ? `<p class="x"><span>${esc(O('openFor', { time: hm(o.opened_at), n: minutes(o) }))}</span></p>` : ''}</div>` : ''}</li>`).join('')}</ol>
        <p class="ad-small">${esc(O('sum', { amount: ft(sum(shown, (o) => o.total)) }))} ${esc(O('note'))}</p>`;
    };

    BA.dialog({
      title: O('title'), html: '<div class="lv lv-ord"></div>',
      mount: (dlg) => {
        const box = dlg.querySelector('.lv-ord');
        const paint = () => {
          const d = cache[st.date]; const el = document.activeElement; const was = el && box.contains(el) ? [...el.attributes].find((a) => a.name.startsWith('data-o-')) : null;
          const nav = (step, date, label, sign) => `<button type="button" class="lv-pg" data-o-nav="${step}" aria-disabled="${date ? 'false' : 'true'}" aria-label="${esc(O(label))}" title="${esc(O(label))}">${sign}</button>`;
          const name = BA.shortDay(st.date, { month: 'short', day: 'numeric', weekday: 'long' });
          box.innerHTML = `<div class="lv-ord__nav">${nav(-1, d && d.previous, 'prev', '‹')}<b>${esc(name)}</b>${nav(1, d && d.next, 'next', '›')}</div>${!d ? BA.loading() : d.error ? BA.errorBox(O('failed')) : list(d)}`;
          const back = was && box.querySelector(`[${was.name}="${was.value}"]`); if (back) back.focus({ preventScroll: true });
        };
        const load = async () => {
          const date = st.date; paint();
          if (cache[date] && !cache[date].error) return;
          delete cache[date]; paint();
          try { cache[date] = await BA.api(`/admin/live-sales/orders/${date}`); } catch (e) { cache[date] = { error: true }; }
          if (st.date === date && dlg.isConnected) paint();
        };
        box.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return; const d = cache[st.date]; const x = b.dataset;
          if (x.retry != null) { load(); return; }
          if (x.oNav) { const to = d && (x.oNav === '1' ? d.next : d.previous); if (to) { st.date = to; st.open = null; st.filter = 'all'; load(); } return; }
          if (x.oFilter) { st.filter = x.oFilter; st.open = null; } else if (x.oSort) st.sort = x.oSort;
          else if (x.oRow) st.open = st.open === Number(x.oRow) ? null : Number(x.oRow); else return;
          paint();
        });
        load();
      },
    });
  }

  function products(s) {
    if (!s.products || !s.products.length) return `<p class="ad-muted">${esc(T('admin.live.noSalesYet'))}</p>`;
    const max = Math.max(...s.products.map((p) => p.gross), 1);
    return `<ol class="lv-rows">${s.products.map((p, i) => `<li style="--w:${clampPct(p.gross / max).toFixed(0)}%"><span><span class="ad-muted">${i + 1}.</span> ${esc(p.name)}</span><span class="ad-num"><b>${esc(T('admin.live.sold', { n: p.count }))}</b> · ${s.products_estimated ? '≈ ' : ''}${esc(k(p.gross))}${s.total ? ` · ${Math.round((p.gross / s.total) * 100)}%` : ''}</span></li>`).join('')}</ol>
      ${s.products_estimated ? explain(esc(T('admin.live.productsEstimated'))) : ''}`;
  }

  /** One page of the past days: the forecast error per checkpoint, weather, and the two marks (post, unusual). */
  function days(hist, page, size) {
    const flagBtn = (attr, date, on, label, sign) => `<button type="button" class="ad-ib" data-${attr}="${esc(date)}" data-on="${on ? 1 : 0}" aria-pressed="${on ? 'true' : 'false'}" title="${esc(T(label))}" aria-label="${esc(T(label))}">${sign}</button>`;
    const max = Math.max(...hist.map((h) => h.actual || 0), 1);
    const rows = hist.slice(page * size, (page + 1) * size).map((row) => {
      const kind = (row.day && row.day.kind) || 'normal'; const name = dayName(row.day);
      const ctx = context(row.context, null).map(([i, tx]) => `<span title="${esc(tx)}">${i}</span>`).join(' ');
      const w = row.weather;
      return `<tr class="${kind === 'normal' ? '' : 'is-off'}"><td><div class="lv-day"><button type="button" class="lv-day__d" data-orders="${esc(row.date)}" title="${esc(O('open'))}">${esc(BA.shortDay(row.date))}${row.replayed ? '<span class="ad-muted">*</span>' : ''}</button>${w ? `<span class="lv-day__w" title="${esc(w.rain_mm > 0 ? T('admin.live.rain', { mm: w.rain_mm }) : T('admin.live.dry'))}">${wIcon(w.code)} ${Math.round(w.temp)}°</span>` : ''}${ctx ? `<span>${ctx}</span>` : ''}${kind !== 'normal' ? `<span class="ad-small">${esc(T(`admin.live.dayKind.${kind}`))}${name ? `: ${esc(name)}` : ''}</span>` : ''}</div></td>
        <td class="r ad-num lv-amt" style="--w:${clampPct((row.actual || 0) / max).toFixed(0)}%">${k(row.actual)}</td>
        ${CPS.map((cp) => { const c = (row.checkpoints || {})[cp]; return `<td class="cp ${errCls(c && c.error_pct)}" title="${c ? esc(`${ft(c.value)} (${ft(c.low)}–${ft(c.high)})`) : ''}">${c ? esc(signed(c.error_pct, 0)) : '–'}</td>`; }).join('')}
        <td class="lv-wx ad-small">${weather(w)}</td>
        <td class="lv-marks">${flagBtn('post', row.date, row.posted, row.posted ? 'admin.live.unmarkPost' : 'admin.live.posted', '📷')}${kind === 'normal' || kind === 'unusual' ? flagBtn('flag', row.date, kind === 'unusual', kind === 'unusual' ? 'admin.live.unmarkUnusual' : 'admin.live.markUnusual', '⚑') : ''}</td></tr>`;
    }).join('');
    return `<div class="lv-tw" style="--rows:${Math.min(size, hist.length)}"><table class="ad-t lv-t"><thead><tr><th>${esc(T('admin.live.day'))}</th><th class="r">${esc(T('admin.live.actual'))}</th>${CPS.map((c) => `<th class="r">${c}:00</th>`).join('')}<th class="lv-wx">${esc(T('admin.live.weather'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="lv-foot">${explain(`${esc(T('admin.live.replayedNote'))} ${esc(T('admin.live.notScored'))}`)}${pager('days', page, size, hist.length)}</div>`;
  }

  function posts(data, page, size) {
    const p = data.posts || { posts: [] };
    if (!p.posts.length) return `<p class="ad-muted">${esc(T('admin.live.postsEmpty'))}</p>`;
    const top = Math.max(...p.posts.map((x) => x.lift_pct || 0), 10) * 1.25;
    return `${p.average_lift_pct != null ? `<p class="lv-lift"><b>${esc(T('admin.live.averageLift', { pct: signed(p.average_lift_pct) }))}</b> <span class="ad-small">${esc(T('admin.live.averageLiftNote', { n: p.finished }))}</span></p>` : ''}
      <ol class="lv-rows">${p.posts.slice(page * size, (page + 1) * size).map((x) => `<li style="--w:${clampPct((x.lift_pct || 0) / top).toFixed(0)}%"><span title="${esc(x.note)}"><span class="ad-muted">${esc(BA.shortDay(x.date))}${x.time ? ` ${esc(x.time)}` : ''}</span> ${esc(x.note)}</span>
        <span class="ad-num" title="${x.lift_pct != null ? esc(`${ft(x.actual)} / ${ft(x.expected)}`) : esc(T('admin.live.notMeasurable'))}">${x.lift_pct == null ? `<span class="ad-small">${esc(T('admin.live.notMeasurableShort'))}</span>` : `${change(x.lift_pct)}${x.provisional ? ` <span class="ad-small">${esc(T('admin.live.provisional'))}</span>` : ''}`}</span></li>`).join('')}</ol>
      <div class="lv-foot">${explain(esc(T('admin.live.postsHow')))}${pager('posts', page, size, p.posts.length)}</div>`;
  }

  const WIDE = 900; // the tab's own width from which the side column sits beside the table
  const POSTS_PER_PAGE = 5;

  BA.tab('live', {
    icon: '⚡',
    async render(root) {
      let busy = false; let error = null; let data = null;
      let dayPage = 0; let postPage = 0; let pastOpen = false;
      const cmp = { period: 'week', metric: 'gross', full: false, sel: null };
      const wide = () => root.clientWidth >= WIDE;
      let perPage = wide() ? 10 : 7;
      const clamp = (page, size, total) => Math.max(0, Math.min(page, Math.ceil(total / size) - 1));

      /** Redraw, and put the keyboard focus back on the same control if it was inside. */
      const keep = (fn) => {
        const el = document.activeElement;
        const q = el && root.contains(el) ? ['pg', 'act', 'post', 'flag', 'period', 'metric', 'full', 'bar', 'go', 'be', 'fc', 'orders'].filter((key) => el.dataset[key] != null).map((key) => `[data-${key}="${el.dataset[key]}"]`).join('') : '';
        fn();
        const next = q && root.querySelector(q);
        if (next) next.focus({ preventScroll: true });
      };
      /** The new page comes in from the side it was asked from; a plain swap with reduced motion. */
      const slideIn = (el, dir) => {
        if (!el || !el.animate || !dir || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        el.animate([{ opacity: 0, transform: `translateX(${dir * 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      };

      const paintCompare = () => keep(() => {
        const c = data.compare; if (!c || !root.querySelector('#lv-cmp')) return;
        const s = data.summary; const box = root.querySelector('#lv-cmp-chart');
        root.querySelector('#lv-cmp-now').innerHTML = cmpHead(c, cmp, s);
        box.innerHTML = '<div></div>'; drawCompare(box.firstChild, c, cmp, s);
        root.querySelector('#lv-cmp-read').innerHTML = cmpRead(c, cmp, s);
        root.querySelector('#lv-cmp-legend').innerHTML = cmpLegend(cmp);
        ['period', 'metric'].forEach((key) => root.querySelectorAll(`[data-${key}]`).forEach((b) => b.setAttribute('aria-pressed', b.dataset[key] === cmp[key] ? 'true' : 'false')));
        const f = root.querySelector('[data-full]'); f.setAttribute('aria-pressed', cmp.full ? 'true' : 'false'); f.classList.toggle('ad-btn--on', cmp.full); f.disabled = cmp.metric === 'basket';
      });
      const paintDays = (dir) => {
        const hist = data.forecast_history || [];
        dayPage = clamp(dayPage, perPage, hist.length);
        keep(() => { root.querySelector('#lv-days').innerHTML = days(hist, dayPage, perPage); });
        slideIn(root.querySelector('#lv-days table'), dir);
      };
      const paintPosts = (dir) => {
        postPage = clamp(postPage, POSTS_PER_PAGE, ((data.posts && data.posts.posts) || []).length);
        keep(() => { root.querySelector('#lv-posts').innerHTML = posts(data, postPage, POSTS_PER_PAGE); });
        slideIn(root.querySelector('#lv-posts ol'), dir);
      };

      const draw = () => keep(() => {
        const s = data.summary;
        const postedToday = ((data.posts && data.posts.posts) || []).some((p) => p.date === s.date);
        const kind = (s.day && s.day.kind) || 'normal';
        const hasHours = hourRows(s);
        const off = busy ? 'disabled' : '';
        root.innerHTML = `<div class="ad-panel lv" data-testid="live-panel">
          <div class="lv-bar">
            <div class="ad-ctx"><span class="lv-fresh"><button type="button" class="lv-pg" data-act="refresh" ${off} aria-label="${esc(T('admin.live.refresh'))}" title="${esc(T('admin.live.refresh'))}">↻</button>${esc(T('admin.live.updated', { time: BA.clock(s.updated_at) }))}</span>${weather(s.weather)}${context(s.context, s.weather).map(([i, tx]) => `<span>${i} ${esc(tx)}</span>`).join('')}
              ${data.refresh_failed ? `<span class="ad-neg">${esc(T('admin.live.refreshFailed'))}</span>` : ''}${error ? `<span class="ad-neg">${esc(error)}</span>` : ''}</div>
            <div class="ad-row">
              <button type="button" class="ad-btn ad-btn--ghost ${postedToday ? 'ad-btn--on' : ''}" data-act="post-today" data-on="${postedToday ? 1 : 0}" ${off}>📷 ${esc(T(postedToday ? 'admin.live.posted' : 'admin.live.markPost'))}</button>
              ${kind === 'normal' ? `<button type="button" class="ad-btn ad-btn--ghost" data-act="flag-today" ${off}>⚑ ${esc(T('admin.live.markUnusual'))}</button>` : ''}
            </div></div>
          ${kind !== 'normal' ? `<div class="ad-banner"><p><b>${esc(T(`admin.live.dayKind.${kind}`))}${dayName(s.day) ? `: ${esc(dayName(s.day))}` : ''}</b> <span class="ad-muted">${esc(T(`admin.live.dayNote.${kind}`))}</span></p>${kind === 'unusual' ? `<button type="button" class="link" data-flag="${esc(s.date)}" data-on="1">${esc(T('admin.live.unmarkUnusual'))}</button>` : ''}</div>` : ''}
          ${hero(s)}${tiles(s, data.compare)}
          <div class="lv-cols">
            <div class="lv-col">
              <section class="ad-card">${head(T('admin.live.hoursTitle'), hasHours ? `<div class="ad-legend"><span><i></i>${esc(T('admin.live.series.today'))}</span><span><i class="tick"></i>${esc(T('admin.live.series.usual'))}</span></div>` : '')}
                ${hasHours ? `<div id="lv-chart"></div>${explain(`${esc(T('admin.live.hoursLegend'))} ${esc(T('x.chartHint'))}`)}` : `<p class="ad-muted">${esc(T('admin.live.noSalesYet'))}</p>`}</section>
              ${data.compare ? compareCard(data.compare) : ''}
            </div>
            <div class="lv-col lv-col--side">
              <section class="ad-card">${head(T('admin.live.productsTitle'))}${products(s)}</section>
              <section class="ad-card">${head(T('admin.live.postsTitle'))}<div id="lv-posts"></div></section>
            </div>
          </div>
          <details class="ad-card lv-past" ${pastOpen ? 'open' : ''}><summary><h3 class="ad-card__t">${esc(T('admin.live.pastTitle'))}</h3><span class="ad-small">${esc(T('admin.live.pastSub'))}</span></summary><div id="lv-days"></div></details></div>`;
        root.querySelector('.lv-past').addEventListener('toggle', (e) => { pastOpen = e.target.open; });
        if (hasHours) drawHours(root.querySelector('#lv-chart'), s);
        paintDays(0); paintPosts(0);
        paintCompare();
      });

      const load = async (fresh) => {
        busy = true; if (data) draw();
        try { data = await BA.api('/admin/live-sales', { params: { fresh: fresh ? 'true' : 'false' } }); error = null; }
        catch (e) { error = e.message; if (!data) { root.innerHTML = BA.errorBox(e.message); root.querySelector('[data-retry]').addEventListener('click', () => { root.innerHTML = BA.loading(); load(true); }); busy = false; return; } }
        busy = false; draw();
      };

      const markDay = async (date, unusual) => {
        let note = null;
        if (unusual) { note = await BA.ask({ title: T('admin.live.markUnusual'), label: T('admin.live.unusualPrompt') }); if (note == null) return; }
        busy = true; draw();
        try { if (unusual) await BA.api(`/admin/live-sales/unusual/${date}`, { method: 'PUT', body: { note } }); else await BA.api(`/admin/live-sales/unusual/${date}`, { method: 'DELETE' }); }
        catch (e) { error = e.message; }
        await load(false);
      };
      const markPost = async (date, posted) => {
        let body = null;
        if (posted) {
          const answer = await BA.ask({ title: T('admin.live.markPost'), label: T('admin.live.postPrompt'), placeholder: '14:30 …' });
          if (answer == null) return;
          const m = answer.trim().match(/^(\d{1,2}[:.]\d{2})\s*(.*)$/);
          body = m ? { time: m[1], note: m[2] } : { time: null, note: answer.trim() };
        }
        busy = true; draw();
        try { if (posted) await BA.api(`/admin/live-sales/posts/${date}`, { method: 'PUT', body }); else await BA.api(`/admin/live-sales/posts/${date}`, { method: 'DELETE' }); }
        catch (e) { error = e.message; }
        await load(false);
      };

      const turn = (b) => {
        if (b.getAttribute('aria-disabled') === 'true') return;
        const [key, step] = b.dataset.pg.split(':'); const dir = Number(step);
        if (key === 'days') { dayPage += dir; paintDays(dir); } else { postPage += dir; paintPosts(dir); }
      };
      const pickBar = (i) => { cmp.sel = Number(i); paintCompare(); };
      const setCompare = (next) => { Object.assign(cmp, next); paintCompare(); };
      // the break-even line: tap, Enter or a long press. A held tile opens on release, so the lift doesn't close the sheet.
      let hold = null; let held = false; let swallow = false;
      const tile = () => root.querySelector('[data-be]');
      const stopHold = () => { clearTimeout(hold); hold = null; held = false; const t = tile(); if (t) t.classList.remove('is-held'); };
      root.onpointerdown = (e) => {
        if (!e.target.closest('[data-be]') || !data) return;
        const x = e.clientX; const y = e.clientY;
        hold = setTimeout(() => { held = true; const t = tile(); if (t) t.classList.add('is-held'); }, 500);
        root.onpointermove = (m) => { if (hold && Math.hypot(m.clientX - x, m.clientY - y) > 10) stopHold(); };
      };
      root.onpointerup = () => { const open = held; stopHold(); if (open) { swallow = true; beDetails(data.summary); } };
      root.onpointercancel = stopHold;
      root.oncontextmenu = (e) => { if (e.target.closest('[data-be]')) e.preventDefault(); };
      root.onclick = (e) => {
        if (e.target.closest('[data-be]') && data) { if (!swallow) beDetails(data.summary); swallow = false; return; }
        const bar = e.target.closest('[data-bar]'); if (bar && data) { pickBar(bar.dataset.bar); return; }
        const b = e.target.closest('button'); if (!b || !data) return;
        if (b.dataset.pg) { turn(b); return; }
        if (b.dataset.orders) { openOrders(b.dataset.orders); return; }
        if (b.dataset.fc != null) { fcDetails(data); return; }
        if (b.dataset.period) { setCompare({ period: b.dataset.period, sel: null }); return; }
        if (b.dataset.metric) { setCompare({ metric: b.dataset.metric }); return; }
        if (b.dataset.full != null) { setCompare({ full: !cmp.full }); return; }
        if (b.dataset.go) {
          setCompare({ period: b.dataset.go, sel: null });
          root.querySelector('#lv-cmp').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
          return;
        }
        if (busy) return;
        if (b.dataset.act === 'refresh') load(true);
        else if (b.dataset.act === 'post-today') markPost(data.summary.date, b.dataset.on !== '1');
        else if (b.dataset.act === 'flag-today') markDay(data.summary.date, true);
        else if (b.dataset.post) markPost(b.dataset.post, b.dataset.on !== '1');
        else if (b.dataset.flag) markDay(b.dataset.flag, b.dataset.on !== '1');
      };
      // ← → on a pager turn the page
      root.onkeydown = (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-bar]') && data) { e.preventDefault(); pickBar(e.target.dataset.bar); return; }
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const box = e.target.closest && e.target.closest('.lv-pager'); if (!box) return;
        const b = box.querySelector(`[data-pg$=":${e.key === 'ArrowLeft' ? -1 : 1}"]`);
        if (b) { e.preventDefault(); b.focus(); turn(b); }
      };
      // ten days a page beside the side column, seven when the tab is one column
      if (window.ResizeObserver) new ResizeObserver(() => {
        const n = wide() ? 10 : 7;
        if (n === perPage || !data || !root.querySelector('#lv-days')) return;
        dayPage = Math.floor((dayPage * perPage) / n); perPage = n; paintDays(0);
      }).observe(root);

      root.innerHTML = BA.loading();
      await load(true);
    },
  });
})();
