// Shift check-in and staff alerts on /pult/ (docs/staff-notifications.md): checking in turns on push for this phone,
// and shows what came in while nobody was on shift.
(() => {
  const B = window.BROS, S = B && B.staff, t = B.t;
  const $ = (s) => document.querySelector(s);
  const box = $('#st-shift');
  if (!S || !box || new URLSearchParams(location.search).has('embed')) return; // not in the admin's scan popup
  const btn = $('#st-shift-btn'), stateEl = $('#st-shift-state'), hint = $('#st-shift-hint'), testBtn = $('#st-shift-test'), list = $('#st-alerts');
  const pushOk = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const reg = pushOk ? navigator.serviceWorker.register('/pult/sw.js', { scope: '/pult/' }).catch(() => null) : Promise.resolve(null);
  let st = null, busy = false, hasSub = false, fresh = new Set(), waiting = [], note = '';

  const fmt = (iso, opts) => new Date(iso).toLocaleString(B.lang === 'en' ? 'en-GB' : 'hu-HU', { timeZone: 'Europe/Budapest', hour: '2-digit', minute: '2-digit', ...opts });
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const keyBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

  async function subscribe() {
    const r = await reg;
    if (!r || !st.push_key || Notification.permission !== 'granted') return null;
    const opts = { userVisibleOnly: true, applicationServerKey: keyBytes(st.push_key) };
    let sub = await r.pushManager.getSubscription();
    if (!sub) {
      try { sub = await r.pushManager.subscribe(opts); }
      catch (e) { const old = await r.pushManager.getSubscription(); if (!old) throw e; await old.unsubscribe(); sub = await r.pushManager.subscribe(opts); } // the key changed
    }
    return sub.toJSON();
  }

  function why() {
    if (hasSub) return '';
    if (ios && !standalone) return t('iPhone-on csak a Főképernyőről megnyitva jön értesítés: Megosztás → „Főképernyőhöz adás”, aztán onnan nyisd meg a Bros Pultot, és lépj be ott is.');
    if (!pushOk) return t('Ez a böngésző nem tud értesítést küldeni. Az új rendelések itt, a listában látszanak.');
    if (Notification.permission === 'denied') return t('Az értesítések le vannak tiltva. Engedélyezd a telefon beállításaiban, aztán jelentkezz be újra a műszakba.');
    if (st && !st.push_key) return t('Az értesítések nincsenek beállítva ezen a szerveren.');
    return st && st.on_shift ? t('Ezen a telefonon nincs bekapcsolva az értesítés.') : '';
  }

  function render() {
    box.hidden = false;
    const on = st.on_shift, others = st.others.length ? st.others.join(', ') : '';
    stateEl.textContent = on
      ? t('Műszakban vagy, {time}-ig értesítést kapsz az új rendelésekről.', { time: fmt(st.until) }) + (others ? ' ' + t('Még műszakban: {names}', { names: others }) : '')
      : (others ? t('Most műszakban: {names}', { names: others }) : t('Most senki sincs műszakban: az új rendelések csak e-mailben mennek ki, és az első bejelentkezőnél jelennek meg.'));
    btn.textContent = t(on ? 'Műszak vége' : 'Műszakban vagyok');
    btn.className = on ? 'sb sb--quiet' : 'sb sb--main sb--xl';
    btn.disabled = busy;
    const h = note || why(); hint.textContent = h; hint.hidden = !h;
    testBtn.hidden = !(on && hasSub);

    list.textContent = '';
    if (!st.alerts.length && !waiting.length) return;
    const group = (title, items, open) => {
      list.append(el('h3', 'sh__head', title));
      items.forEach((a) => {
        const d = el('details', 'sh__alert' + (fresh.has(a.id) ? ' sh__alert--new' : '')); d.open = open;
        const s = el('summary'); s.append(el('time', 'sh__time', fmt(a.created_at, { month: 'short', day: 'numeric' })), el('span', 'sh__what', a.title)); d.append(s);
        d.append(el('p', 'sh__body', a.body));
        const go = el('a', 'link', t('Megnyitás')); go.href = a.url; d.append(go);
        list.append(d);
      });
    };
    if (waiting.length) group(t('Amíg senki nem volt műszakban ({n})', { n: waiting.length }), waiting, true);
    const rest = st.alerts.filter((a) => !fresh.has(a.id));
    if (rest.length) group(t('Értesítések, utolsó 48 óra'), rest, false);
  }

  async function load() {
    try { st = await S.api('/staff/shift'); } catch (e) { return; }
    const r = await reg; hasSub = !!(r && (await r.pushManager.getSubscription().catch(() => null)));
    render();
  }

  btn.addEventListener('click', async () => {
    if (busy || !st) return;
    busy = true; note = ''; render();
    try {
      if (st.on_shift) { st = await S.api('/staff/shift', { method: 'POST', body: { on: false } }); fresh.clear(); waiting = []; }
      else {
        // asked first, inside the tap: iOS only shows the permission prompt for a direct user action
        if (pushOk && st.push_key && Notification.permission === 'default') await Notification.requestPermission();
        let subscription = null;
        if (pushOk) try { subscription = await subscribe(); } catch (e) { note = t('Az értesítést nem sikerült bekapcsolni ezen a telefonon.'); }
        hasSub = !!subscription;
        st = await S.api('/staff/shift', { method: 'POST', body: { on: true, subscription } });
        waiting = st.waiting; fresh = new Set(waiting.map((a) => a.id));
      }
    } catch (e) { note = e.message; }
    busy = false; render();
  });

  testBtn.addEventListener('click', async () => {
    testBtn.disabled = true;
    try { const r = await S.api('/staff/push-test', { method: 'POST' }); note = r.sent ? t('Elküldtük, pár másodpercen belül meg kell jelennie.') : t('Nem ment ki értesítés: lépj ki a műszakból, és jelentkezz be újra.'); }
    catch (e) { note = e.message; }
    testBtn.disabled = false; render();
  });

  if (pushOk) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'staff-alert') load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  load();
})();
