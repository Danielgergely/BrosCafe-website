// Bros Cafe · admin: members (tier, free coffees, erase), wallet status, analytics settings, staff users.
// Endpoints as in the React dashboard: /admin/members, /admin/wallet/status, /admin/settings, /staff.
(() => {
  const BA = window.BA; const { T, esc, card, tile, tiles } = BA;
  const TIERS = ['base', 'bronze', 'silver', 'gold', 'diamond'];

  BA.tab('members', {
    icon: '🧑',
    async render(root) {
      let members = null; let q = ''; let sort = 'newest'; let open = null; // open = { code, paint } of the member sheet
      const SORTS = {
        newest: (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')),
        byName: (a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'hu'),
        byCoffees: (a, b) => (b.total_coffees || 0) - (a.total_coffees || 0),
      };
      const load = async () => {
        try { members = await BA.api('/admin/members'); } catch (e) { members = members || []; BA.fail(e); }
        members.forEach((m) => { m.key = BA.fold(`${m.name} ${m.email} ${m.code}`); });
        drawList(); if (open) open.paint();
      };
      const find = (code) => members.find((m) => m.code === code);
      const stampsCell = (m) => (m.reward_ready ? BA.badge(T('admin.rewardReady'), 'ad-badge--ok') : `<span class="ad-num">${esc(m.stamps)} / ${esc(m.stamps_required)}</span>`);
      const tierName = (m) => T(`loyalty.tiers.${m.tier}`);

      const drawList = () => {
        const words = BA.fold(q).split(/\s+/).filter(Boolean);
        const list = members.filter((m) => words.every((w) => m.key.includes(w))).sort(SORTS[sort]);
        root.querySelector('[data-count]').textContent = `${T('admin.membersTitle')} (${words.length ? `${list.length} / ` : ''}${members.length})`;
        root.querySelector('[data-list]').innerHTML = list.length ? `<ul class="ad-rows" data-testid="members-table">${list.map((m) => `<li><button type="button" class="ad-li ad-mem" data-member="${esc(m.code)}" data-testid="member-row-${esc(m.code)}">
            <span class="ad-li__main"><b>${esc(m.name)}</b><small>${esc(m.email)}</small></span>
            <span class="ad-mem__x ad-num ad-muted">${esc(T('x.coffeesN', { n: m.total_coffees ?? 0 }))}</span>
            <span class="ad-mem__x ad-num ad-muted">${esc(m.created_at ? BA.shortDay(m.created_at, { year: 'numeric', month: 'short', day: 'numeric' }) : '')}</span>
            <span class="ad-mem__st">${stampsCell(m)}<small>${m.free_coffees ? `<b class="ad-pos">${esc(T('x.freeN', { n: m.free_coffees }))}</b> · ` : ''}<span class="${m.tier === 'base' ? '' : 'ad-pos'}">${esc(tierName(m))}</span></small></span>
            <span class="ad-li__go">${BA.ico('go')}</span></button></li>`).join('')}</ul>` : `<p class="ad-muted">${esc(T('x.search.none'))}</p>`;
      };

      // the member sheet: everything the old table row could do (free coffees, tier, erase)
      const openMember = (code) => {
        const first = find(code); if (!first) return;
        const dlg = BA.dialog({ title: first.name, html: '<div class="ad-form" data-testid="member-dialog"></div>' });
        const body = dlg.querySelector('.ad-form');
        const paint = () => {
          const m = find(code); if (!m) { dlg.close(); return; }
          body.innerHTML = `<dl class="ad-facts"><div><dt>${esc(T('admin.email'))}</dt><dd>${esc(m.email)}</dd></div>
              <div><dt>${esc(T('x.cardCode'))}</dt><dd class="ad-mono">${esc(m.code)}</dd></div>
              <div><dt>${esc(T('x.joined'))}</dt><dd>${esc(m.created_at ? BA.shortDay(m.created_at, { year: 'numeric', month: 'long', day: 'numeric' }) : '–')}</dd></div></dl>
            ${tiles([tile(m.reward_ready ? T('admin.rewardReady') : `${m.stamps} / ${m.stamps_required}`, T('admin.table.progress'), { cls: m.reward_ready ? 'ad-tile--sm' : '' }), tile(BA.num(m.total_coffees ?? 0), T('admin.stats.coffees')), tile(BA.num(m.rewards_redeemed ?? 0), T('admin.table.rewards'))], 3)}
            <div class="ad-f"><span>${esc(T('admin.freeGrant'))}</span><div class="ad-step"><button type="button" class="ad-btn ad-btn--ghost" data-free="-1" ${m.free_coffees ? '' : 'disabled'} aria-label="${esc(T('admin.freeRemove'))}">−</button><b class="ad-num ${m.free_coffees ? 'ad-pos' : 'ad-muted'}" data-testid="free-${esc(m.code)}">${esc(m.free_coffees ?? 0)}</b><button type="button" class="ad-btn ad-btn--ghost" data-free="1" aria-label="${esc(T('admin.freeGrant'))}">+</button></div></div>
            <label class="ad-f"><span>${esc(T('admin.tier'))}</span><select data-tier><option value="">${esc(T('admin.tierAuto', { tier: tierName(m) }))}</option>${TIERS.map((t) => `<option value="${t}"${m.tier_granted && m.tier === t ? ' selected' : ''}>${esc(T(`loyalty.tiers.${t}`))}</option>`).join('')}</select></label>
            <div class="ad-cut"><button type="button" class="ad-btn ad-btn--ghost ad-btn--warn" data-erase data-testid="erase-${esc(m.code)}">${BA.ico('trash')} ${esc(T('admin.erase'))}</button><p class="ad-small">${esc(T('admin.eraseNote'))}</p></div>`;
        };
        open = { code, paint }; paint();
        dlg.addEventListener('close', () => { if (open && open.code === code) open = null; });
        body.addEventListener('click', async (e) => {
          const b = e.target.closest('button'); if (!b) return;
          const m = find(code);
          if (b.dataset.free) {
            b.disabled = true;
            try { await BA.api(`/admin/members/${m.code}/free-coffees`, { method: 'PUT', body: { delta: Number(b.dataset.free) } }); BA.toast(T('admin.freeSaved', { name: m.name })); await load(); } catch (err) { BA.fail(err); b.disabled = false; }
          } else if (b.dataset.erase != null) erase(m);
        });
        body.addEventListener('change', async (e) => {
          const s = e.target.closest('[data-tier]'); if (!s) return;
          const m = find(code);
          try { await BA.api(`/admin/members/${m.code}/tier`, { method: 'PUT', body: { tier: s.value || null } }); BA.toast(T('admin.tierSaved', { name: m.name })); await load(); } catch (err) { BA.fail(err); }
        });
      };

      const erase = (m) => {
        BA.dialog({
          title: T('admin.erase'),
          html: `<form class="ad-form" data-testid="erase-dialog"><p class="ad-p">${esc(T('admin.eraseWarning', { name: m.name }))}</p>
            <label class="ad-f"><span>${esc(T('admin.eraseTypeName'))}</span><input data-testid="erase-confirm-input" autocomplete="off" placeholder="${esc(m.name)}"></label>
            <div class="ad-row ad-row--end"><button type="button" class="ad-btn ad-btn--ghost" data-close>${esc(T('admin.eraseCancel'))}</button><button class="ad-btn ad-btn--danger" disabled data-testid="erase-confirm-btn">${esc(T('admin.erase'))}</button></div></form>`,
          mount(dlg) {
            const inp = dlg.querySelector('input'); const go = dlg.querySelector('.ad-btn--danger');
            const ok = () => inp.value.trim().toLowerCase() === (m.name || '').trim().toLowerCase();
            inp.addEventListener('input', () => { go.disabled = !ok(); });
            dlg.querySelector('form').addEventListener('submit', async (e) => {
              e.preventDefault(); if (!ok()) return; go.disabled = true;
              try {
                const d = await BA.api(`/admin/members/${m.code}`, { method: 'DELETE' });
                const gone = Object.values((d && d.removed) || {}).reduce((a, b) => a + b, 0);
                dlg.close(); BA.toast(T('admin.erased', { name: m.name, n: gone })); await load(); // the member sheet closes itself: the member is gone
              } catch (err) { BA.fail(err); go.disabled = false; }
            });
            inp.focus();
          },
        });
      };

      root.innerHTML = `<div class="ad-panel">${card('', `<h3 class="ad-card__t" data-count>${esc(T('admin.membersTitle'))}</h3>
        <div class="ad-find">${BA.searchBox(T('x.search.members'), 'members-search')}
          <div class="ad-seg" role="group" aria-label="${esc(T('x.search.sort'))}">${Object.keys(SORTS).map((s) => `<button type="button" data-sort="${s}" aria-pressed="${s === sort}">${esc(T(`x.search.${s}`))}</button>`).join('')}</div></div>
        <div data-list>${BA.loading()}</div>`)}</div>`;
      root.querySelector('[data-search]').addEventListener('input', (e) => { q = e.target.value; if (members) drawList(); });
      root.onclick = (e) => {
        const s = e.target.closest('[data-sort]');
        if (s) { sort = s.dataset.sort; root.querySelectorAll('[data-sort]').forEach((x) => x.setAttribute('aria-pressed', String(x === s))); if (members) drawList(); return; }
        const r = e.target.closest('[data-member]'); if (r) openMember(r.dataset.member);
      };
      await load();
    },
  });

  BA.tab('wallet', {
    icon: '🎫',
    render(root) {
      BA.load(root, () => BA.api('/admin/wallet/status'), (d) => {
        const list = [[d.passes_issued, 'passesIssued'], [d.google_passes_issued, 'googlePassesIssued'], [d.active_registrations, 'deviceRegistrations'], [d.generation_failures, 'generationFailures'], [d.push_failures, 'pushFailures'], [d.google_push_failures, 'googlePushFailures']];
        const bad = ['generationFailures', 'pushFailures', 'googlePushFailures'];
        const platform = (key, title, cfg) => card(title, `<p data-testid="wallet-status-${key}">${BA.badge(T(cfg && cfg.configured ? 'admin.walletLive' : 'admin.walletOff'), cfg && cfg.configured ? 'ad-badge--ok' : 'ad-badge--bad')}</p>
          ${cfg && cfg.configured ? '' : `<div class="ad-banner" style="display:block"><b>${esc(T('admin.walletMissing'))}</b><ul style="margin:8px 0 8px 20px">${((cfg && cfg.missing) || []).map((n) => `<li><code class="ad-mono">${esc(n)}</code></li>`).join('')}</ul><p class="ad-small">${esc(T('admin.walletNote'))}</p></div>`}`);
        root.innerHTML = `<div class="ad-panel" data-testid="wallet-panel">
          <div class="ad-grid2">${platform('apple', T('admin.walletTitle'), d.config)}${platform('google', T('admin.walletGoogleTitle'), d.google_config)}</div>
          ${tiles(list.map(([v, key]) => tile(BA.num(v ?? 0), T(`admin.stats.${key}`), { cls: bad.includes(key) && v > 0 ? 'is-bad' : '' })), 3)}
          ${card(T('admin.lastPassUpdate'), `<p>${d.last_update ? esc(BA.dateTime(d.last_update)) : '—'}</p>`)}</div>`;
      });
    },
  });

  const SETTINGS = ['active_days', 'inactive_days', 'new_days', 'almost_reward_stamps', 'loyal_cycles'];
  BA.tab('settings', {
    icon: '⚙',
    render(root) {
      BA.load(root, () => BA.api('/admin/settings'), (s) => {
        root.innerHTML = `<div class="ad-panel">${card(T('admin.settingsTitle'), `<form class="ad-form" data-testid="settings-form" style="max-width:520px">
          ${SETTINGS.map((f) => `<label class="ad-f"><span>${esc(T(`admin.settingsFields.${f}`))}</span><input type="number" min="1" name="${f}" data-testid="setting-${f}" value="${esc(s[f])}"></label>`).join('')}
          <div><button class="ad-btn" data-testid="settings-save-btn">${esc(T('admin.save'))}</button></div></form>`)}</div>`;
        root.querySelector('form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const body = Object.fromEntries(SETTINGS.map((f) => [f, Number(e.target.elements[f].value)]));
          try { await BA.api('/admin/settings', { method: 'PUT', body }); BA.toast(T('admin.saved')); } catch (err) { BA.fail(err); }
        });
      });
    },
  });

  BA.tab('staff', {
    icon: '🧑‍🍳',
    async render(root, ctx) {
      let users = null;
      const load = async () => { try { users = await BA.api('/staff'); } catch (e) { users = users || []; BA.fail(e); } draw(); };
      const draw = () => {
        root.innerHTML = `<div class="ad-panel"><div class="ad-row ad-row--between"><h2 class="ad-card__t" style="margin:0">${esc(T('x.staffTitle'))} (${users.length})</h2><button type="button" class="ad-btn" data-add data-testid="add-staff-btn">＋ ${esc(T('admin.addStaff'))}</button></div>
          ${card('', users.length ? `<div class="ad-tw"><table class="ad-t"><thead><tr><th>${esc(T('admin.name'))}</th><th>${esc(T('admin.email'))}</th><th>${esc(T('admin.role'))}</th></tr></thead><tbody>${users.map((u) => `<tr><td><b>${esc(u.name)}</b>${ctx.user && ctx.user.email === u.email ? ` ${BA.badge(T('x.you'), 'ad-badge--dim')}` : ''}</td><td class="ad-muted">${esc(u.email)}</td><td>${esc(T(u.role === 'admin' ? 'admin.roleAdmin' : 'admin.roleStaff'))}</td></tr>`).join('')}</tbody></table></div>` : `<p class="ad-muted">${esc(T('x.staffEmpty'))}</p>`)}</div>`;
      };
      BA.addStaff = () => {
        BA.dialog({
          title: T('admin.createStaff'),
          html: `<form class="ad-form"><label class="ad-f"><span>${esc(T('admin.name'))}</span><input name="name" required data-testid="staff-name-input"></label>
            <label class="ad-f"><span>${esc(T('admin.email'))}</span><input name="email" type="email" required data-testid="staff-email-input"></label>
            <label class="ad-f"><span>${esc(T('admin.password'))}</span><input name="password" type="password" required autocomplete="new-password" data-testid="staff-password-input"></label>
            <label class="ad-f"><span>${esc(T('admin.role'))}</span><select name="role" data-testid="staff-role-select"><option value="staff">${esc(T('admin.roleStaff'))}</option><option value="admin">${esc(T('admin.roleAdmin'))}</option></select></label>
            <button class="ad-btn" style="min-height:54px" data-testid="staff-submit-btn">${esc(T('admin.create'))}</button></form>`,
          mount(dlg) {
            dlg.querySelector('form').addEventListener('submit', async (e) => {
              e.preventDefault();
              const el = e.target.elements;
              try {
                await BA.api('/staff', { method: 'POST', body: { name: el.name.value, email: el.email.value, password: el.password.value, role: el.role.value } });
                dlg.close(); BA.toast(T('admin.staffAdded'));
                if (users) await load();
              } catch (err) { BA.fail(err); }
            });
          },
        });
      };
      root.onclick = (e) => { if (e.target.closest('[data-add]')) BA.addStaff(); };
      root.innerHTML = BA.loading();
      await load();
    },
  });
})();
