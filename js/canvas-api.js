/* ══════════════════════════════════════════════════════════════════════
   canvas-api.js — Canvas LMS REST API integration (owner: W2)

   Works in three modes:

   • Cloud proxy (GitHub Pages + Supabase Edge Function "calendar-proxy"):
     Linking + sync go through Cloud.functionURL('calendar-proxy').
     The token travels from the browser to the proxy function, which makes
     the server-to-server Canvas API call — no CORS issues. Works on static
     hosting. Token is kept in this browser's localStorage.

   • Local proxy (localhost with python3 serve.py): linking + sync go
     through /__pf/canvas/link (POST) and /__pf/canvas (GET). The token is
     validated and stored server-side; the browser never keeps it.

   • Direct mode (fallback): the token is validated directly against
     Canvas's /api/v1/users/self and kept in localStorage; Canvas is then
     called directly (CORS). Canvas often blocks this — use a proxy.

   Public API:
     probe()                 → 'cloud' | 'local' | 'direct' | 'none'
     linked(host)            → bool
     currentHost()           → the linked Canvas host (Store.settings.canvasDomain)
     link(host, token)       → {host, user}
     unlink(host)            → {}
     sync()                  → {courses, assignments, tasks, events}
     renderCard(el)          → renders the Settings › Calendar & Accounts card
   ══════════════════════════════════════════════════════════════════════ */

