/* ══════════════════════════════════════════════════════════════════════
   canvas-api.js — Canvas LMS REST API integration (owner: W2)

   How Canvas is reached (probe() picks one):
   • local  — python3 serve.py: linking + sync go through /__pf/canvas/link (POST) and
     /__pf/canvas (GET). The token stays in .pf-local/canvas.json; the browser never keeps it.
   • cloud  — the Supabase Edge Function "calendar-proxy" calls Canvas server-to-server.
     The token is kept in this browser's localStorage, per profile.
   • direct — straight to Canvas; most schools' Canvas refuses it (CORS).
   The way that holds this account's token is tried first, so a linked account doesn't look
   unlinked because another way also answers.

   What a sync does: reads everything first, then writes once. A course or calendar that can't be
   read this time keeps what it had. Runs by itself every REFRESH_MIN minutes while the app is
   open (current courses only) and right after linking; "Sync Canvas now" also reads past courses.

   Public API:
     probe()                 → 'cloud' | 'local' | 'direct' | 'none'
     linked(host)            → bool
     currentHost()           → the linked Canvas host (Store.settings.canvasDomain)
     link(host, token)       → {host, user}
     unlink(host)            → {helperKeptToken}   (its events and due dates leave the calendar)
     sync({auto, past})      → {host, courses, assignments, tasks, events, skipped, …}
     isSyncing()             → bool
     errorText(err)          → a sentence for the user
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
  let syncing = null;        // the running sync (a promise)
  let cardBusy = null;       // 'sync' | 'past' while the card's own button is running
  let cardError = '';        // what went wrong last time, shown on the card
  let retryAt = 0;           // after a failed background sync: not again before this
  const REFRESH_MIN = 30;    // background sync while the app is open
  const RETRY_MIN = 10;
  const DAYS_AROUND = 365;   // calendar events are read this far back and ahead
  const PING_MS = 6000;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const syncSummary = (res) => `Synced ${plural(res.courses, 'course')} · ${plural(res.assignments, 'assignment')} · ${plural(res.events, 'event')} · ${plural(res.tasks, 'new task')}.`
    + (res.skipped ? ` ${plural(res.skipped, 'course')} couldn’t be read this time, so ${res.skipped === 1 ? 'its' : 'their'} earlier data was kept. Try again in a minute.` : '')
    + (res.missedCalendars && !res.skipped ? ' Some events couldn’t be read this time, so the earlier ones were kept. Try again in a minute.' : '');

  // ── small helpers ─────────────────────────────────────────────────
  function normalizeHost(raw) {
    let h = String(raw || '').trim().toLowerCase();
    h = h.replace(/^https?:\/\//, '').split('/')[0].split(':')[0].replace(/\.+$/, '');
    return h;
  }

  // The token belongs to one profile: two accounts on one browser never share it.
  const tokenKey = () => (typeof pfKey === 'function' ? pfKey(K_KEY) : K_KEY);
  function directKey() {
    try {
      const own = localStorage.getItem(tokenKey());
      if (own) return own;
      const old = localStorage.getItem(K_KEY);          // saved before tokens were kept per profile
      if (!old || !currentHost()) return '';
      localStorage.setItem(tokenKey(), old);
      if (tokenKey() !== K_KEY) localStorage.removeItem(K_KEY);
      return old;
    } catch (_) { return ''; }
  }
  function directSetKey(token) { try { localStorage.setItem(tokenKey(), token); } catch (_) {} }
  function directRemoveKey() { try { localStorage.removeItem(tokenKey()); } catch (_) {} }

  /* A Canvas description as readable text: paragraphs and lists keep their lines, links their address. */
  function plainText(html, max = 2000) {
    let t = String(html || '');
    if (!t) return null;
    try {
      if (typeof CalendarTasks !== 'undefined' && CalendarTasks._plainText) t = CalendarTasks._plainText(t);
      else throw new Error('not loaded');
    } catch (_) {
      t = t.replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&amp;/gi, '&');
    }
    t = t.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return t.slice(0, max) || null;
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
    if (sub.submitted_at || sub.excused === true) return true;
    if (sub.missing === true) return false;              // graded 0 for never being handed in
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
    if (m === 'canvas_helper_off') return 'The Canvas helper on this computer isn’t running, so nothing new can be read. Start “python3 serve.py”, then try again. What was synced before is still here.';
    if (m === 'canvas_changed') return 'The Canvas account changed while syncing. Sync again.';
    if (m === 'not_signed_in') return 'Sign in to Pure Focus again, then sync Canvas.';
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
      const r = await fetch(String(base).replace(/\/+$/, '') + '?ping=1', { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(PING_MS) });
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
      const r = await fetch(base + HEALTH, { headers: { 'X-PF-Proxy': '1' }, cache: 'no-store', signal: AbortSignal.timeout(PING_MS) });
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

    const useLocal = async () => {
      const local = await findLocal();
      if (!local) return false;
      localBase = local.base;
      hosts = local.hosts;
      proxyURL = localBase + LOCAL_PROXY;
      mode = 'local';
      return true;
    };
    const useCloud = async () => {
      const cloudURL = cloudURLFromConfig();
      if (!cloudURL || !(await pingProxy(cloudURL))) return false;
      proxyURL = cloudURL;
      mode = 'cloud';
      return true;
    };
    const host = currentHost();
    const key = !!directKey();
    if (host && key) {
      // the token is in this browser: the cloud function, else a helper that also has this account
      if (await useCloud()) return mode;
      if (await useLocal() && hosts.includes(host)) return mode;
    } else if (host || !hostedPage()) {
      // linked through the helper (it holds the token), or running from it
      if (await useLocal() || await useCloud()) return mode;
    } else if (await useCloud() || await useLocal()) {
      // on the site and not linked: ask the cloud first, so visitors aren't asked for local network access
      return mode;
    }

    // Straight to Canvas — it may refuse (CORS)
    proxyURL = null;
    mode = 'direct';
    return mode;
  }

  function hostedPage() {
    try { return /^https:\/\/(www\.)?purefocus\.me$/i.test(location.origin); } catch (_) { return false; }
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

  // Linked through the helper on this computer, which isn't answering now.
  function helperOff() { return !!currentHost() && !directKey() && mode !== null && mode !== 'local'; }

  // The cloud function may be set to check the Pure Focus account as well as the Canvas token.
  async function cloudHeaders() {
    const h = { 'Content-Type': 'application/json' };
    try {
      if (typeof Cloud !== 'undefined' && !manualProxyURL && Cloud.isSignedIn()) {
        h.Authorization = 'Bearer ' + (await Cloud.idToken());
        const cfg = Cloud.config();
        if (cfg && cfg.key) h.apikey = cfg.key;
      }
    } catch (_) { /* the Canvas token alone is enough by default */ }
    return h;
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
        headers: await cloudHeaders(),
        body: JSON.stringify({ host, token: key, path, query }),
      });
    } catch (_) {
      throw new Error('canvas_proxy_unreachable');
    }
    if (!r.ok) {
      let j = {};
      try { j = await r.json(); } catch (_) {}
      const code = j && j.error;
      if (code === 'canvas_unauthorized') throw new Error('canvas_unauthorized');
      if (r.status === 401 || code === 'not_signed_in') throw new Error('not_signed_in');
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
      if (code === 'canvas_not_linked') throw new Error('canvas_not_linked');
      if (r.status === 401 || code === 'canvas_unauthorized') throw new Error('canvas_unauthorized');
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
  // The function is up but doesn't know Canvas (an older version, for calendar links only).
  const NO_CANVAS_CODES = ['not_signed_in', 'bad_url', 'method_not_allowed', 'proxy_error', 'config'];

  async function link(host, token) {
    host = normalizeHost(host);
    token = String(token || '').trim();
    if (!host || !token) throw new Error('Enter your Canvas address and access token.');
    if (!host.includes('.')) throw new Error(`Enter the whole address, like ${host}.instructure.com.`);
    await probe();

    if (mode === 'cloud') {
      if (!proxyURL) throw new Error('canvas_proxy_unreachable');
      let r;
      try {
        r = await fetch(`${String(proxyURL).replace(/\/+$/, '')}/link`, {
          method: 'POST',
          headers: await cloudHeaders(),
          body: JSON.stringify({ host, token }),
        });
      } catch (_) { throw new Error('canvas_proxy_unreachable'); }
      let j = {};
      try { j = await r.json(); } catch (_) {}
      if (!r.ok) {
        if (j && j.error === 'canvas_unauthorized') throw new Error('canvas_unauthorized');
        const local = !j.error || NO_CANVAS_CODES.includes(j.error) ? await findLocal() : null;
        if (!local) throw new Error((j && (j.message || j.error)) || `Canvas link failed (HTTP ${r.status}).`);
        localBase = local.base; hosts = local.hosts; proxyURL = localBase + LOCAL_PROXY; mode = 'local';
      } else {
        directSetKey(token);
        linkedTo(host);
        return { host, user: j.user || {} };
      }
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
      directRemoveKey();           // the helper keeps it; an old copy here would win over it
      linkedTo(host);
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
    linkedTo(host);
    return { host, user };
  }

  function linkedTo(host) {
    const was = currentHost();
    if (was && was !== host) try { Feeds.remove(feedID(was)); } catch (_) { /* nothing to remove */ }
    Store.setSetting('canvasDomain', host);
    lastSyncResult = null; cardError = ''; retryAt = 0;
    if (cardEl) renderCardUISync(cardEl);
  }

  /* Unlinking always works on this side, also with the helper off (it then still has the token).
     Events and due dates leave the calendar; tasks and courses stay. */
  async function unlink(host) {
    if (!mode) await probe();
    host = normalizeHost(host || currentHost());
    let helperKeptToken = helperOff();
    if (mode === 'local') {
      try {
        const r = await fetch(`${localBase}${LOCAL_LINK}?host=${encodeURIComponent(host)}`, {
          method: 'DELETE', headers: { 'X-PF-Proxy': '1' },
        });
        helperKeptToken = !r.ok;
      } catch (_) { helperKeptToken = true; }
      await refreshHosts();
    }
    directRemoveKey();
    if (currentHost() === host) Store.setSetting('canvasDomain', '');
    try { Feeds.remove(feedID(host)); } catch (_) { /* never synced */ }
    lastSyncResult = null; pastOpen = false; cardError = '';
    if (cardEl) renderCardUISync(cardEl);
    return { helperKeptToken };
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
    const off = !isLinked && helperOff();
    status.textContent = mode === null ? 'Checking…' : isLinked ? 'Connected' : off ? 'Helper not running' : (isLocal || isCloud ? 'Not linked' : 'No proxy found');
    header.append(title, spacer, status);
    card.appendChild(header);

    const lead = document.createElement('p');
    lead.className = 'muted-note';
    lead.textContent = 'Bring in your Canvas courses, assignments and calendar events. Assignments due soon show up on Today’s Tasks; events appear on your Calendar and stay up to date while Pure Focus is open.';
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
      if (cardBusy) result.textContent = 'Reading your courses, assignments and events…';
      else if (cardError) result.textContent = cardError;
      else if (lastSyncResult && lastSyncResult.host === host) result.textContent = syncSummary(lastSyncResult);
      else if (last) result.textContent = last;
      rows.appendChild(result);

      syncBtn.disabled = !!cardBusy;
      unBtn.disabled = !!cardBusy;
      if (cardBusy === 'sync') syncBtn.textContent = 'Syncing…';
      syncBtn.addEventListener('click', () => cardSync({}));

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
        await cardSync({ past: true });
      });
      pastBtn.disabled = !!cardBusy;
      if (cardBusy === 'past') pastBtn.textContent = 'Syncing…';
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

      unBtn.addEventListener('click', async () => {
        unBtn.disabled = true;
        try {
          const out = await unlink(host);
          App.toast(out.helperKeptToken ? 'Canvas unlinked. The helper on this computer still has the token: remove .pf-local/canvas.json to delete it.'
            : 'Canvas unlinked. Your tasks and courses stay.', 'success');
        } catch (err) {
          App.toast(friendlyError(err));
          unBtn.disabled = false;
        }
      });

      card.appendChild(rows);
    } else {
      const hint = document.createElement('p');
      hint.className = 'muted-note';
      hint.textContent = off
        ? `Linked to ${host} through the helper on this computer, which isn’t running. Start it with “python3 serve.py”, then click Check connection. What was synced before is still on your calendar.`
        : isLocal
        ? 'Paste an access token from Canvas › Account › Settings › New Access Token. The local helper (serve.py) checks it and keeps it on this computer, never in your browser. Keep “python3 serve.py” running while you use the site.'
        : isCloud
        ? 'Paste an access token from Canvas › Account › Settings › New Access Token. The proxy function calls Canvas for you.'
        : 'Paste an access token from Canvas › Account › Settings › New Access Token. No proxy was found: start the local helper with “python3 serve.py” and keep it running, allow local network access for this site if your browser asks, then click Check connection (or reload). Or deploy the calendar-proxy function.';
      card.appendChild(hint);

      if (off || (!isLocal && !isCloud)) {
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
          if (linked(currentHost())) { App.toast('Canvas connected', 'success'); if (cardEl) renderCardUISync(cardEl); return; }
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
      hostInput.value = host || '';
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
      if (!off && !isLocal && !isCloud) more.open = true;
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
          cardSync({});                 // bring everything in right away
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

  async function cardSync(opts) {
    if (cardBusy) return;
    cardBusy = opts.past ? 'past' : 'sync';
    cardError = '';
    if (cardEl) renderCardUISync(cardEl);
    try {
      await sync(opts);
      App.toast('Canvas synced', 'success');
      if (typeof Tasks !== 'undefined' && typeof Tasks.render === 'function') Tasks.render();
    } catch (err) {
      if (opts.past) pastOpen = false;
      cardError = friendlyError(err);
      App.toast(cardError);
    } finally {
      cardBusy = null;
      if (cardEl) renderCardUISync(cardEl);
    }
  }

  function renderCardUI(el) {
    cardEl = el;
    renderCardUISync(el);
    const snap = () => `${mode}|${linked(currentHost())}|${hosts.join(',')}|${currentHost()}`;
    const before = snap();
    probe().then(() => { if (cardEl === el && snap() !== before) renderCardUISync(el); });
  }

  // ── sync ────────────────────────────────────────────────────────

  /* One sync at a time. A background run joins the one in progress; a button press waits for it and
     then does its own (it also reads past courses). */
  function sync(opts = {}) {
    if (syncing) return opts.auto ? syncing : syncing.catch(() => {}).then(() => sync(opts));
    syncing = runSync(opts)
      .then((res) => { lastSyncResult = res; retryAt = 0; if (!cardBusy) cardError = ''; return res; })
      .catch((err) => {
        retryAt = Date.now() + RETRY_MIN * 60000;
        noteError(err);
        throw err;
      })
      .finally(() => {
        syncing = null;
        if (cardEl && !cardBusy && linked(currentHost())) renderCardUISync(cardEl);
      });
    return syncing;
  }

  function noteError(err) {
    const m = err && err.message;
    if (m === 'canvas_changed' || m === 'canvas_not_linked') return;
    try { if (Feeds.get(feedID(currentHost()))) Feeds.update(feedID(currentHost()), { lastError: friendlyError(err) }); } catch (_) { /* no calendar yet */ }
  }

  /* fn over list, a few at a time (Canvas and the helper both limit how much runs at once). */
  async function pool(list, size, fn) {
    const todo = list.slice();
    const worker = async () => { while (todo.length) await fn(todo.shift()); };
    await Promise.all(Array.from({ length: Math.min(size, todo.length) }, worker));
  }
  const asList = (x) => (Array.isArray(x) ? x : x ? [x] : []);

  /* The short name shown on chips and events. Canvas codes are often the whole course name again. */
  function shortCode(c) {
    const name = String(c.name || '').trim();
    const code = String(c.course_code || '').trim();
    if (code && code.length <= 24 && code !== name) return code;
    const m = /^(.+?)\s+[-–]\s+(?:\d+\b|[A-Z][\w'’.-]*,\s)/.exec(name);     // "US History - 3 Smock, April"
    const short = m ? m[1] : name;
    return short.length <= 24 && short !== name ? short : '';
  }

  function toAssignment(a, host, cid, courseName, fid, today) {
    const due = a.due_at ? new Date(a.due_at) : null;
    const ok = due && Number.isFinite(due.getTime()) ? due : null;
    const day = ok ? localDayOf(ok) : null;
    // descriptions are the bulk of the data; only work near today needs one
    const near = day && day >= addDaysKey(today, -30) && day <= addDaysKey(today, 200);
    return {
      id: `canvas:${host}:a${a.id}`,
      source: 'canvas',
      feedID: fid,
      course: courseName,
      courseKey: courseKey(host, cid),
      title: String(a.name || '').trim().slice(0, 120) || 'Untitled assignment',
      due: ok ? ok.toISOString() : null,
      dueDay: day,
      dueMinutes: ok ? ok.getHours() * 60 + ok.getMinutes() : null,
      points: a.points_possible == null ? null : Number(a.points_possible),
      url: a.html_url || null,
      kind: classifyKind(a.name),
      submitted: submissionSubmitted(a.submission),
      unlockDay: null,
      description: near ? plainText(a.description) : null,
    };
  }

  /* A Canvas calendar event → the calendar's cache record, or null when it shouldn't show. */
  function toEvent(e, host, courseMap, today) {
    if (!e || e.id == null || e.hidden === true) return null;
    const ws = String(e.workflow_state || '').toLowerCase();
    if (ws && ws !== 'active' && ws !== 'locked') return null;
    // an event for one section names the section; its course is the "effective" context
    const ctx = String(e.effective_context_code || e.context_code || '');
    const cm = /^course_(\d+)$/.exec(ctx);
    if (cm && !courseMap.has(Number(cm[1]))) return null;
    const course = cm ? courseMap.get(Number(cm[1])) : null;

    const allDay = e.all_day === true || String(e.all_day || '').toLowerCase() === 'true';
    let start, end, startDay = null, endDay = null;
    const s = Date.parse(e.start_at || e.start_date || '');
    const en = Date.parse(e.end_at || e.end_date || '');
    if (allDay) {
      startDay = /^\d{4}-\d{2}-\d{2}$/.test(String(e.all_day_date || '')) ? String(e.all_day_date) : localDayOf(new Date(s));
      if (!startDay) return null;
      // endDay is the day after the last one; an end at midnight already is that day
      endDay = addDaysKey(startDay, 1);
      if (Number.isFinite(en)) {
        const d = new Date(en);
        const last = d.getHours() || d.getMinutes() ? addDaysKey(localDayOf(d), 1) : localDayOf(d);
        if (last > endDay) endDay = last;
      }
      start = localMidnightISO(startDay);
      end = localMidnightISO(endDay);
    } else {
      if (!Number.isFinite(s)) return null;
      start = new Date(s).toISOString();
      end = new Date(en > s ? en : s + 30 * 60000).toISOString();
    }
    const near = localDayOf(new Date(end)) >= addDaysKey(today, -30);
    return {
      id: `canvas:${host}:e${e.id}`,
      title: String(e.title || '').trim().slice(0, 120) || 'Untitled event',
      start, end, allDay, startDay, endDay, ctx,
      course: course ? course.name : null,
      courseID: course ? course.id : null,
      icalUID: `event-calendar-event-${e.id}`,          // the id Canvas gives it in its calendar feed: one copy is drawn
      htmlLink: e.html_url || null,
      notes: near ? plainText(e.description) : null,
      location: [e.location_name, e.location_address].map((x) => String(x || '').trim()).filter((x, i, a) => x && a.indexOf(x) === i).join(', ').slice(0, 200) || null,
      updatedAt: e.updated_at || new Date().toISOString(),
    };
  }

  /* Calendar events of these contexts. Canvas only answers for the contexts and dates it is asked for
     (without them: your personal calendar, today), ten contexts at a time. → {list, failed: Set} */
  async function readEvents(host, contexts, today) {
    const range = { type: 'event', per_page: '100', start_date: addDaysKey(today, -DAYS_AROUND), end_date: addDaysKey(today, DAYS_AROUND) };
    const groups = [];
    for (let i = 0; i < contexts.length; i += 10) groups.push(contexts.slice(i, i + 10));
    const list = [];
    const failed = new Set();
    let trouble = false;                   // not just closed to students: worth another try
    await pool(groups, 2, async (group) => {
      try {
        list.push(...asList(await canvasGet(host, '/api/v1/calendar_events', { ...range, 'context_codes[]': group })));
      } catch (err) {
        if (!err || err.message !== 'canvas_unauthorized' || group.length === 1) { if (!err || err.message !== 'canvas_unauthorized') trouble = true; group.forEach((c) => failed.add(c)); return; }
        for (const c of group) {              // one closed course shouldn't hide the other nine
          try { list.push(...asList(await canvasGet(host, '/api/v1/calendar_events', { ...range, 'context_codes[]': [c] }))); } catch (_) { failed.add(c); }
        }
      }
    });
    return { list, failed, trouble };
  }

  async function runSync({ auto = false, past = false } = {}) {
    await probe();
    const host = currentHost();
    if (!linked(host)) throw new Error(helperOff() ? 'canvas_helper_off' : 'canvas_not_linked');
    const fid = feedID(host);
    const owner = tokenKey();
    // signed out, unlinked or relinked while Canvas was answering: write nothing
    const still = () => { if (owner !== tokenKey() || currentHost() !== host) throw new Error('canvas_changed'); };
    const today = localDayOf(new Date());
    const now = Date.now();

    // 1. Read everything
    const courses = asList(await canvasGet(host, '/api/v1/courses', { 'include[]': ['term'], per_page: '100' })).filter(isAvailableCourse);
    still();
    const courseMap = new Map();           // Canvas number → {id: our key, name}
    for (const c of courses) courseMap.set(Number(c.id), { id: courseKey(host, c.id), name: String(c.name || '').trim().slice(0, 80) });

    let userID = null;
    try { const me = asList(await canvasGet(host, '/api/v1/users/self'))[0]; userID = me && me.id != null ? me.id : null; } catch (_) { /* course calendars still work */ }

    const earlier = Assignments.list({ includeDismissed: true }).filter((a) => a.feedID === fid);
    const had = new Set(earlier.map((a) => String(a.courseKey || '').toLowerCase()));
    const fresh = [];
    const kept = new Set();                // courses whose earlier assignments stay as they are
    let skipped = 0;
    let lastErr = null;
    await pool(courses, 4, async (c) => {
      const key = courseKey(host, c.id);
      // a finished course doesn't change: background syncs leave it alone
      if (auto && isPastCourse(c, now) && had.has(key.toLowerCase())) { kept.add(key.toLowerCase()); return; }
      try {
        const raw = asList(await canvasGet(host, `/api/v1/courses/${Number(c.id)}/assignments`, { per_page: '100', 'include[]': 'submission' }));
        for (const a of raw) if (a && a.id != null && a.published !== false) fresh.push(toAssignment(a, host, c.id, courseMap.get(Number(c.id)).name, fid, today));
      } catch (err) {
        kept.add(key.toLowerCase());
        lastErr = err;
        if (!err || err.message !== 'canvas_unauthorized') skipped += 1;     // closed to students: nothing to try again
      }
    });
    still();
    if (courses.length && skipped === courses.length) throw lastErr;          // nothing got through
    const assignments = fresh.concat(earlier.filter((a) => kept.has(String(a.courseKey || '').toLowerCase())));

    const contexts = (userID != null ? [`user_${userID}`] : []).concat(courses.map((c) => `course_${Number(c.id)}`));
    const { list: rawEvents, failed, trouble } = await readEvents(host, contexts, today);
    still();
    const evMap = new Map();
    for (const e of rawEvents) { const ev = toEvent(e, host, courseMap, today); if (ev) evMap.set(ev.id, ev); }
    if (failed.size || userID == null) {
      for (const e of Feeds.events()) {
        if (e.calendarID !== fid || evMap.has(e.id)) continue;
        if (failed.has(e.ctx) || (!e.ctx && failed.size) || (userID == null && /^user_/.test(e.ctx || ''))) evMap.set(e.id, e);
      }
    }
    const events = Array.from(evMap.values());

    // 2. Write it
    if (!auto) Feeds.allowRemoved(fid);        // you pressed Sync: a calendar you removed may come back
    if (auto && !Feeds.get(fid)) throw new Error('canvas_changed');
    saveCourses(courses, host, courseMap, now);
    Feeds.upsertFeed({
      id: fid, source: 'ics', name: 'Canvas', provider: 'canvas', groupKey: 'school', itemRole: 'events',
      canvasHost: host, hasURL: false, lastSyncedAt: new Date().toISOString(), lastError: null,
    });
    Assignments.replaceFeed(fid, assignments, { full: true });
    const actions = Assignments.refreshPromotions();
    Feeds.replaceEvents(fid, events);

    const pastList = courses.filter((c) => isPastCourse(c, now));
    return {
      host, past: !!past, skipped, missedCalendars: trouble,
      courses: courseMap.size,
      assignments: assignments.length,
      events: events.length,
      tasks: actions.filter((x) => x.action === 'create').length,
      pastCourses: pastList.map((c) => ({ id: c.id, name: String(c.name || '').trim().slice(0, 80), term: c.term && c.term.name ? String(c.term.name).slice(0, 60) : '' })),
      pastAssignments: assignments.filter((a) => a.dueDay && a.dueDay < today).length,
      pastEvents: events.filter((e) => Date.parse(e.end) < now).length,
    };
  }

  /* Canvas courses → Store courses. What you changed on a course stays; nothing is written (or sent to
     your other devices) for a course that didn't change. */
  function saveCourses(courses, host, courseMap, now) {
    const before = Store.courses().slice();
    const find = (id) => before.find((x) => String(x.id || '').toLowerCase() === String(id).toLowerCase()) || null;
    const hostRe = host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ownKey = new RegExp(`^canvas:${hostRe}:(?:c)?(\\d+)$`, 'i');
    Store.bulk(() => {
      for (const c of courses) {
        const { id: key, name } = courseMap.get(Number(c.id));
        const old = find(oldCourseKey(host, c.id));
        const prev = find(key) || old;
        const p = prev || {};
        const code = shortCode(c);
        const autoCode = String(c.course_code || name).trim().slice(0, 24);     // what earlier versions stored
        const next = {
          ...p,
          id: key,
          name: p.name && p.canvasName && p.name !== p.canvasName ? p.name : name,
          canvasName: name,
          code: p.code && p.code !== autoCode && p.code !== p.canvasCode ? p.code : code,
          canvasCode: code,
          term: p.term || (c.term && c.term.name ? String(c.term.name).slice(0, 40) : ''),
          instructor: p.instructor || '',
          colorHex: p.colorHex || null,
          termStart: p.termStart || null,
          termEnd: p.termEnd || null,
          meetingTimes: Array.isArray(p.meetingTimes) ? p.meetingTimes : [],
          meetingsBlockTime: p.meetingsBlockTime !== false,
          assessments: Array.isArray(p.assessments) ? p.assessments : [],
          workload: p.workload || { hoursPerWeek: 0, text: '' },
          strategy: p.strategy || { summary: '', tips: [], examPrepDays: 0, readBeforeClass: false },
          archived: prev ? !!prev.archived : isPastCourse(c, now),               // a finished course starts out of the way
          courseKeys: Array.from(new Set([...(p.courseKeys || []).filter((k) => !ownKey.test(String(k))), key])),
          sources: (Array.isArray(p.sources) ? p.sources : []).filter((x) => x && typeof x === 'object'),
        };
        const same = prev && prev.id === key && Object.keys(next).every((k) => k === 'updatedAt' || JSON.stringify(next[k]) === JSON.stringify(prev[k]));
        if (!same) Store.upsertCourse(next);
        if (old && String(old.id).toLowerCase() !== key.toLowerCase()) Store.removeCourse(old.id);
      }
    });
  }

  // ── staying up to date ──────────────────────────────────────────
  /* While the app is open and visible: every REFRESH_MIN minutes, and on coming back to it. Only for an
     account that is linked and whose calendar is still here (removing it stops this until you press Sync). */
  async function refreshIfDue() {
    try {
      const host = currentHost();
      if (!host || syncing || Date.now() < retryAt || document.hidden || navigator.onLine === false) return;
      const f = Feeds.get(feedID(host));
      if (!f || (f.lastSyncedAt && Date.now() - Date.parse(f.lastSyncedAt) < REFRESH_MIN * 60000)) return;
      retryAt = Date.now() + RETRY_MIN * 60000;
      await sync({ auto: true });
    } catch (err) { console.warn('Canvas: background sync', err && err.message); }
  }
  function startRefresh() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    setTimeout(refreshIfDue, 5000);
    setInterval(refreshIfDue, 60000);
    document.addEventListener('visibilitychange', refreshIfDue);
    window.addEventListener('focus', refreshIfDue);
    window.addEventListener('online', refreshIfDue);
  }

  startRefresh();

  return {
    probe, linked, currentHost, link, unlink, sync, isSyncing: () => !!syncing, errorText: friendlyError,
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
