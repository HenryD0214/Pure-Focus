/* ══════════════════════════════════════════════════════════════════════
   canvas-api.js — Canvas LMS REST API integration (owner: W2)

   Works in three modes (probe() picks the first available):

   • Local proxy (python3 serve.py): linking + sync go through
     /__pf/canvas/link (POST) and /__pf/canvas (GET). The token is
     validated and stored server-side in .pf-local/canvas.json; the
     browser never keeps it. Preferred whenever the local helper answers.

   • Cloud proxy (static hosting + Supabase Edge Function "calendar-proxy"):
     Linking + sync go through Cloud.functionURL('calendar-proxy'). The
     function calls Canvas server-to-server — no CORS issues. The token is
     kept in this browser's localStorage.

   • Direct mode (fallback): the token is validated directly against
     Canvas's /api/v1/users/self and kept in localStorage; Canvas is then
     called directly (CORS). Canvas often blocks this — use a proxy.

   Public API:
     probe()                 → 'cloud' | 'local' | 'direct' | 'none'
     linked(host)            → bool
     currentHost()           → the linked Canvas host (Store.settings.canvasDomain)
     link(host, token)       → {host, user}
     unlink(host)            → {}
     sync()                  → {host, courses, assignments, tasks, events}
     courseKey(host, id)     → 'canvas:<host>:c<id>'
     feedID(host)            → 'canvas:api:<host>'
     renderCard(el)          → renders the Settings › Calendar & Accounts card
   ══════════════════════════════════════════════════════════════════════ */

