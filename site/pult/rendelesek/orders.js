// Bros Cafe — the counter's Delivery orders (/pult/rendelesek/): today's (or tomorrow's) orders by time, refreshed every
// 15 s, a beep and a highlight for each new one, one big button for the next step. Same API as admin/delivery/.
(() => {
  const B = window.BROS, S = B.staff, t = B.t, esc = B.shell.esc;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const list = $('#or-list'), wait = $('#or-wait'), errEl = $('#or-err'), foot = $('#or-foot'), toast = $('#or-toast');
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  const NEXT = { new: 'Elkezdem készíteni', making: 'Elindultam vele', out: 'Kézbesítve' };
  const NEXT_PICKUP = { new: 'Elkezdem készíteni', making: 'Kész, átveheti', out: 'Átvette' };
  const AFTER = { new: 'making', making: 'out', out: 'delivered' };
  const ST = { requested: 'Kérés', new: 'Új', making: 'Készül', out: 'Úton', delivered: 'Kész', cancelled: 'Lemondva' };
  const ST_PICKUP = { ...ST, out: 'Átvehető', delivered: 'Átvette' };
  const POLL_MS = 15000;

  let version = null, dayOffset = 0, data = null, seen = null, was = new Map(), fresh = new Set(), busy = false, timer = 0;

  // ---------- sound (shares the scanner's on/off) ----------
  let soundOn = store('bros_staff_sound') !== '0', actx = null;
  const soundBtn = $('#or-sound'), unlock = $('#or-unlock');
  const paintSound = () => { soundBtn.setAttribute('aria-pressed', soundOn); soundBtn.textContent = t(soundOn ? 'Hang: be' : 'Hang: ki'); };
  function audio() {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* no audio */ }
    unlock.hidden = !soundOn || !actx || actx.state === 'running';
  }
  function ding() {
    if (navigator.vibrate) try { navigator.vibrate([120, 80, 120]); } catch (e) { /* */ }
    if (!soundOn || !actx || actx.state !== 'running') return;
    [[988, 0], [1319, .16], [988, .32], [1319, .48]].forEach(([f, at]) => {
      const o = actx.createOscillator(), g = actx.createGain(), s = actx.currentTime + at;
      o.type = 'sine'; o.frequency.value = f; g.gain.value = .0001; o.connect(g); g.connect(actx.destination);
      g.gain.exponentialRampToValueAtTime(.25, s + .01); g.gain.exponentialRampToValueAtTime(.0001, s + .14);
      o.start(s); o.stop(s + .16);
    });
  }
  soundBtn.addEventListener('click', () => { soundOn = !soundOn; store('bros_staff_sound', soundOn ? '1' : '0'); paintSound(); audio(); if (soundOn) ding(); });
  $('button', unlock).addEventListener('click', () => { audio(); ding(); });
  document.addEventListener('pointerdown', audio, { once: true }); // browsers allow sound only after a tap
  paintSound();

  // the tablet on the counter keeps its screen on while this page is open
  let lock = null;
  const awake = async () => { try { if ('wakeLock' in navigator && !document.hidden) lock = await navigator.wakeLock.request('screen'); } catch (e) { /* not allowed */ } };

  // ---------- helpers ----------
  const budapest = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(d); // YYYY-MM-DD
  const dateFor = (off) => budapest(new Date(Date.now() + off * 86400e3));
  const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString('hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit' }) : '');
  const hm = (s) => (s ? s.replace(/^0/, '') : '');
  let toastTimer = 0;
  function say(text, kind = 'ok', undo) {
    clearTimeout(toastTimer);
    toast.className = `st__toast st__toast--${kind}`;
    toast.innerHTML = `<span>${esc(text)}</span>${undo ? `<button type="button" class="or-undo">${t('Visszavonás')}</button>` : ''}<button type="button" class="st__x" aria-label="${t('Bezárás')}">✕</button>`;
    $('.st__x', toast).addEventListener('click', () => { toast.hidden = true; });
    if (undo) $('.or-undo', toast).addEventListener('click', () => { toast.hidden = true; undo(); });
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, undo ? 8000 : 5000);
  }

  // ---------- data ----------
  async function load() {
    clearTimeout(timer);
    const date = dateFor(dayOffset);
    try {
      const d = await S.api(`/delivery/admin/board?date=${date}`);
      if (dateFor(dayOffset) !== date) return; // the day was switched meanwhile
      if (d.version && version && d.version !== version) { location.reload(); return; } // a new deploy: load the new page
      version = d.version || version;
      const orders = d.slots.flatMap((s) => s.orders);
      if (dayOffset === 0) {
        const ids = new Set(orders.map((o) => o.id));
        if (seen) {
          const added = orders.filter((o) => !seen.has(o.id) && o.status !== 'cancelled');
          const gone = orders.filter((o) => o.status === 'cancelled' && was.has(o.id) && was.get(o.id) !== 'cancelled');
          added.forEach((o) => fresh.add(o.id)); gone.forEach((o) => fresh.delete(o.id));
          if (gone.length) { ding(); say(t('LEMONDVA: {ids}. Ne készítsétek el.', { ids: gone.map((o) => o.id).join(', ') }), 'err'); }
          else if (added.length) { ding(); say(added.length === 1 ? t('Új rendelés: {id}', { id: added[0].id }) : t('{n} új rendelés', { n: added.length })); }
        }
        seen = ids; was = new Map(orders.map((o) => [o.id, o.status]));
      }
      data = d; errEl.hidden = true;
      render();
    } catch (e) {
      errEl.textContent = e.message; errEl.hidden = false;
    }
    wait.hidden = true;
    foot.textContent = t('Frissítve: {time} · 15 másodpercenként frissül', { time: clock(new Date().toISOString()) });
    timer = setTimeout(() => { if (!document.hidden) load(); }, POLL_MS);
  }

  // ---------- view ----------
  function card(o, slot) {
    const pick = o.pickup, open = o.status !== 'delivered', st = (pick ? ST_PICKUP : ST)[o.status] || o.status;
    const when = o.slot_id === 'rush' ? (o.eta_at ? t('Kb. {time}', { time: clock(o.eta_at) }) : t('Azonnal')) : hm(slot.time);
    const type = pick ? t('Elvitel') : o.type === 'group' ? t('Csoportos') : t('Kiszállítás');
    const phone = o.phone ? `<a class="or-tel" href="tel:${esc(o.phone.replace(/[^\d+]/g, ''))}">${esc(o.phone)}</a>` : '';
    const where = pick ? '' : `<p class="or-addr">${esc(o.address)}</p>`;
    let action = '';
    if (o.status === 'requested') {
      action = `<p class="or-ask">${t('Válaszolj {time}-ig', { time: clock(o.answer_by) })}</p>
        <div class="or-btns">${[10, 20, 30].map((m) => `<button class="sb sb--main" type="button" data-answer="${m}">${t('Elfogadom: {m} perc', { m })}</button>`).join('')}
        <button class="sb sb--quiet" type="button" data-answer="no">${t('Elutasítom')}</button></div>`;
    } else if (AFTER[o.status]) {
      action = `<button class="sb sb--main sb--xl" type="button" data-next="${AFTER[o.status]}">${t((pick ? NEXT_PICKUP : NEXT)[o.status])}</button>`;
    }
    const off = o.status === 'cancelled';
    return `<article class="or-card${fresh.has(o.id) ? ' is-new' : ''}${open && !off ? '' : ' is-done'}${off ? ' is-cancelled' : ''}" data-id="${esc(o.id)}" data-status="${esc(o.status)}">
      ${off ? `<p class="or-cancel">${t('LEMONDVA · ne készítsétek el, a vendég visszakapta a pénzét')}</p>` : ''}
      <header class="or-head">
        <span class="or-when">${esc(when)}</span>
        <span class="or-type${pick ? ' or-type--pick' : ''}">${esc(type)}</span>
        <span class="or-st" data-st="${esc(o.status)}">${esc(st)}</span>
        ${fresh.has(o.id) ? `<span class="or-new">${t('Most jött')}</span>` : ''}
        <span class="or-id">${esc(o.id)}</span>
      </header>
      <p class="or-place"><b>${esc(o.company)}</b>${o.company !== o.name ? ` · ${esc(o.name)}` : ''} ${phone}</p>
      ${where}
      ${o.note ? `<p class="or-note">${esc(o.note)}</p>` : ''}
      <ol class="or-cups">${o.cups.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
      <p class="or-count">${t('{n} ital', { n: o.drinks })}</p>
      ${action}
    </article>`;
  }

  function render() {
    const slots = data.slots.filter((s) => s.orders.length);
    const isOpen = (o) => o.status !== 'delivered';
    const live = (o) => o.status !== 'cancelled';
    const open = [], done = [];
    // asap requests and rush orders first, then the slots by time
    const ordered = [...slots.filter((s) => s.id === 'rush'), ...slots.filter((s) => s.id !== 'rush').sort((a, b) => (a.time || '').localeCompare(b.time || ''))];
    ordered.forEach((s) => {
      const rows = s.orders.filter(isOpen).sort((a, b) => (a.status === 'requested' ? -1 : 0) - (b.status === 'requested' ? -1 : 0));
      // cancelled orders stay in their slot, last, so whoever started one sees it
      rows.sort((a, b) => !live(a) - !live(b));
      const act = rows.filter(live);
      if (rows.length) open.push(`<section class="or-slot"><h2 class="or-slot__head">${s.id === 'rush' ? t('Azonnali') : esc(hm(s.time))} <small>${t('{n} rendelés · {d} ital', { n: act.length, d: act.reduce((n, o) => n + o.drinks, 0) })}</small></h2>${rows.map((o) => card(o, s)).join('')}</section>`);
      s.orders.filter((o) => !isOpen(o)).forEach((o) => done.push(card(o, s)));
    });
    const day = dayOffset ? t('Holnapra') : t('Mára');
    list.innerHTML = (open.length ? open.join('') : `<p class="or-empty">${t('{day} nincs több elkészítendő rendelés.', { day })}</p>`) +
      (done.length ? `<details class="or-done"><summary>${t('Kész ({n})', { n: done.length })}</summary>${done.join('')}</details>` : '');
    const n = data.slots.reduce((k, s) => k + s.orders.filter((o) => o.status === 'new' || o.status === 'requested').length, 0);
    document.title = `${dayOffset === 0 && n ? `(${n}) ` : ''}${t('Rendelések')} · Bros Cafe`;
  }

  // ---------- actions ----------
  list.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-next], [data-answer]');
    if (!b || busy) return;
    const art = b.closest('.or-card'), id = art.dataset.id, before = art.dataset.status;
    busy = true; b.disabled = true; fresh.delete(id);
    try {
      if (b.dataset.next) {
        await S.api(`/delivery/admin/orders/${encodeURIComponent(id)}/status`, { method: 'PUT', body: { status: b.dataset.next } });
        say(`${id}: ${t((art.querySelector('.or-type--pick') ? ST_PICKUP : ST)[b.dataset.next])}`, 'ok', async () => {
          try { await S.api(`/delivery/admin/orders/${encodeURIComponent(id)}/status`, { method: 'PUT', body: { status: before } }); } catch (err) { say(err.message, 'err'); }
          load();
        });
      } else {
        const no = b.dataset.answer === 'no';
        if (no && !confirm(t('Biztosan elutasítod? A vendég kártyáján nem terhelünk semmit.'))) { busy = false; b.disabled = false; return; }
        await S.api(`/delivery/admin/orders/${encodeURIComponent(id)}/answer`, { method: 'POST', body: no ? { accept: false } : { minutes: Number(b.dataset.answer) } });
        say(no ? t('{id}: elutasítva', { id }) : t('{id}: elfogadva', { id }));
      }
    } catch (err) { say(err.message, 'err'); }
    busy = false;
    load();
  });

  $('#or-refresh').addEventListener('click', () => location.reload());

  $$('[data-day]').forEach((b) => b.addEventListener('click', () => {
    dayOffset = Number(b.dataset.day);
    $$('[data-day]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    wait.hidden = false; list.innerHTML = ''; load();
  }));

  // a push for a new order refreshes at once; so does coming back to the tab
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'staff-alert') load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); awake(); } });

  (async () => {
    try { const user = await S.guard(); $('#or-who').textContent = user.name || user.email; }
    catch (e) { wait.hidden = true; errEl.textContent = e.message; errEl.hidden = false; return; }
    audio(); awake(); load();
  })();
})();