const CanvasAPI = (() => {
  'use strict';

  const LOCAL_PROXY = '/__pf/canvas';
  const LOCAL_LINK = '/__pf/canvas/link';
  const HEALTH = '/__pf/health';
  const K_KEY = 'purefocus.canvas.key';   // token (localStorage only)

  let mode = null;           // 'cloud' | 'local' | 'direct' | 'none' (set by probe())
  let proxyURL = null;       // cloud proxy URL or LOCAL_PROXY
  let hosts = [];            // linked Canvas hosts (local proxy mode, from /__pf/health)
  let cardEl = null;         // settings card slot element (for re-render)

  // ── proxy detection (cloud → local → direct) ──────────────────────
  // Re-checks every call so a newly deployed Edge Function is picked up.
  // Cloud.capabilities() caches its own ping result (24h positive / 1min negative),
  // so re-probing is cheap.
  async function probe() {
    if (typeof fetch === 'undefined') { mode = 'none'; return mode; }

    // 1. Cloud proxy (Supabase Edge Function "calendar-proxy") — works on GitHub Pages
    if (typeof Cloud !== 'undefined' && typeof Cloud.functionURL === 'function' && typeof Cloud.capabilities === 'function') {
      try {
        const caps = await Cloud.capabilities();
        if (caps && caps.calendarProxy) {
          const url = Cloud.functionURL('calendar-proxy');
          if (url) { proxyURL = url; mode = 'cloud'; return mode; }
        }
      } catch (_) { /* cloud not configured or not signed in yet */ }
    }

    // 2. Local proxy (serve.py on localhost) — testing only
    try {
      const r = await fetch(HEALTH, { headers: { 'X-PF-Proxy': '1' }, cache: 'no-store' });
      if (r.ok) {
        try {
          const j = await r.json();
          hosts = Array.isArray(j.canvasHosts) ? j.canvasHosts.slice() : [];
        } catch (_) { hosts = []; }
        proxyURL = LOCAL_PROXY;
        mode = 'local';
        return mode;
      }
    } catch (_) { /* static host / server down */ }

    // 3. Direct mode — Canvas may block CORS
    mode = 'direct';
    return mode;
  }

  function currentHost() { return String(Store.settings().canvasDomain || '').toLowerCase(); }
  function linked(host) {
    host = String(host || '').toLowerCase();
    if (!host) return false;
    if (mode === 'local') return hosts.includes(host);
    return host === currentHost() && !!directKey();
  }

  // ── token helpers (localStorage only, all modes) ───────────────────
  function directKey() { try { return localStorage.getItem(K_KEY) || ''; } catch (_) { return ''; } }
  function directSetKey(token) { try { localStorage.setItem(K_KEY, token); } catch (_) {} }
  function directRemoveKey() { try { localStorage.removeItem(K_KEY); } catch (_) {} }

  // ── refresh the local proxy's linked-host list ────────────────────
  async function refreshHosts() {
    if (mode !== 'local') return;
    try {
      const r = await fetch(HEALTH, { headers: { 'X-PF-Proxy': '1' }, cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        hosts = Array.isArray(j.canvasHosts) ? j.canvasHosts.slice() : hosts;
      }
    } catch (_) { /* keep the previous list */ }
  }

  // ── direct fetch to Canvas API (CORS, fallback only) ──────────────
  async function directFetch(path, query = {}) {
    const host = currentHost();
    const key = directKey();
    if (!host || !key) throw new Error('Canvas not linked.');
    const url = new URL(`https://${host}${path}`);
    Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, String(v)));
    const all = [];
    let next = url.toString();
    let pages = 0;
    while (next && pages < 10) {
      let r;
      try {
        r = await fetch(next, {
          headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
          mode: 'cors',
        });
      } catch (err) {
        throw new Error('canvas_cors');
      }
      if (r.status === 401 || r.status === 403) throw new Error('canvas_unauthorized');
      if (!r.ok) throw new Error(`Canvas ${r.status}`);
      const data = await r.json();
      if (Array.isArray(data)) all.push(...data);
      else { all.push(data); break; }
      const m = (r.headers.get('Link') || '').match(/<([^>]+)>;\s*rel="next"/);
      next = m ? m[1] : null;
      pages += 1;
    }
    return all;
  }

  // ── cloud proxy fetch (POST to Edge Function) ─────────────────────
  async function cloudFetch(path, query = {}) {
    const host = currentHost();
    const key = directKey();
    if (!host || !key) throw new Error('Canvas not linked.');
    if (!proxyURL) throw new Error('Canvas proxy not available.');
    const r = await fetch(`${proxyURL}/fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ host, token: key, path, query }),
    });
    if (r.status === 401 || r.status === 403) throw new Error('canvas_unauthorized');
    if (!r.ok) throw new Error(`Canvas proxy ${r.status}`);
    return r.json();
  }

  // ── local proxy fetch (GET /__pf/canvas) ──────────────────────────
  async function localFetch(host, path, query = {}) {
    const qs = new URLSearchParams({ host, path, ...query });
    const r = await fetch(`${LOCAL_PROXY}?${qs}`, { headers: { 'X-PF-Proxy': '1' }, cache: 'no-store' });
    if (r.status === 401) throw new Error('canvas_unauthorized');
    if (!r.ok) throw new Error(`Canvas request failed (HTTP ${r.status})`);
    return r.json();
  }

  const canvasGet = (host, path, query) => {
    if (mode === 'cloud') return cloudFetch(path, query);
    if (mode === 'local') return localFetch(host, path, query);
    return directFetch(path, query);
  };

  // ── link / unlink ─────────────────────────────────────────────────
  async function link(host, token) {
    await probe();
    host = String(host || '').trim().toLowerCase();
    token = String(token || '').trim();
    if (!host || !token) throw new Error('Enter your Canvas address and access token.');

    if (mode === 'cloud') {
      if (!proxyURL) throw new Error('Canvas proxy not available.');
      const r = await fetch(`${proxyURL}/link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host, token }),
      });
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error(j.error || j.message || `Canvas link failed (HTTP ${r.status})`);
      directSetKey(token);
      Store.setSetting('canvasDomain', host);
      if (cardEl) renderCardUISync(cardEl);
      return { host, user: j.user || {} };
    }

    if (mode === 'local') {
      const r = await fetch(LOCAL_LINK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-PF-Proxy': '1' },
        body: JSON.stringify({ host, token }),
      });
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error(j.error || j.message || `Canvas link failed (HTTP ${r.status})`);
      await refreshHosts();
      Store.setSetting('canvasDomain', host);
      if (cardEl) renderCardUISync(cardEl);
      return { host, user: j.user || {} };
    }

    // Direct mode: validate token against Canvas directly, store in localStorage.
    const url = new URL(`https://${host}/api/v1/users/self`);
    let r;
    try {
      r = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        mode: 'cors',
      });
    } catch (err) {
      throw new Error('canvas_cors');
    }
    if (r.status === 401 || r.status === 403) throw new Error('canvas_unauthorized');
    if (!r.ok) throw new Error(`Canvas ${r.status}`);
    let user = {};
    try { user = await r.json(); } catch (_) {}
    if (!user || typeof user !== 'object') user = {};

    directSetKey(token);
    Store.setSetting('canvasDomain', host);
    if (cardEl) renderCardUISync(cardEl);
    return { host, user };
  }

  async function unlink(host) {
    host = String(host || '').trim().toLowerCase();
    if (mode === 'cloud') {
      if (!proxyURL) throw new Error('Canvas proxy not available.');
      const r = await fetch(`${proxyURL}/link?host=${encodeURIComponent(host)}`, {
        method: 'DELETE',
      });
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error(j.error || j.message || 'Unlink failed');
      directRemoveKey();
      if (currentHost() === host) Store.setSetting('canvasDomain', '');
      if (cardEl) renderCardUISync(cardEl);
      return j;
    }
    if (mode === 'local') {
      const r = await fetch(`${LOCAL_LINK}?host=${encodeURIComponent(host)}`, {
        method: 'DELETE', headers: { 'X-PF-Proxy': '1' },
      });
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error(j.error || j.message || 'Unlink failed');
      await refreshHosts();
      if (currentHost() === host) Store.setSetting('canvasDomain', '');
      if (cardEl) renderCardUISync(cardEl);
      return j;
    }
    directRemoveKey();
    if (currentHost() === host) Store.setSetting('canvasDomain', '');
    if (cardEl) renderCardUISync(cardEl);
    return {};
  }

  // ── helpers ─────────────────────────────────────────────────────
  function courseKey(h, id) { return `canvas:${h}:${id}`; }
  function feedID(h) { return `canvas:api:${h}`; }

  function classifyKind(title) {
    const t = String(title || '').toLowerCase();
    if (/\b(midterm|final exam|exam|test)\b/.test(t)) return 'exam';
    if (/\bquiz\b/.test(t)) return 'quiz';
    if (/\b(discussion|reply|respond|post)\b/.test(t)) return 'discussion';
    return 'assignment';
  }

  function dayOf(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return null;
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  function escapeHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  // ── settings card UI (uses existing app CSS classes) ──────────────
  function renderCardUISync(el) {
    el.textContent = '';
    el.className = 'settings-card-slot';
    const host = currentHost();
    const isCloud = mode === 'cloud';
    const isLocal = mode === 'local';
    const isProxy = isCloud || isLocal;
    const isLinked = linked(host);

    // Card container — matches existing settings-card styling
    const card = document.createElement('div');
    card.className = 'settings-card';
    el.appendChild(card);

    // Header
    const header = document.createElement('div');
    header.className = 'card-header';
    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = 'Canvas (LMS)';
    header.appendChild(title);
    card.appendChild(header);

    // Lead text
    const lead = document.createElement('p');
    lead.className = 'muted-note';
    lead.style.margin = '0 0 10px 0';
    lead.style.fontSize = '13px';
    lead.style.color = 'var(--text-secondary)';
    lead.textContent = 'Link your Canvas school to bring in courses, assignments and calendar events. Assignments land on Today’s Tasks; events land on the Calendar under their course.';
    card.appendChild(lead);

    // Body
    const body = document.createElement('div');
    body.className = 'settings-rows';
    card.appendChild(body);

    if (isLinked) {
      const userP = document.createElement('p');
      userP.className = 'muted-note';
      userP.style.margin = '0';
      userP.style.fontSize = '13px';
      userP.textContent = `Connected to ${escapeHtml(host)}.`;
      body.appendChild(userP);

      const actions = document.createElement('div');
      actions.className = 'data-actions';
      actions.style.marginTop = '8px';

      const syncBtn = document.createElement('button');
      syncBtn.className = 'btn btn-primary';
      syncBtn.type = 'button';
      syncBtn.textContent = 'Sync Canvas now';
      syncBtn.addEventListener('click', async () => {
        syncBtn.disabled = true;
        syncBtn.textContent = 'Syncing…';
        try {
          const res = await sync();
          const out = card.querySelector('.pf-canvas-result');
          if (out) out.textContent =
            `Synced: ${res.courses} courses · ${res.assignments} assignments → ${res.tasks} tasks · ${res.events} calendar events`;
          App.toast('Canvas synced', 'success');
          if (typeof CalendarView !== 'undefined' && typeof CalendarView.render === 'function') CalendarView.render();
          if (typeof Tasks !== 'undefined' && typeof Tasks.render === 'function') Tasks.render();
        } catch (err) {
          App.toast(err.message || 'Canvas sync failed');
        } finally {
          syncBtn.disabled = false;
          syncBtn.textContent = 'Sync Canvas now';
        }
      });
      actions.appendChild(syncBtn);

      const unBtn = document.createElement('button');
      unBtn.className = 'btn btn-sm btn-quiet-danger';
      unBtn.type = 'button';
      unBtn.textContent = 'Unlink Canvas';
      unBtn.addEventListener('click', () => unlink(host));
      actions.appendChild(unBtn);

      body.appendChild(actions);

      const result = document.createElement('p');
      result.className = 'muted-note pf-canvas-result';
      result.style.margin = '8px 0 0 0';
      result.style.fontSize = '12.5px';
      body.appendChild(result);
    } else {
      const hint = document.createElement('p');
      hint.className = 'muted-note';
      hint.style.margin = '0 0 10px 0';
      hint.style.fontSize = '12.5px';
      hint.textContent = isCloud
        ? 'Get your token: Canvas › Account › Settings › New Access Token. The proxy function calls Canvas server-side; your browser keeps the token in localStorage.'
        : isLocal
        ? 'Get your token: Canvas › Account › Settings › New Access Token. It is validated and stored by the local server (python3 serve.py); your browser never keeps it.'
        : 'No proxy available, so the token is kept in this browser. Canvas may block direct calls (CORS). Deploy the calendar-proxy Edge Function or run python3 serve.py locally.';
      body.appendChild(hint);

      const form = document.createElement('form');
      form.className = 'pf-canvas-link';
      form.autocomplete = 'off';
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '10px';

      const hostField = document.createElement('div');
      hostField.className = 'field';
      const hostLabel = document.createElement('span');
      hostLabel.className = 'field-label';
      hostLabel.textContent = 'Canvas address';
      const hostInput = document.createElement('input');
      hostInput.className = 'text-input';
      hostInput.name = 'host';
      hostInput.type = 'text';
      hostInput.placeholder = 'school.instructure.com';
      hostInput.maxLength = 120;
      hostField.appendChild(hostLabel);
      hostField.appendChild(hostInput);
      form.appendChild(hostField);

      const tokenField = document.createElement('div');
      tokenField.className = 'field';
      const tokenLabel = document.createElement('span');
      tokenLabel.className = 'field-label';
      tokenLabel.textContent = 'Access token';
      const tokenInput = document.createElement('input');
      tokenInput.className = 'text-input';
      tokenInput.name = 'token';
      tokenInput.type = 'password';
      tokenInput.placeholder = 'Access token';
      tokenInput.maxLength = 200;
      tokenField.appendChild(tokenLabel);
      tokenField.appendChild(tokenInput);
      form.appendChild(tokenField);

      const btnWrap = document.createElement('div');
      btnWrap.className = 'data-actions';
      const submitBtn = document.createElement('button');
      submitBtn.className = 'btn btn-primary';
      submitBtn.type = 'submit';
      submitBtn.textContent = 'Link Canvas';
      btnWrap.appendChild(submitBtn);
      form.appendChild(btnWrap);

      const err = document.createElement('p');
      err.className = 'pf-canvas-error error-msg';
      err.style.margin = '0';
      err.style.fontSize = '12.5px';
      err.style.color = '#e66767';
      err.hidden = true;
      form.appendChild(err);

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        err.hidden = true;
        const h = String(hostInput.value || '').trim();
        const t = String(tokenInput.value || '').trim();
        if (!h || !t) { err.textContent = 'Fill in both fields.'; err.hidden = false; return; }
        submitBtn.disabled = true;
        submitBtn.textContent = 'Linking…';
        try {
          await link(h, t);
          App.toast(`Linked Canvas (${h})`, 'success');
        } catch (err_) {
          let msg = err_.message || 'Could not link Canvas.';
          if (err_.message === 'canvas_cors') msg = 'Canvas blocked this browser from calling its API. Deploy the calendar-proxy Edge Function or run python3 serve.py locally.';
          if (err_.message === 'canvas_unauthorized') msg = 'That Canvas token was rejected. Generate a new one in Canvas › Account › Settings.';
          err.textContent = msg;
          err.hidden = false;
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Link Canvas';
        }
      });
      body.appendChild(form);
    }
  }

  function renderCardUI(el) {
    cardEl = el;
    renderCardUISync(el);
    probe().then(() => renderCardUISync(el));
  }

  // ── sync ────────────────────────────────────────────────────────
  async function sync() {
    await probe();
    const host = currentHost();
    if (!host) throw new Error('No Canvas address in Settings.');
    if (!linked(host)) throw new Error('Canvas not linked. Add your access token first.');

    // 1. Courses → Store courses (courseKeys: canvas:<host>:<id>)
    let coursesRaw;
    try { coursesRaw = await canvasGet(host, '/api/v1/courses', { per_page: '100' }); } catch (e) { throw new Error('Failed to fetch Canvas courses.'); }
    const courses = Array.isArray(coursesRaw) ? coursesRaw : [coursesRaw];
    const courseMap = new Map();
    Store.bulk(() => {
      for (const c of courses) {
        if (!c || c.id == null) continue;
        const key = courseKey(host, c.id);
        Store.upsertCourse({
          id: key,
          name: String(c.name || '').trim() || `Course ${c.id}`,
          code: String(c.course_code || c.name || '').trim().slice(0, 24) || null,
          term: c.term && c.term.name ? String(c.term.name) : null,
          colorHex: c.course_color ? '#' + String(c.course_color) : null,
          courseKeys: [key],
          sources: ['canvas'],
        });
        courseMap.set(c.id, { id: key, name: c.name, course_color: c.course_color });
      }
    });

    // 2. Assignments per course → cache → promote to Today's Tasks
    const feed = Feeds.upsertFeed({
      id: feedID(host),
      source: 'ics',
      name: `Canvas · ${host}`,
      provider: 'canvas',
      groupKey: 'school',
      itemRole: 'events',
      colorHex: Feeds.nextColor(),
      canvasHost: host,
      hasURL: false,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    });

    const allAsg = [];
    for (const [cid, course] of courseMap) {
      try {
        const raw = await canvasGet(host, `/api/v1/courses/${cid}/assignments`, { per_page: '100' });
        const asgs = Array.isArray(raw) ? raw : [raw];
        for (const a of asgs) {
          if (!a || a.id == null) continue;
          const due = a.due_at ? new Date(a.due_at) : null;
          allAsg.push({
            id: `canvas:${host}:a${a.id}`,
            source: 'canvas',
            feedID: feedID(host),
            course: course ? course.name : null,
            courseKey: courseKey(host, cid),
            title: String(a.name || '').slice(0, 120),
            due: a.due_at || null,
            dueDay: dayOf(a.due_at),
            dueMinutes: due ? due.getUTCHours() * 60 + due.getUTCMinutes() : null,
            points: a.points_possible == null ? null : Number(a.points_possible),
            url: a.html_url || null,
            kind: classifyKind(a.name),
            submitted: a.submitted_at != null ? true : null,
            description: null,
          });
        }
      } catch (e) {
        console.warn(`Canvas: assignments for course ${cid} skipped`, e);
      }
    }
    Assignments.replaceFeed(feedID(host), allAsg, { full: true });
    const actions = Assignments.refreshPromotions();

    // 3. Upcoming events → calendar feed, assigned to courses
    let eventsRaw = [];
    try {
      eventsRaw = await canvasGet(host, '/api/v1/users/self/upcoming_events', { per_page: '100' });
    } catch (e) {
      console.warn('Canvas: upcoming_events skipped', e);
    }
    const events = Array.isArray(eventsRaw) ? eventsRaw : [];
    const evRecords = events.map((e) => {
      if (!e) return null;
      const m = e.context_code && /^course_(\d+)$/.exec(String(e.context_code));
      const cid = m ? +m[1] : null;
      const course = cid ? courseMap.get(cid) : null;
      const start = e.start_at || e.start_date;
      const end = e.end_at || e.end_date;
      return {
        id: `canvas:${host}:e${e.id}`,
        title: String(e.title || 'Untitled event').slice(0, 200),
        start: start || null,
        end: end || null,
        allDay: !!e.all_day,
        course: course ? course.name : null,
        courseID: course ? course.id : null,
        colorHex: course && course.colorHex ? course.colorHex : null,
        htmlLink: e.html_url || null,
        notes: e.description ? String(e.description).slice(0, 6000) : null,
        location: e.location_name || null,
        updatedAt: new Date().toISOString(),
      };
    }).filter(Boolean);
    Feeds.replaceEvents(feedID(host), evRecords);
    if (typeof CalendarView !== 'undefined' && typeof CalendarView.render === 'function') CalendarView.render();

    return {
      host,
      courses: courses.length,
      assignments: allAsg.length,
      tasks: actions.length,
      events: evRecords.length,
    };
  }

  probe();

  return {
    probe, linked, currentHost, link, unlink, sync,
    courseKey, feedID,
    renderCard: (el) => { cardEl = el; renderCardUI(el); },
  };
})();

/* Register the Canvas card in Settings › Calendar & Accounts (order 50). */
try {
  if (typeof Settings !== 'undefined' && typeof Settings.registerCard === 'function') {
    Settings.registerCard('calendar', { id: 'canvas', order: 50, render: CanvasAPI.renderCard });
  }
} catch (err) { console.error('CanvasAPI: settings card registration failed', err); }