const CanvasAPI = (() => {
  'use strict';

  const LOCAL_PROXY = '/__pf/canvas';
  const LOCAL_LINK = '/__pf/canvas/link';
  const HEALTH = '/__pf/health';
  const LOCAL_PORTS = [8765];                    // serve.py default port
  const K_KEY = 'purefocus.canvas.key';          // token (localStorage, cloud/direct modes only)
  const K_PROXY = 'purefocus.canvas.proxyURL';   // optional cloud proxy URL override
  const HOST_PLACEHOLDER = 'your-school.instructure.com';

  let mode = null;           // 'cloud' | 'local' | 'direct' | 'none' (set by probe())
  let proxyURL = null;       // cloud proxy URL or local proxy URL
  let localBase = '';        // origin of the local serve.py helper ('' = same origin)
  let manualProxyURL = null; // user-entered Edge Function URL (localStorage)
  let hosts = [];            // linked Canvas hosts (local proxy mode, from /__pf/health)
  let cardEl = null;         // settings card slot element (for re-render)
  let lastSyncResult = null; // the latest sync summary, for the past-course panel
  let pastOpen = false;      // whether past course data is being shown
  const syncSummary = (res) => `Synced ${res.courses} course${res.courses === 1 ? '' : 's'} · ${res.assignments} assignment${res.assignments === 1 ? '' : 's'} · ${res.tasks} new task${res.tasks === 1 ? '' : 's'} · ${res.events} event${res.events === 1 ? '' : 's'}.`;

  // ── small helpers ─────────────────────────────────────────────────
  function normalizeHost(raw) {
    let h = String(raw || '').trim().toLowerCase();
    h = h.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].replace(/\.+$/, '');
    return h;
  }

  function directKey() { try { return localStorage.getItem(K_KEY) || ''; } catch (_) { return ''; } }
  function directSetKey(token) { try { localStorage.setItem(K_KEY, token); } catch (_) {} }
  function directRemoveKey() { try { localStorage.removeItem(K_KEY); } catch (_) {} }

  function hexColor(v) {
    const s = String(v || '').trim();
    if (!s) return null;
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    if (/^#[0-9a-f]{3}$/i.test(s)) return '#' + s.slice(1).split('').map((c) => c + c).join('');
    if (/^[0-9a-f]{6}$/i.test(s)) return '#' + s;
    return null;
  }

  function plainText(html) {
    const s = String(html || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ').trim();
    return s.slice(0, 2000) || null;
  }

  function dayOf(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return null;
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  function localDayOf(d) {
    if (!(d instanceof Date) || !Number.isFinite(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function addDaysKey(day, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
    if (!m) return null;
    const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
    return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
  }

  function localMidnightISO(day) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }

  /* Sync the account's whole course history. Past terms are useful (and Canvas still exposes
     their assignments and events), so nothing is filtered by term dates here. */
  function isAvailableCourse(c) {
    if (!c || c.id == null) return false;
    if (!String(c.name || '').trim()) return false;
    return String(c.workflow_state || '').toLowerCase() !== 'deleted';
  }

  function courseEndsAt(c) {
    const term = c && c.term && typeof c.term === 'object' ? c.term : {};
    const raw = (c && c.end_at) || term.end_at || null;
    const ms = raw ? Date.parse(raw) : NaN;
    return Number.isFinite(ms) ? ms : null;
  }
  function isPastCourse(c, now = Date.now()) {
    const end = courseEndsAt(c);
    return end != null && end < now;
  }

  function submissionSubmitted(sub) {
    if (!sub || typeof sub !== 'object') return null;
    if (sub.submitted_at) return true;
    const ws = String(sub.workflow_state || '').toLowerCase();
    if (ws === 'submitted' || ws === 'graded' || ws === 'pending_review' || ws === 'complete') return true;
    if (ws === 'unsubmitted') return false;
    return null;
  }

  function classifyKind(title) {
    const t = String(title || '').toLowerCase();
    if (/\b(midterm|final exam|exam|test)\b/.test(t)) return 'exam';
    if (/\bquiz\b/.test(t)) return 'quiz';
    if (/\b(discussion|reply|respond|post)\b/.test(t)) return 'discussion';
    return 'assignment';
  }

  function friendlyError(err) {
    const m = (err && err.message) || '';
    if (m === 'canvas_cors') return 'Canvas blocked this browser from calling its API. Start the local helper with “python3 serve.py” and keep it running. If your browser asks to allow local network access for purefocus.me, click Allow — then reload. Or deploy the calendar-proxy function.';
    if (m === 'canvas_unauthorized') return 'Canvas rejected that token. Generate a new one in Canvas › Account › Settings.';
    if (m === 'canvas_not_linked') return 'Link Canvas first.';
    if (m === 'canvas_offline') return 'The local Canvas helper isn’t responding. Start “python3 serve.py” and keep it running, then reload.';
    if (m === 'canvas_proxy_unreachable') return 'Couldn’t reach the Canvas proxy. Check your connection or the proxy URL.';
    return m || 'Something went wrong with Canvas.';
  }

  // ── proxy detection (manual → local → cloud → direct) ──────────────
  // Re-checks every call. The local helper is tried first so a broken or
  // slow cloud function never gets in the way when serve.py is running.
  // On the hosted site (https://purefocus.me) serve.py runs on 127.0.0.1;
  // it allows that origin through CORS, so no localhost page is required.
  async function pingProxy(base) {
    if (!base) return false;
    try {
      const r = await fetch(String(base).replace(/\/+$/, '') + '?ping=1', { method: 'GET', cache: 'no-store' });
      if (r.ok) {
        const j = await r.json().catch(() => null);
        return !!(j && (j.ok === true || j.calendarProxy === true));
      }
      // A 401 means the function exists but wants a signed-in user.
      return r.status === 401;
    } catch (_) { return false; }
  }

  function cloudURLFromConfig() {
    try {
      if (typeof Cloud !== 'undefined' && typeof Cloud.functionURL === 'function') {
        const u = Cloud.functionURL('calendar-proxy');
        if (u) return u;
      }
    } catch (_) { /* ignore */ }
    try {
      if (typeof Cloud !== 'undefined' && typeof Cloud.config === 'function') {
        const cfg = Cloud.config();
        if (cfg && cfg.provider === 'supabase') {
          if (cfg.url) return `${String(cfg.url).replace(/\/+$/, '')}/functions/v1/calendar-proxy`;
          if (cfg.projectRef) return `https://${cfg.projectRef}.supabase.co/functions/v1/calendar-proxy`;
        }
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  // Candidate origins for the local serve.py helper. '' is the current page
  // (works when the app is opened at http://localhost:<port>/app.html). The
  // hosted site has no /__pf endpoints, so it only probes 127.0.0.1.
  function localCandidates() {
    const bases = [];
    let pageOrigin = '';
    try {
      if (typeof location !== 'undefined' && location.origin && location.origin !== 'null') pageOrigin = location.origin;
    } catch (_) {}
    const hosted = /^https:\/\/(www\.)?purefocus\.me$/i.test(pageOrigin);
    if (!hosted) bases.push('');
    for (const port of LOCAL_PORTS) {
      const base = `http://127.0.0.1:${port}`;
      if (base !== pageOrigin) bases.push(base);
    }
    return bases;
  }

  async function pingLocal(base) {
    try {
      const r = await fetch(base + HEALTH, { headers: { 'X-PF-Proxy': '1' }, cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json().catch(() => null);
      if (j && j.app === 'purefocus' && j.proxy === true) {
        return {
          base,
          hosts: Array.isArray(j.canvasHosts) ? j.canvasHosts.map(normalizeHost).filter(Boolean) : [],
        };
      }
    } catch (_) { /* helper not running / not reachable */ }
    return null;
  }

  async function findLocal() {
    const bases = localCandidates();
    const isLocalPage = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(
      (() => { try { return location.origin; } catch (_) { return ''; } })()
    );
    if (isLocalPage) {
      // Same-origin first: no CORS preflight, and no noisy probes on other ports.
      const same = await pingLocal('');
      if (same) return same;
    }
    const rest = isLocalPage ? bases.slice(1) : bases;
    const hits = await Promise.all(rest.map((b) => pingLocal(b)));
    for (const hit of hits) if (hit) return hit;
    return null;
  }

  async function probe() {
    if (typeof fetch === 'undefined') { mode = 'none'; return mode; }

    if (!manualProxyURL) {
      try { manualProxyURL = localStorage.getItem(K_PROXY) || null; } catch (_) {}
    }

    // 0. User-entered proxy URL override
    if (manualProxyURL && await pingProxy(manualProxyURL)) {
      proxyURL = manualProxyURL;
      mode = 'cloud';
      return mode;
    }

    // 1. Local proxy (serve.py) — same origin, or 127.0.0.1 from the hosted site
    const local = await findLocal();
    if (local) {
      localBase = local.base;
      hosts = local.hosts;
      proxyURL = localBase + LOCAL_PROXY;
      mode = 'local';
      return mode;
    }

    // 2. Cloud proxy (Supabase Edge Function "calendar-proxy")
    const cloudURL = cloudURLFromConfig();
    if (cloudURL && await pingProxy(cloudURL)) {
      proxyURL = cloudURL;
      mode = 'cloud';
      return mode;
    }

    // 3. Direct mode — Canvas may block CORS
    mode = 'direct';
    return mode;
  }

  function currentHost() {
    try { return normalizeHost(Store.settings().canvasDomain || ''); } catch (_) { return ''; }
  }

  function linked(host) {
    host = normalizeHost(host);
    if (!host) return false;
    if (mode === 'local') return hosts.map(normalizeHost).includes(host);
    if (mode === 'cloud' || mode === 'direct') return host === currentHost() && !!directKey();
    return false;
  }

  // ── refresh the local proxy's linked-host list ────────────────────
  async function refreshHosts() {
    if (mode !== 'local') return;
    try {
      const r = await fetch(localBase + HEALTH, { headers: { 'X-PF-Proxy': '1' }, cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j.canvasHosts)) hosts = j.canvasHosts.map(normalizeHost).filter(Boolean);
      }
    } catch (_) { /* keep the previous list */ }
  }

  // ── direct fetch to Canvas API (CORS, fallback only) ──────────────
  async function directFetch(path, query = {}) {
    const host = currentHost();
    const key = directKey();
    if (!host || !key) throw new Error('canvas_not_linked');
    const url = new URL(`https://${host}${path}`);
    for (const [k, v] of Object.entries(query || {})) {
      if (v == null) continue;
      if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, String(x)));
      else url.searchParams.append(k, String(v));
    }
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
      if (!r.ok) throw new Error(`Canvas request failed (HTTP ${r.status}).`);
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
    if (!host || !key) throw new Error('canvas_not_linked');
    if (!proxyURL) throw new Error('canvas_proxy_unreachable');
    let r;
    try {
      r = await fetch(`${String(proxyURL).replace(/\/+$/, '')}/fetch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host, token: key, path, query }),
      });
    } catch (_) {
      throw new Error('canvas_proxy_unreachable');
    }
    if (!r.ok) {
      let j = {};
      try { j = await r.json(); } catch (_) {}
      const code = j && j.error;
      if (r.status === 401 || code === 'canvas_unauthorized' || code === 'not_signed_in') throw new Error('canvas_unauthorized');
      if (code === 'rate_limited') throw new Error('Too many Canvas requests. Try again in a minute.');
      throw new Error((j && (j.message || code)) || `Canvas proxy request failed (HTTP ${r.status}).`);
    }
    return r.json();
  }

  // ── local proxy fetch (GET /__pf/canvas) ──────────────────────────
  async function localFetch(host, path, query = {}) {
    const qs = new URLSearchParams({ host, path });
    for (const [k, v] of Object.entries(query || {})) {
      if (v == null) continue;
      if (Array.isArray(v)) v.forEach((x) => qs.append(k, String(x)));
      else qs.append(k, String(v));
    }
    let r;
    try {
      r = await fetch(`${localBase}${LOCAL_PROXY}?${qs}`, { headers: { 'X-PF-Proxy': '1' }, cache: 'no-store' });
    } catch (_) {
      throw new Error('canvas_offline');
    }
    if (!r.ok) {
      let j = {};
      try { j = await r.json(); } catch (_) {}
      const code = j && j.error;
      if (r.status === 401 || code === 'canvas_unauthorized') throw new Error('canvas_unauthorized');
      if (code === 'canvas_not_linked') throw new Error('canvas_not_linked');
      if (code === 'rate_limited') throw new Error('Too many Canvas requests. Try again in a minute.');
      throw new Error((j && (j.message || code)) || `Canvas request failed (HTTP ${r.status}).`);
    }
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
    host = normalizeHost(host);
    token = String(token || '').trim();
    if (!host || !token) throw new Error('Enter your Canvas address and access token.');

    if (mode === 'cloud') {
      if (!proxyURL) throw new Error('canvas_proxy_unreachable');
      let r;
      try {
        r = await fetch(`${String(proxyURL).replace(/\/+$/, '')}/link`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ host, token }),
        });
      } catch (_) { throw new Error('canvas_proxy_unreachable'); }
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) {
        if (j && j.error === 'canvas_unauthorized') throw new Error('canvas_unauthorized');
        throw new Error((j && (j.message || j.error)) || `Canvas link failed (HTTP ${r.status}).`);
      }
      directSetKey(token);
      Store.setSetting('canvasDomain', host);
      if (cardEl) renderCardUISync(cardEl);
      return { host, user: j.user || {} };
    }

    if (mode === 'local') {
      let r;
      try {
        r = await fetch(`${localBase}${LOCAL_LINK}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-PF-Proxy': '1' },
          body: JSON.stringify({ host, token }),
        });
      } catch (_) { throw new Error('canvas_offline'); }
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) {
        if (j && (j.error === 'canvas_unauthorized' || r.status === 401)) throw new Error('canvas_unauthorized');
        throw new Error((j && (j.message || j.error)) || `Canvas link failed (HTTP ${r.status}).`);
      }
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
    if (!r.ok) throw new Error(`Canvas request failed (HTTP ${r.status}).`);
    let user = {};
    try { user = await r.json(); } catch (_) {}
    if (!user || typeof user !== 'object') user = {};

    directSetKey(token);
    Store.setSetting('canvasDomain', host);
    if (cardEl) renderCardUISync(cardEl);
    return { host, user };
  }

  async function unlink(host) {
    if (!mode) await probe();
    host = normalizeHost(host);
    if (mode === 'cloud') {
      if (!proxyURL) throw new Error('canvas_proxy_unreachable');
      const r = await fetch(`${String(proxyURL).replace(/\/+$/, '')}/link?host=${encodeURIComponent(host)}`, {
        method: 'DELETE',
      });
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error((j && (j.message || j.error)) || 'Could not unlink Canvas.');
      directRemoveKey();
      if (currentHost() === host) Store.setSetting('canvasDomain', '');
      if (cardEl) renderCardUISync(cardEl);
      return j;
    }
    if (mode === 'local') {
      let r;
      try {
        r = await fetch(`${localBase}${LOCAL_LINK}?host=${encodeURIComponent(host)}`, {
          method: 'DELETE', headers: { 'X-PF-Proxy': '1' },
        });
      } catch (_) { throw new Error('canvas_offline'); }
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) throw new Error((j && (j.message || j.error)) || 'Could not unlink Canvas.');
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

  // ── ids ───────────────────────────────────────────────────────────
  function courseKey(h, id) { return `canvas:${normalizeHost(h)}:c${id}`; }
  function oldCourseKey(h, id) { return `canvas:${normalizeHost(h)}:${id}`; }
  function feedID(h) { return `canvas:api:${normalizeHost(h)}`; }

  // ── settings card UI (native app CSS classes, matching other cards) ─
  function lastSyncedText(host) {
    try {
      if (typeof Feeds === 'undefined' || typeof Feeds.get !== 'function') return '';
      const f = Feeds.get(feedID(host));
      if (!f || !f.lastSyncedAt) return '';
      const d = new Date(f.lastSyncedAt);
      if (!Number.isFinite(d.getTime())) return '';
      return `Last synced ${d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`;
    } catch (_) { return ''; }
  }

  function renderCardUISync(el) {
    el.textContent = '';
    el.className = 'settings-card-slot';
    const host = currentHost();
    const isCloud = mode === 'cloud';
    const isLocal = mode === 'local';
    const isLinked = linked(host);

    const card = document.createElement('div');
    card.className = 'glass card settings-card';

    const header = document.createElement('div');
    header.className = 'card-header';
    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = 'Canvas';
    const spacer = document.createElement('div');
    spacer.className = 'header-spacer';
    const status = document.createElement('span');
    status.className = 'muted-note';
    status.textContent = isLinked ? 'Connected' : (isLocal || isCloud ? 'Not linked' : 'No proxy found');
    header.append(title, spacer, status);
    card.appendChild(header);

    const lead = document.createElement('p');
    lead.className = 'muted-note';
    lead.textContent = 'Bring in your Canvas courses, assignments and calendar events. Assignments due soon show up on Today’s Tasks; events appear on your Calendar.';
    card.appendChild(lead);

    if (isLinked) {
      const rows = document.createElement('div');
      rows.className = 'settings-rows';

      const info = document.createElement('p');
      info.className = 'muted-note';
      info.textContent = `Connected to ${host}.`;
      rows.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'data-actions';

      const syncBtn = document.createElement('button');
      syncBtn.className = 'btn btn-primary btn-sm';
      syncBtn.type = 'button';
      syncBtn.textContent = 'Sync Canvas now';
      actions.appendChild(syncBtn);

      const unBtn = document.createElement('button');
      unBtn.className = 'btn btn-glass btn-sm btn-quiet-danger';
      unBtn.type = 'button';
      unBtn.textContent = 'Unlink Canvas';
      actions.appendChild(unBtn);
      rows.appendChild(actions);

      const result = document.createElement('p');
      result.className = 'muted-note pf-canvas-result';
      result.setAttribute('role', 'status');
      const last = lastSyncedText(host);
      if (lastSyncResult && lastSyncResult.host === host) result.textContent = syncSummary(lastSyncResult);
      else if (last) result.textContent = last;
      rows.appendChild(result);

      const runSync = async (btn, opts) => {
        const label = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Syncing…';
        result.textContent = '';
        try {
          const res = await sync(opts);
          lastSyncResult = res;
          result.textContent = syncSummary(res);
          App.toast('Canvas synced', 'success');
          if (typeof CalendarView !== 'undefined' && typeof CalendarView.render === 'function') CalendarView.render();
          if (typeof Tasks !== 'undefined' && typeof Tasks.render === 'function') Tasks.render();
          if (cardEl) renderCardUISync(cardEl);     // reveals the past-course button after the first sync
        } catch (err) {
          if (opts && opts.past) pastOpen = false;
          const msg = friendlyError(err);
          result.textContent = msg;
          App.toast(msg);
          btn.disabled = false;
          btn.textContent = label;
        }
      };
      syncBtn.addEventListener('click', () => runSync(syncBtn));

      if (last || (lastSyncResult && lastSyncResult.host === host)) {
        const pastBtn = document.createElement('button');
        pastBtn.className = 'btn btn-glass btn-sm';
        pastBtn.type = 'button';
        pastBtn.textContent = pastOpen && lastSyncResult && lastSyncResult.host === host ? 'Hide past course data' : 'Show past course data';
        pastBtn.title = 'Sync and show courses, assignments and events from past terms';
        pastBtn.addEventListener('click', async () => {
          if (pastOpen && lastSyncResult && lastSyncResult.host === host) {
            pastOpen = false;
            renderCardUISync(cardEl);
            return;
          }
          pastOpen = true;
          await runSync(pastBtn, { past: true });
        });
        rows.appendChild(pastBtn);

        if (pastOpen && lastSyncResult && lastSyncResult.host === host) {
          const past = Array.isArray(lastSyncResult.pastCourses) ? lastSyncResult.pastCourses : [];
          const box = document.createElement('div');
          box.className = 'muted-note pf-canvas-past';
          const head = document.createElement('p');
          head.className = 'muted-note';
          head.textContent = past.length
            ? `${past.length} past course${past.length === 1 ? '' : 's'} · ${lastSyncResult.pastAssignments} past assignment${lastSyncResult.pastAssignments === 1 ? '' : 's'} · ${lastSyncResult.pastEvents} past event${lastSyncResult.pastEvents === 1 ? '' : 's'}`
            : 'No past courses were returned by Canvas.';
          box.appendChild(head);
          if (past.length) {
            const list = document.createElement('ul');
            list.className = 'settings-list';
            for (const c of past.slice(0, 24)) {
              const li = document.createElement('li');
              li.textContent = c.term ? `${c.name} · ${c.term}` : c.name;
              list.appendChild(li);
            }
            if (past.length > 24) {
              const more = document.createElement('li');
              more.textContent = `+${past.length - 24} more past courses`;
              list.appendChild(more);
            }
            box.appendChild(list);
          }
          rows.appendChild(box);
        }
      }

      unBtn.addEventListener('click', async () => {
        unBtn.disabled = true;
        try {
          await unlink(host);
          App.toast('Canvas unlinked', 'success');
        } catch (err) {
          App.toast(friendlyError(err));
          unBtn.disabled = false;
        }
      });

      card.appendChild(rows);
    } else {
      const hint = document.createElement('p');
      hint.className = 'muted-note';
      hint.textContent = isLocal
        ? 'Paste an access token from Canvas › Account › Settings › New Access Token. The local helper (serve.py) checks it and keeps it on this computer, never in your browser. Keep “python3 serve.py” running while you use the site.'
        : isCloud
        ? 'Paste an access token from Canvas › Account › Settings › New Access Token. The proxy function calls Canvas for you.'
        : 'Paste an access token from Canvas › Account › Settings › New Access Token. No proxy was found: start the local helper with “python3 serve.py” and keep it running, allow local network access for this site if your browser asks, then click Check connection (or reload). Or deploy the calendar-proxy function.';
      card.appendChild(hint);

      if (!isLocal && !isCloud) {
        const retryWrap = document.createElement('div');
        retryWrap.className = 'data-actions';
        const retryBtn = document.createElement('button');
        retryBtn.className = 'btn btn-glass btn-sm';
        retryBtn.type = 'button';
        retryBtn.textContent = 'Check connection';
        retryWrap.appendChild(retryBtn);
        card.appendChild(retryWrap);
        retryBtn.addEventListener('click', async () => {
          retryBtn.disabled = true;
          retryBtn.textContent = 'Checking…';
          const m = await probe();
          if (m === 'local') App.toast('Local helper connected', 'success');
          else if (m === 'cloud') App.toast('Cloud proxy connected', 'success');
          else App.toast('No proxy found yet. Keep “python3 serve.py” running and allow local network access for this site.');
          if (cardEl) renderCardUISync(cardEl);
        });
      }

      const form = document.createElement('form');
      form.className = 'settings-rows pf-canvas-link';
      form.autocomplete = 'off';
      form.noValidate = true;

      const hostField = document.createElement('label');
      hostField.className = 'field';
      const hostLabel = document.createElement('span');
      hostLabel.className = 'field-label';
      hostLabel.textContent = 'Canvas address';
      const hostInput = document.createElement('input');
      hostInput.className = 'text-input';
      hostInput.name = 'host';
      hostInput.type = 'text';
      hostInput.placeholder = HOST_PLACEHOLDER;
      hostInput.maxLength = 120;
      hostInput.value = '';
      hostInput.autocomplete = 'off';
      hostInput.spellcheck = false;
      hostField.append(hostLabel, hostInput);
      form.appendChild(hostField);

      const tokenField = document.createElement('label');
      tokenField.className = 'field';
      const tokenLabel = document.createElement('span');
      tokenLabel.className = 'field-label';
      tokenLabel.textContent = 'Access token';
      const tokenInput = document.createElement('input');
      tokenInput.className = 'text-input';
      tokenInput.name = 'token';
      tokenInput.type = 'password';
      tokenInput.placeholder = 'Canvas access token';
      tokenInput.maxLength = 200;
      tokenInput.autocomplete = 'off';
      tokenField.append(tokenLabel, tokenInput);
      form.appendChild(tokenField);

      const btnWrap = document.createElement('div');
      btnWrap.className = 'data-actions';
      const submitBtn = document.createElement('button');
      submitBtn.className = 'btn btn-primary btn-sm';
      submitBtn.type = 'submit';
      submitBtn.textContent = 'Link Canvas';
      btnWrap.appendChild(submitBtn);
      form.appendChild(btnWrap);

      const err = document.createElement('p');
      err.className = 'pf-canvas-error';
      err.setAttribute('role', 'alert');
      err.hidden = true;
      form.appendChild(err);

      // Proxy URL override — tucked away; only needed when auto-detection fails.
      const more = document.createElement('details');
      more.className = 'settings-more';
      if (!isLocal && !isCloud) more.open = true;
      const summary = document.createElement('summary');
      summary.textContent = 'Proxy';
      const moreBody = document.createElement('div');
      moreBody.className = 'settings-more-body';
      const proxyNote = document.createElement('p');
      proxyNote.className = 'muted-note';
      proxyNote.textContent = isLocal
        ? 'Using the local helper on this computer.'
        : isCloud
        ? 'Using the calendar-proxy function.'
        : 'Optional: paste a deployed calendar-proxy URL if you have one.';
      const proxyField = document.createElement('label');
      proxyField.className = 'field';
      const proxyLabel = document.createElement('span');
      proxyLabel.className = 'field-label';
      proxyLabel.textContent = 'Proxy URL (optional)';
      const proxyInput = document.createElement('input');
      proxyInput.className = 'text-input';
      proxyInput.name = 'proxyURL';
      proxyInput.type = 'url';
      proxyInput.placeholder = 'https://<project>.supabase.co/functions/v1/calendar-proxy';
      proxyInput.maxLength = 256;
      proxyInput.value = manualProxyURL || '';
      proxyInput.autocomplete = 'off';
      proxyInput.spellcheck = false;
      proxyField.append(proxyLabel, proxyInput);
      moreBody.append(proxyNote, proxyField);
      more.append(summary, moreBody);
      form.appendChild(more);

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        err.hidden = true;
        err.textContent = '';
        const h = normalizeHost(hostInput.value);
        const t = String(tokenInput.value || '').trim();
        const p = String(proxyInput.value || '').trim();
        if (!h || !t) { err.textContent = 'Enter your Canvas address and access token.'; err.hidden = false; return; }
        if (p && !/^https:\/\//i.test(p)) { err.textContent = 'The proxy URL must start with https://.'; err.hidden = false; return; }
        const prevProxy = manualProxyURL;
        manualProxyURL = p || null;
        try {
          if (p) localStorage.setItem(K_PROXY, p);
          else localStorage.removeItem(K_PROXY);
        } catch (_) {}
        if (prevProxy !== manualProxyURL) { mode = null; proxyURL = null; }
        submitBtn.disabled = true;
        submitBtn.textContent = 'Linking…';
        try {
          await link(h, t);
          App.toast(`Linked Canvas (${h})`, 'success');
        } catch (err_) {
          err.textContent = friendlyError(err_);
          err.hidden = false;
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Link Canvas';
        }
      });

      card.appendChild(form);
    }

    el.appendChild(card);
  }

  function renderCardUI(el) {
    cardEl = el;
    renderCardUISync(el);
    const snap = () => `${mode}|${linked(currentHost())}|${hosts.join(',')}|${currentHost()}`;
    const before = snap();
    probe().then(() => { if (cardEl === el && snap() !== before) renderCardUISync(el); });
  }

  // ── sync ────────────────────────────────────────────────────────
  async function sync(opts = {}) {
    await probe();
    const host = currentHost();
    if (!linked(host)) throw new Error('canvas_not_linked');

    // 1. Courses → Store courses (only the ones this account can actually open)
    let coursesRaw;
    try {
      coursesRaw = await canvasGet(host, '/api/v1/courses', {
        'include[]': ['term'],
        per_page: '100',
      });
    } catch (e) {
      const m = e && e.message;
      if (m === 'canvas_unauthorized' || m === 'canvas_not_linked' || m === 'canvas_offline' || m === 'canvas_proxy_unreachable') throw e;
      throw new Error(m || 'Failed to fetch Canvas courses.');
    }
    const rawCourses = Array.isArray(coursesRaw) ? coursesRaw : (coursesRaw ? [coursesRaw] : []);
    const courses = rawCourses.filter(isAvailableCourse);
    const courseMap = new Map();   // canvas numeric id → {id: key, name, colorHex}
    const before = Store.courses().slice();
    const findPrev = (id) => before.find((x) => String(x.id || '').toLowerCase() === String(id).toLowerCase()) || null;
    const hostRe = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const canvasCourseRe = new RegExp(`^canvas:${hostRe}:(?:c)?(\\d+)$`, 'i');

    Store.bulk(() => {
      for (const c of courses) {
        const cid = Number(c.id);
        const key = courseKey(host, c.id);
        const prev = findPrev(key) || findPrev(oldCourseKey(host, c.id));
        const name = String(c.name || '').trim().slice(0, 80);
        const code = String(c.course_code || name || '').trim().slice(0, 24) || null;
        const term = c.term && c.term.name ? String(c.term.name).slice(0, 40) : null;
        const colorHex = hexColor(c.course_color);
        Store.upsertCourse({
          ...(prev || {}),
          id: key,
          name,
          code: (prev && prev.code) ? prev.code : (code || ''),
          term: (prev && prev.term) ? prev.term : (term || ''),
          instructor: (prev && prev.instructor) ? prev.instructor : '',
          colorHex: (prev && prev.colorHex) ? prev.colorHex : colorHex,
          termStart: (prev && prev.termStart) || null,
          termEnd: (prev && prev.termEnd) || null,
          meetingTimes: Array.isArray(prev && prev.meetingTimes) ? prev.meetingTimes : [],
          meetingsBlockTime: !prev || prev.meetingsBlockTime !== false,
          assessments: Array.isArray(prev && prev.assessments) ? prev.assessments : [],
          workload: (prev && prev.workload) || { hoursPerWeek: 0, text: '' },
          strategy: (prev && prev.strategy) || { summary: '', tips: [], examPrepDays: 0, readBeforeClass: false },
          archived: !!(prev && prev.archived),
          courseKeys: Array.from(new Set([...((prev && prev.courseKeys) || []).filter((k) => !canvasCourseRe.test(String(k))), key])),
          sources: Array.from(new Set([...((prev && prev.sources) || []), 'canvas'])),
        });
        courseMap.set(cid, { id: key, name, colorHex });
      }
      // Only legacy key shapes go; every course Canvas returned stays in the list.
      for (const ex of before) {
        const m = canvasCourseRe.exec(String(ex.id || ''));
        if (!m) continue;
        const cid = Number(m[1]);
        if (String(ex.id).toLowerCase() === oldCourseKey(host, cid).toLowerCase()) Store.removeCourse(ex.id);
      }
    });

    // 2. Feed + assignments (with submission state) → cache → Today's Tasks
    const fid = feedID(host);
    if (Feeds.allowRemoved) Feeds.allowRemoved(fid);   // the user pressed Sync
    Feeds.upsertFeed({
      id: fid,
      source: 'ics',
      name: `Canvas · ${host}`,
      provider: 'canvas',
      groupKey: 'school',
      itemRole: 'events',
      canvasHost: host,
      hasURL: false,
      lastError: null,
    });

    const allAsg = [];
    for (const [cid, course] of courseMap) {
      try {
        const raw = await canvasGet(host, `/api/v1/courses/${cid}/assignments`, { per_page: '100', 'include[]': 'submission' });
        const asgs = Array.isArray(raw) ? raw : (raw ? [raw] : []);
        for (const a of asgs) {
          if (!a || a.id == null) continue;
          const due = a.due_at ? new Date(a.due_at) : null;
          const validDue = due && Number.isFinite(due.getTime()) ? due : null;
          const sub = a.submission && typeof a.submission === 'object' ? a.submission : null;
          allAsg.push({
            id: `canvas:${host}:a${a.id}`,
            source: 'canvas',
            feedID: fid,
            course: course ? course.name : null,
            courseKey: courseKey(host, cid),
            title: String(a.name || 'Untitled assignment').slice(0, 120),
            due: a.due_at || null,
            dueDay: validDue ? localDayOf(validDue) : null,
            dueMinutes: validDue ? validDue.getHours() * 60 + validDue.getMinutes() : null,
            points: a.points_possible == null ? null : Number(a.points_possible),
            url: a.html_url || null,
            kind: classifyKind(a.name),
            submitted: submissionSubmitted(sub),
            unlockDay: null,
            description: plainText(a.description),
          });
        }
      } catch (e) {
        if (e && e.message === 'canvas_unauthorized') throw e;
        console.warn(`Canvas: assignments for course ${cid} skipped`, e);
      }
    }
    Assignments.replaceFeed(fid, allAsg, { full: true });
    const actions = Assignments.refreshPromotions();

    // 3. Calendar events — no date window: Canvas returns the account's past and upcoming events.
    let eventsRaw = [];
    try {
      eventsRaw = await canvasGet(host, '/api/v1/calendar_events', {
        type: 'event',
        per_page: '100',
      });
    } catch (e) {
      if (e && e.message === 'canvas_unauthorized') throw e;
      console.warn('Canvas: calendar_events skipped', e);
    }
    const events = Array.isArray(eventsRaw) ? eventsRaw : (eventsRaw ? [eventsRaw] : []);
    const nowIso = new Date().toISOString();
    const evMap = new Map();
    for (const e of events) {
      if (!e || e.id == null) continue;
      const ws = String(e.workflow_state || '').toLowerCase();
      if (ws && ws !== 'active') continue;
      if (e.hidden === true) continue;

      const ctx = String(e.context_code || '');
      const cm = /^course_(\d+)$/.exec(ctx);
      const cid = cm ? Number(cm[1]) : null;
      if (cid != null && !courseMap.has(cid)) continue;   // restricted or unknown course
      const course = cid != null ? courseMap.get(cid) : null;

      const allDay = e.all_day === true || String(e.all_day || '').toLowerCase() === 'true';
      let start = null, end = null, startDay = null, endDay = null;
      if (allDay) {
        startDay = /^\d{4}-\d{2}-\d{2}$/.test(String(e.all_day_date || '')) ? String(e.all_day_date) : dayOf(e.start_at);
        if (!startDay) continue;
        const ed = dayOf(e.end_at);
        endDay = ed && ed > startDay ? addDaysKey(ed, 1) : addDaysKey(startDay, 1);
        start = localMidnightISO(startDay);
        end = localMidnightISO(endDay);
        if (!start || !end) continue;
      } else {
        start = e.start_at || e.start_date || null;
        end = e.end_at || e.end_date || null;
        if (!start || !Number.isFinite(Date.parse(start))) continue;
        if (!end || !Number.isFinite(Date.parse(end)) || Date.parse(end) <= Date.parse(start)) {
          end = new Date(Date.parse(start) + 30 * 60000).toISOString();
        }
      }

      const id = `canvas:${host}:e${e.id}`;
      if (evMap.has(id)) continue;
      evMap.set(id, {
        id,
        title: String(e.title || 'Untitled event').slice(0, 200),
        start,
        end,
        allDay,
        startDay,
        endDay,
        course: course ? course.name : null,
        courseID: course ? course.id : null,
        colorHex: (course && course.colorHex) || hexColor(e.context_color) || null,
        htmlLink: e.html_url || null,
        notes: e.description ? String(e.description).slice(0, 6000) : null,
        location: e.location_name || e.location_address || null,
        updatedAt: e.updated_at || nowIso,
      });
    }
    const evRecords = Array.from(evMap.values());
    Feeds.replaceEvents(fid, evRecords);
    Feeds.upsertFeed({ id: fid, lastSyncedAt: new Date().toISOString(), lastError: null });
    if (typeof CalendarView !== 'undefined' && typeof CalendarView.render === 'function') CalendarView.render();

    const now = Date.now();
    const pastCourses = courses.filter((c) => isPastCourse(c, now)).map((c) => ({
      id: c.id,
      name: String(c.name || '').trim().slice(0, 80),
      term: c.term && c.term.name ? String(c.term.name).slice(0, 60) : '',
    }));
    const pastAssignments = allAsg.filter((a) => a.dueDay && Date.parse(a.dueDay) < now).length;
    const pastEvents = evRecords.filter((e) => e.start && Date.parse(e.start) < now).length;
    return {
      host,
      courses: courseMap.size,
      assignments: allAsg.length,
      tasks: actions.length,
      events: evRecords.length,
      pastCourses,
      pastAssignments,
      pastEvents,
      past: !!opts.past,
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
