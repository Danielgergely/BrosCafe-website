// Bros Cafe · admin: messages to the loyalty cards (GET/POST /admin/messages). Hungarian is what most guests read; English is optional.
(() => {
  const BA = window.BA; const { T, esc, card } = BA;
  const L = (hu, en) => (BA.lang === 'en' ? en : hu);
  const TIERS = ['base', 'bronze', 'silver', 'gold', 'diamond'];
  const DAY = 86400000;
  const since = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / DAY : Infinity);
  const seen = (m) => since(m.last_visit || m.created_at);

  // [gaps] must be filled in before sending
  const IDEAS = [
    { id: 'xmas', name: L('Karácsony + pecsét', 'Christmas + stamp'), gift: true, hu: 'Boldog karácsonyt kíván a Bros Cafe csapata! Egy kis ajándék tőlünk: 1 ingyen pecsét.', en: 'Merry Christmas from the Bros Cafe team! Here is a little gift from us: 1 free stamp.' },
    { id: 'double', name: L('Dupla pecsét ma', 'Double stamps today'), double: true, hu: 'Ma minden kávé dupla pecsétet ér! Várunk a Bros Caféban.', en: 'Double stamps on every coffee today! See you at Bros Cafe.' },
    { id: 'second', name: L('Holnap a második a miénk', 'Second one on us tomorrow'), hu: 'Holnap a második kávét mi álljuk. Hozz magaddal valakit!', en: 'Tomorrow the second coffee is on us. Bring someone along!' },
    { id: 'away', name: L('Rég láttunk', 'We miss you'), group: 'away', hu: 'Rég láttunk! Ugorj be a héten, a kávéd mellé egy sütit is kapsz tőlünk.', en: "It's been a while! Drop in this week and get a pastry with your coffee, on us." },
    { id: 'almost', name: L('Már csak egy pecsét', 'One stamp to go'), group: 'almost', hu: 'Már csak egy pecsét, és ingyen kávét iszol!', en: 'Just one more stamp and your next coffee is free!' },
    { id: 'free', name: L('Vár az ingyen kávéd', 'Free coffee waiting'), group: 'free', hu: 'Vár rád egy ingyen kávé. Gyere érte, amikor erre jársz!', en: 'You have a free coffee waiting. Come and get it when you are nearby!' },
    { id: 'happy', name: L('Délutáni süti', 'Afternoon pastry'), hu: 'Ma 15 és 17 óra között minden süti féláron a kávéd mellé.', en: 'Today from 3 to 5 pm: every pastry at half price with your coffee.' },
    { id: 'new', name: L('Újdonság', 'Something new'), hu: 'Új a pultban: [mi az?]. Gyere, kóstold meg!', en: 'New at the counter: [what is it?]. Come and try it!' },
    { id: 'closed', name: L('Zárva leszünk', 'We are closed'), hu: '[Melyik nap] zárva leszünk. [Mikor] újra várunk!', en: 'We are closed on [day]. See you again on [day]!' },
  ];
  const GROUPS = [
    { id: 'all', name: L('Mindenki', 'Everyone'), is: () => true },
    { id: 'regular', name: L('Mostanában járt itt', 'Here lately'), is: (m, s) => since(m.last_visit) < s.days, days: [7, 14, 30], day: 14 },
    { id: 'away', name: L('Rég nem járt itt', 'Not seen in a while'), is: (m, s) => seen(m) >= s.days, days: [14, 30, 60, 90], day: 30 },
    { id: 'almost', name: L('Egy pecsét hiányzik', 'One stamp to go'), is: (m) => m.stamps_left === 1 },
    { id: 'free', name: L('Ingyen kávé vár rá', 'Free coffee waiting'), is: (m) => m.free_coffee },
    { id: 'new', name: L('Új vendég', 'New guest'), is: (m) => since(m.created_at) < 14 },
    { id: 'pick', name: L('Én választok', 'I choose'), is: (m, s) => s.picked.has(m.code) },
  ];

  BA.tab('messages', {
    icon: '💬',
    render(root) { BA.load(root, () => BA.api('/admin/messages'), (d) => page(root, d)); },
  });

  function page(root, data) {
    const s = { group: 'all', days: 30, tiers: new Set(), picked: new Set(), q: '', idea: null, sending: false };
    let members = data.members;
    members.forEach((m) => { m.key = BA.fold(`${m.name} ${m.email} ${m.code}`); });
    const group = () => GROUPS.find((g) => g.id === s.group);
    const canGet = (m) => gift.checked || (m.agreed && m.wallet);
    const matching = () => members.filter((m) => group().is(m, s) && (s.group === 'pick' || !s.tiers.size || s.tiers.has(m.tier)));
    const $ = (q) => root.querySelector(q);

    root.innerHTML = `<div class="ad-panel msg" data-testid="messages-panel">
      <div data-double></div>
      ${data.wallets_on ? '' : `<div class="ad-banner">${esc(L('A pénztárca-kártyák itt nincsenek bekapcsolva, ezért üzenet sem megy ki.', 'Wallet cards are not switched on here, so no message goes out.'))}</div>`}
      <div class="msg__cols"><div class="ad-panel">
        ${card(L('Mit írjunk?', 'What do we say?'), `
          <div class="msg__chips" role="group" aria-label="${esc(L('Ötletek', 'Ideas'))}">${IDEAS.map((i) => `<button type="button" class="msg__idea" data-idea="${i.id}" aria-pressed="false">${esc(i.name)}</button>`).join('')}</div>
          <label class="ad-f"><span>${esc(L('Üzenet magyarul', 'Message in Hungarian'))}</span><textarea data-hu rows="3" maxlength="${data.max_length}" lang="hu" data-testid="message-hu"></textarea></label>
          <p class="ad-small msg__len" data-len></p>
          <details class="msg__en"><summary>${esc(L('Angolul is (nem kötelező)', 'Also in English (optional)'))}</summary>
            <label class="ad-f"><span class="ad-sr">${esc(L('Üzenet angolul', 'Message in English'))}</span><textarea data-en rows="3" maxlength="${data.max_length}" lang="en" data-testid="message-en"></textarea></label>
            <p class="ad-small" data-ennote></p></details>
          <label class="ad-chip msg__double"><input type="checkbox" data-dbl data-testid="message-double"> ${esc(L('Ma minden kávé 2 pecsét, minden kártyán', 'Every coffee gives 2 stamps today, on every card'))}</label>
          <label class="ad-chip msg__double"><input type="checkbox" data-gift data-testid="message-gift"> ${esc(L('Ajándék pecsét: +1 minden címzettnek', 'Gift stamp: +1 for everyone it goes to'))}</label>
          <p class="ad-small" data-giftnote hidden>${esc(L('Azok is megkapják, akik nem kértek üzenetet, mert a kártyájuk változik. Ajánlatot ezért ne írj mellé.', 'This also goes to guests who did not ask for messages, because their card changes. So leave offers out of the text.'))}</p>`)}
        ${card(L('Kinek?', 'To whom?'), `
          <div class="msg__chips" role="group" data-groups></div>
          <div data-days></div>
          <div class="msg__chips" role="group" aria-label="${esc(L('Szint', 'Level'))}" data-tiers></div>
          <div data-pick hidden></div>`)}
      </div>
      <div class="msg__side">
        <div class="msg__phone" aria-hidden="true"><p class="msg__time">${esc(new Date().toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }))}</p>
          <div class="msg__note"><img src="/shared/img/mark-olive.png" alt=""><div><b>Bros Cafe</b><p data-preview></p></div></div></div>
        <div class="ad-card"><p class="msg__n" data-count aria-live="polite"></p><p class="ad-small" data-why></p>
          <details class="msg__who" data-who><summary>${esc(L('Kik ők?', 'Who are they?'))}</summary><p class="ad-small" data-names></p></details>
          <button type="button" class="ad-btn msg__send" data-send data-testid="message-send"></button>
          <div data-progress></div></div>
      </div></div>
      ${card(L('Elküldött üzenetek', 'Sent messages'), '<div data-history></div>')}</div>`;

    const hu = $('[data-hu]'), en = $('[data-en]'), dbl = $('[data-dbl]'), gift = $('[data-gift]');

    const drawDouble = () => {
      $('[data-double]').innerHTML = data.double_today ? `<div class="ad-banner"><span><b>${esc(L('Ma dupla pecsét jár.', 'Double stamps today.'))}</b> ${esc(L('Éjfélkor magától kikapcsol.', 'It switches itself off at midnight.'))}</span><button type="button" class="ad-btn ad-btn--ghost" data-double-off>${esc(L('Kikapcsolom', 'Switch off'))}</button></div>` : '';
    };
    const chip = (attr, id, name, on, n) => `<button type="button" class="msg__chip" ${attr}="${id}" aria-pressed="${on}">${esc(name)}${n == null ? '' : `<small>${n}</small>`}</button>`;
    const drawWho = () => {
      const g = group();
      $('[data-groups]').innerHTML = GROUPS.map((x) => chip('data-group', x.id, x.name, x.id === s.group, x.id === 'pick' ? (s.picked.size || null) : members.filter((m) => canGet(m) && x.is(m, x.id === s.group ? s : { days: x.day })).length)).join('');
      $('[data-days]').innerHTML = g.days ? `<div class="ad-seg" role="group">${g.days.map((n) => `<button type="button" data-day="${n}" aria-pressed="${n === s.days}">${esc(g.id === 'away' ? L(`${n}+ napja`, `${n}+ days`) : L(`${n} napon belül`, `within ${n} days`))}</button>`).join('')}</div>` : '';
      $('[data-tiers]').innerHTML = s.group === 'pick' ? '' : TIERS.map((t) => chip('data-tier', t, T(`loyalty.tiers.${t}`), s.tiers.has(t))).join('');
    };
    const drawPick = () => {
      const box = $('[data-pick]'); box.hidden = s.group !== 'pick'; if (box.hidden) return;
      if (!box.firstChild) box.innerHTML = `${BA.searchBox(T('x.search.members'), 'messages-search')}<ul class="ad-rows msg__list" data-list></ul>`;
      const words = BA.fold(s.q).split(/\s+/).filter(Boolean);
      const list = members.filter((m) => words.every((w) => m.key.includes(w))).sort((a, b) => canGet(b) - canGet(a) || a.name.localeCompare(b.name, 'hu')).slice(0, 60);
      $('[data-list]').innerHTML = list.map((m) => `<li><label class="msg__row${canGet(m) ? '' : ' is-off'}"><input type="checkbox" data-code="${esc(m.code)}"${s.picked.has(m.code) ? ' checked' : ''}${canGet(m) ? '' : ' disabled'}><span><b>${esc(m.name)}</b><small>${esc(m.email)}</small></span>${canGet(m) ? '' : `<em>${esc(m.agreed ? L('nincs kártya a telefonján', 'no card on the phone') : L('nem kért üzenetet', 'did not ask for messages'))}</em>`}</label></li>`).join('') || `<li class="ad-muted">${esc(T('x.search.none'))}</li>`;
    };
    const problem = () => {
      const texts = [hu.value, en.value];
      if (!hu.value.trim()) return L('Írj egy üzenetet', 'Write a message');
      if (texts.some((t) => /[[\]]/.test(t))) return L('Töltsd ki a [ ] részt', 'Fill in the [ ] part');
      if (!matching().filter(canGet).length) return L('Nincs kinek küldeni', 'Nobody to send to');
      return null;
    };
    const drawSum = () => {
      const all = matching(), to = all.filter(canGet), no = gift.checked ? 0 : all.filter((m) => !m.agreed).length, noCard = gift.checked ? all.filter((m) => !m.wallet).length : all.length - to.length - no, eng = to.filter((m) => m.lang === 'en').length;
      $('[data-count]').innerHTML = `<b>${to.length}</b> ${esc(L('vendég kapja meg', to.length === 1 ? 'guest gets it' : 'guests get it'))}`;
      $('[data-why]').textContent = [no && L(`${no} nem kért üzenetet`, `${no} did not ask for messages`), noCard && (gift.checked ? L(`${noCard} telefonján nincs kártya: ők csak a pecsétet kapják`, `${noCard} without a card on the phone: they get the stamp only`) : L(`${noCard} telefonján nincs kártya`, `${noCard} without a card on the phone`))].filter(Boolean).join(' · ');
      $('[data-giftnote]').hidden = !gift.checked;
      $('[data-who]').hidden = !to.length;
      $('[data-names]').textContent = to.slice(0, 100).map((m) => m.name).join(', ') + (to.length > 100 ? ` +${to.length - 100}` : '');
      $('[data-ennote]').textContent = L(`${eng} címzett olvas angolul. Ha ez üres, ők is magyarul kapják.`, `${eng} of them read English. Left empty, they get the Hungarian text.`);
      $('[data-len]').textContent = `${hu.value.length} / ${data.max_length}`;
      $('[data-preview]').textContent = hu.value.trim() || L('Itt látod, hogyan jelenik meg.', 'This is how it will look.');
      const why = problem(), b = $('[data-send]');
      b.disabled = !!why || s.sending; b.textContent = why || L(`Küldés ${to.length} vendégnek`, `Send to ${to.length} ${to.length === 1 ? 'guest' : 'guests'}`);
    };
    const drawHistory = () => {
      $('[data-history]').innerHTML = data.history.length ? `<ul class="ad-rows">${data.history.map((h) => `<li class="msg__old"><p>${esc(h.hu)}</p><small>${esc(BA.dateTime(h.created_at))} · ${esc(h.audience)} · ${h.gift ? `${esc(L(`${h.gifted} ajándék pecsét`, `${h.gifted} gift stamps`))} · ` : ''}${esc(L(`${h.sent} megkapta`, `${h.sent} got it`))}${h.waiting ? ` · ${esc(L(`${h.waiting} még vár`, `${h.waiting} waiting`))}` : ''}${h.missed ? ` · ${esc(L(`${h.missed} telefonra nem ment ki`, `${h.missed} without a notification`))}` : ''}</small></li>`).join('')}</ul>` : `<p class="ad-muted">${esc(L('Még nem küldtél üzenetet.', 'No messages yet.'))}</p>`;
    };
    const draw = () => { drawWho(); drawPick(); drawSum(); };

    const useIdea = (i) => {
      s.idea = i; hu.value = i.hu; en.value = i.en; dbl.checked = !!i.double; gift.checked = !!i.gift;
      s.group = i.group || 'all'; s.days = group().day || 30; s.tiers.clear();
      root.querySelectorAll('[data-idea]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.idea === i.id)));
      draw();
      const gap = /\[[^\]]*\]/.exec(i.hu);
      if (gap) { hu.focus(); hu.setSelectionRange(gap.index, gap.index + gap[0].length); }
    };

    async function send() {
      const to = matching().filter(canGet), names = [...s.tiers].map((t) => T(`loyalty.tiers.${t}`));
      const g = group(), label = [g.name + (g.days ? ` (${s.days} ${L('nap', 'days')})` : ''), s.group === 'pick' ? '' : names.join(', ')].filter(Boolean).join(' · ');
      const ok = await BA.confirm({
        title: L(`Küldjük ${to.length} vendégnek?`, `Send to ${to.length} ${to.length === 1 ? 'guest' : 'guests'}?`),
        text: `„${hu.value.trim()}”${dbl.checked ? ` ${L('Ma minden kávé 2 pecsétet ad, minden kártyán.', 'Every coffee gives 2 stamps today, on every card.')}` : ''}${gift.checked ? ` ${L('Mindenki kap egy pecsétet is.', 'Everyone also gets a stamp.')}` : ''} ${L('Az üzenetet utána nem lehet visszavonni.', 'It cannot be taken back.')}`,
        ok: L('Küldés', 'Send'),
      });
      if (!ok || s.sending) return;
      s.sending = true; drawSum();
      const bar = $('[data-progress]');
      try {
        let m = await BA.api('/admin/messages', { method: 'POST', body: { hu: hu.value, en: en.value, audience: label, codes: to.map((x) => x.code), double: dbl.checked, gift: gift.checked } });
        const total = m.waiting;
        if (dbl.checked) { data.double_today = true; drawDouble(); }
        while (m.waiting > 0) {
          bar.innerHTML = BA.progress((total - m.waiting) / total);
          const before = m.waiting;
          m = await BA.api(`/admin/messages/${m.id}/send`, { method: 'POST' });
          if (m.waiting === before) break; // another run holds the rest; the cron finishes it
        }
        data.history = [m, ...data.history.filter((h) => h.id !== m.id)];
        hu.value = ''; en.value = ''; dbl.checked = false; gift.checked = false; s.idea = null;
        root.querySelectorAll('[data-idea]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        BA.toast(m.gift ? L(`Kész: ${m.gifted} pecsét, ${m.sent} értesítés.`, `Done: ${m.gifted} stamps, ${m.sent} notifications.`) : L(`Kész: ${m.sent} vendég megkapta.`, `Done: ${m.sent} got it.`));
      } catch (e) { BA.fail(e); } finally { s.sending = false; bar.innerHTML = ''; if (root.isConnected) { drawHistory(); draw(); } }
    }

    root.oninput = (e) => {
      const t = e.target;
      if (t === hu && s.idea && en.value === s.idea.en && hu.value !== s.idea.hu) en.value = ''; // the ready-made English no longer says the same
      if (t.matches('[data-search]')) { s.q = t.value; drawPick(); return; }
      if (t === gift) { draw(); return; }
      if (t.dataset.code) { if (t.checked) s.picked.add(t.dataset.code); else s.picked.delete(t.dataset.code); drawWho(); }
      drawSum();
    };
    root.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.idea) useIdea(IDEAS.find((i) => i.id === d.idea));
      else if (d.group) { s.group = d.group; s.days = group().day || 30; draw(); $(`[data-group="${d.group}"]`).focus(); }
      else if (d.day) { s.days = Number(d.day); draw(); $(`[data-day="${d.day}"]`).focus(); }
      else if (d.tier) { if (s.tiers.has(d.tier)) s.tiers.delete(d.tier); else s.tiers.add(d.tier); draw(); $(`[data-tier="${d.tier}"]`).focus(); }
      else if (d.send != null) send();
      else if (d.doubleOff != null) {
        b.disabled = true;
        try { data.double_today = (await BA.api('/admin/double-stamps', { method: 'PUT', body: { on: false } })).double_today; } catch (err) { BA.fail(err); }
        drawDouble();
      }
    };
    drawDouble(); drawHistory(); draw();
  }
})();
