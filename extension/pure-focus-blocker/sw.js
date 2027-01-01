/* Pure Focus Blocker — background script (Manifest V3 module; v2-guard §5.3).
   One source for Chrome, Firefox and Safari (scripts/build_blocker.py makes the three packages).
   Blocks the user's own list only while a Pure Focus timer runs in the web app (bridge.js relays it).
   Fail-open: nothing is blocked past the timer's planned end, whatever happens to the page.
   Stores only the list, the clock and per-session counts — never browsing history. */
import { GuardRules } from './rules.js';

const R = GuardRules;
const PASS_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const HIT_DEDUPE_MS = 3000;
const BLOCK_PAGE = chrome.runtime.getURL('blocked.html');
const APP_URL = 'https://purefocus.me/app.html';

// ── state (chrome.storage.local "pf"), updated one change at a time ──
function fresh() {
  return { v: 2, sources: {}, escapes: {}, passTask: {}, passesUsed: {}, stats: {}, origin: null, listKey: '', webTabs: [], front: null };
}
async function load() {
  const o = await chrome.storage.local.get('pf');
  // Safari hands back every empty object in the saved state as one shared object, so clearing old passes
  // also wiped the session. A copy gives each its own.
  return Object.assign(fresh(), o && o.pf && o.pf.v === 2 ? JSON.parse(JSON.stringify(o.pf)) : {});
}
let chain = Promise.resolve();
function update(fn) {
  const run = chain.then(async () => {
    const st = await load();
    const out = await fn(st);
    await chrome.storage.local.set({ pf: st });
    return out;
  });
  chain = run.catch(() => {});
  return run;
}

const sessionKey = (name, src) => name + ':' + (src && src.runID ? src.runID : 'run');
function liveSources(st, now) {
  return Object.keys(st.sources).filter((k) => { const s = st.sources[k]; return s && s.focusing && Date.parse(s.endsAt) > now; });
}
function passesLeft(st, now) {
  let left = 0;
  for (const k of liveSources(st, now)) {
    const s = st.sources[k];
    left = Math.max(left, Math.max(0, (Number(s.passes) || 0) - (st.passesUsed[sessionKey(k, s)] || 0)));
  }
  return left;
}
function bump(st, now, field) {
  for (const k of liveSources(st, now)) {
    const key = sessionKey(k, st.sources[k]);
    const o = st.stats[key] || (st.stats[key] = { hits: 0, escapes: 0, at: now });
    o[field] = (o[field] || 0) + 1;
    o.at = now;
  }
}
function prune(st, now) {
  for (const k of Object.keys(st.stats)) if (now - (st.stats[k].at || 0) > DAY_MS) delete st.stats[k];
  const live = new Set(liveSources(st, now).map((k) => sessionKey(k, st.sources[k])));
  for (const k of Object.keys(st.passesUsed)) if (!st.stats[k] && !live.has(k)) delete st.passesUsed[k];
  for (const d of Object.keys(st.escapes)) if (!(st.escapes[d] > now)) delete st.escapes[d];
  for (const d of Object.keys(st.passTask)) if (!st.escapes[d]) delete st.passTask[d];
}
function hostKey(entry) { return entry.kind === 'domain' ? entry.value : entry.value.slice(0, entry.value.indexOf('/')); }
function blockURL(entry, url) {
  return BLOCK_PAGE + '#' + encodeURIComponent(JSON.stringify({ d: hostKey(entry), u: url, k: entry.key }));
}
/* The listed entry a URL falls under right now, or null (no session, not listed, or a pass is running). */
function blockedBy(st, url) {
  const now = Date.now();
  const m = R.merge(st.sources, now);
  const e = m.active ? R.matches(url, m.entries) : null;
  return e && !(st.escapes[hostKey(e)] > now) ? e : null;
}
/* The entry key our own block page is showing for, or null. */
function blockPageKey(url) {
  if (!url || !url.startsWith(BLOCK_PAGE + '#')) return null;
  try { const k = JSON.parse(decodeURIComponent(url.slice(BLOCK_PAGE.length + 1))).k; return typeof k === 'string' ? k : null; } catch (_) { return null; }
}

// ── the network guarantee + tab sweep ──
async function apply(st, opts) {
  const now = Date.now();
  prune(st, now);
  const m = R.merge(st.sources, now);
  const desired = m.active ? R.buildRules(m.entries, st.escapes, now) : [];
  // A browser that refuses a rule must not lose the session: open tabs are still moved to the waiting page.
  try {
    const installed = await chrome.declarativeNetRequest.getDynamicRules();
    // Browsers hand rules back with their own key order and defaults, so compare ours with what we last set.
    const want = JSON.stringify(desired);
    if (want !== st.ruleKey || installed.length !== desired.length) {
      try {
        await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: installed.map((r) => r.id), addRules: desired });
      } catch (e) {
        // A browser that can't take the embedded-player rule (an older Safari) still gets the page rules.
        const pages = desired.filter((r) => r.id !== R.ID.FRAMES);
        if (pages.length === desired.length) throw e;
        await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: installed.map((r) => r.id), addRules: pages });
      }
      st.ruleKey = want;
    }
    st.ruleError = null;
  } catch (e) { st.ruleError = String(e).slice(0, 300); st.ruleKey = null; }
  if (m.active) chrome.alarms.create('pf-end', { when: Date.parse(m.endsAt) + 500 });
  else chrome.alarms.clear('pf-end');
  // Tabs already open on a listed site: when a session starts, the list grows, or a pass runs out.
  const listKey = m.active ? m.entries.map((e) => e.key).join('\n') : '';
  if (m.active && (listKey !== st.listKey || (opts && opts.sweep))) await sweep(st);
  st.listKey = listKey;
  return m;
}
async function block(st, tabId, entry, url) {
  const now = Date.now();
  try { await chrome.tabs.update(tabId, { url: blockURL(entry, url) }); } catch (_) { return; }
  // one visit can raise several navigation events
  const last = st.lastHit;
  if (!last || last.tab !== tabId || last.key !== entry.key || now - last.at > HIT_DEDUPE_MS) bump(st, now, 'hits');
  st.lastHit = { tab: tabId, key: entry.key, at: now };
}
async function sweep(st) {
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    if (!t.url) continue;   // a listed site playing in a background tab or picture-in-picture closes too
    const e = blockedBy(st, t.url);
    if (e) await block(st, t.id, e, t.url);
  }
}

// ── friendly page on navigation (the network rule is the guarantee; this shows a kind page instead of an error) ──
async function check(tabId, url) {
  if (!/^https?:/i.test(url || '')) return;
  if (!blockedBy(await load(), url)) return;
  await update(async (st) => { const e = blockedBy(st, url); if (e) await block(st, tabId, e, url); });
  broadcast();
}
const nav = chrome.webNavigation;
const onNav = (d) => { if (d.frameId === 0) check(d.tabId, d.url); };
nav.onBeforeNavigate.addListener(onNav);
if (nav.onHistoryStateUpdated) nav.onHistoryStateUpdated.addListener(onNav);   // not in Safari
nav.onErrorOccurred.addListener(onNav);
chrome.tabs.onUpdated.addListener((id, change) => { if (change.url) { check(id, change.url); reportFront(); } });

// ── the web app: state + front-tab key (feeds Focus Guard's "on a listed site") ──
function stateMsg(st) {
  const now = Date.now();
  const web = st.sources.web;
  const key = web ? sessionKey('web', web) : null;
  const stats = (key && st.stats[key]) || {};
  const m = R.merge(st.sources, now);
  const passes = {};   // running passes: when each ends, and whether the site is needed for the task
  for (const d of Object.keys(st.escapes)) if (st.escapes[d] > now) passes[d] = { until: st.escapes[d], task: !!st.passTask[d] };
  return { type: 'state', active: m.active, endsAt: m.endsAt, runID: web ? web.runID || null : null,
    hits: stats.hits || 0, escapes: stats.escapes || 0, passesUsed: (key && st.passesUsed[key]) || 0,
    taskPasses: stats.task || 0, driftPasses: stats.drift || 0, passes };
}
function tell(st, msg) {
  for (const id of st.webTabs) { try { Promise.resolve(chrome.tabs.sendMessage(id, { to: 'app', msg })).catch(() => {}); } catch (_) {} }
}
async function broadcast() {
  const st = await load();
  tell(st, stateMsg(st));
}
/* {type:'front', key}: the listed entry in the front tab (the site itself or our block page for it), else null. */
async function reportFront() {
  const st = await load();
  const live = liveSources(st, Date.now()).length > 0;
  if (!st.webTabs.length || (!live && st.front === null)) return;
  let key = null;
  if (live) {
    try {
      const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const win = t && chrome.windows ? await chrome.windows.get(t.windowId) : null;
      if (t && t.url && (!win || win.focused)) {
        const e = R.matches(t.url, R.merge(st.sources, Date.now()).entries);
        key = e ? e.key : blockPageKey(t.url);
      }
    } catch (_) {}
  }
  if (key === st.front) return;
  await update((s) => { s.front = key; });
  tell(st, { type: 'front', key });
}
async function onFrontTab(tabId) {
  try { const t = await chrome.tabs.get(tabId); await check(tabId, t.url); } catch (_) {}   // a tab the sweep left playing
  reportFront();
}
chrome.tabs.onActivated.addListener((a) => { onFrontTab(a.tabId); });
if (chrome.windows) chrome.windows.onFocusChanged.addListener(() => { reportFront(); });
nav.onCommitted.addListener((d) => { if (d.frameId === 0) reportFront(); });

// ── messages: bridge (web app), block page, popup ──
async function fromBridge(d, tab) {
  await update(async (st) => {
    if (!st.webTabs.includes(tab.id)) st.webTabs = st.webTabs.concat(tab.id).slice(-8);
    if (d.origin) st.origin = d.origin;
    if (typeof d.on === 'boolean') st.on = d.on;
    const cur = st.sources.web;
    if (d.type === 'focus') {
      st.sources.web = { focusing: true, phase: d.phase, paused: d.paused === true, endsAt: d.endsAt, runID: d.runID, list: d.list || [], passes: d.passes,
        theme: d.theme || {}, tabId: tab.id,
        startedAt: cur && cur.focusing && cur.runID === d.runID && cur.startedAt ? cur.startedAt : Date.now() };
    } else if (d.type === 'stop') {
      // A second Pure Focus tab without the timer must not end the first tab's session.
      const mine = !cur || !cur.focusing || cur.tabId === tab.id || !st.webTabs.includes(cur.tabId) || (d.runID && d.runID === cur.runID);
      if (mine) st.sources.web = Object.assign({}, cur, { focusing: false }, d.list ? { list: d.list } : {});
    }
    await apply(st);
  });
  if (d.type !== 'hello') broadcast();
  const st = await load();
  if (st.enable && d.type !== 'hello') { await update((s) => { s.enable = false; }); if (!d.on) tell(st, { type: 'enable' }); }
  reportFront();
  return stateMsg(await load());
}
/* An open Pure Focus tab's id, or null. */
async function appTab(st) {
  for (const id of st.webTabs.slice().reverse()) { try { if (await chrome.tabs.get(id)) return id; } catch (_) {} }
  return null;
}
/* Back to the Pure Focus tab (true), or a new one (false). */
async function openApp() {
  const id = await appTab(await load());
  if (id === null) { await chrome.tabs.create({ url: APP_URL }); return false; }
  const t = await chrome.tabs.update(id, { active: true });
  try { if (chrome.windows && t) await chrome.windows.update(t.windowId, { focused: true }); } catch (_) {}
  return true;
}
/* task: the person said the site is necessary for the task, so Focus Guard keeps that time in the zone. */
async function usePass(d, task) {
  const ok = await update(async (st) => {
    const now = Date.now();
    if (passesLeft(st, now) <= 0) return false;
    for (const k of liveSources(st, now)) { const key = sessionKey(k, st.sources[k]); st.passesUsed[key] = (st.passesUsed[key] || 0) + 1; }
    st.escapes[d] = now + PASS_MS;
    if (task) st.passTask[d] = true; else delete st.passTask[d];
    bump(st, now, 'escapes');
    bump(st, now, task ? 'task' : 'drift');
    chrome.alarms.create('pf-pass-' + d, { when: now + PASS_MS + 500 });
    await apply(st);
    return true;
  });
  broadcast();
  return { ok };
}
async function handle(m, sender) {
  if (!m || typeof m !== 'object') return null;
  if (m.from === 'bridge' && sender.tab && m.msg) return fromBridge(m.msg, sender.tab);
  const st = await load();
  const now = Date.now();
  const web = st.sources.web;
  const merged = R.merge(st.sources, now);
  const phase = merged.active && web ? web.phase : null;
  if (m.from === 'blocked') {
    if (m.type === 'info') {
      const waiting = merged.active && !(typeof m.d === 'string' && st.escapes[m.d] > now) && !!R.matches(m.u, merged.entries);
      return { active: waiting, phase, paused: !!(web && web.paused), endsAt: merged.endsAt, passesLeft: passesLeft(st, now),
        passes: (web && Number(web.passes)) || 0, theme: (web && web.theme) || {} };
    }
    if (m.type === 'pass' && typeof m.d === 'string') return usePass(m.d.slice(0, 253), m.why === 'task');
    if (m.type === 'app') { await openApp(); return { ok: true }; }
  }
  if (m.from === 'popup') {
    if (m.type === 'app' || m.type === 'list') {
      const opened = await openApp();
      if (m.type === 'list' && opened) tell(await load(), { type: 'list' });
      return { ok: true };
    }
    if (m.type === 'enable') {   // the switch lives in Pure Focus, so ask the page, or the next page that opens
      if (await appTab(st)) tell(st, { type: 'enable' });
      else { await update((s) => { s.enable = true; }); await openApp(); }
      return { ok: true };
    }
    const saved = R.merge({ web: { focusing: true, endsAt: new Date(now + 1000).toISOString(), list: web ? web.list : [] } }, now);
    return { active: merged.active, phase, paused: !!(merged.active && web && web.paused), endsAt: merged.endsAt, entries: saved.entries, passesLeft: passesLeft(st, now), origin: st.origin,
      on: st.on !== false, startedAt: web && web.startedAt ? web.startedAt : now };
  }
  return null;
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  handle(m, sender).then(reply, () => reply(null));
  return true;   // async reply
});

chrome.tabs.onRemoved.addListener((id) => { update((st) => { st.webTabs = st.webTabs.filter((x) => x !== id); }); });

// ── lifecycle: re-apply on every wake (so a missed alarm can never leave a site blocked) ──
chrome.alarms.onAlarm.addListener((a) => {
  update((st) => apply(st, { sweep: a.name.startsWith('pf-pass-') })).then(() => { broadcast(); reportFront(); }).catch(() => {});
});
function wake() { update((st) => apply(st)).catch(() => {}); }
chrome.runtime.onStartup.addListener(() => { update((st) => { st.webTabs = []; st.front = null; return apply(st); }).catch(() => {}); });
/* Connect Pure Focus tabs that were already open, so nobody has to reload after installing. */
chrome.runtime.onInstalled.addListener(async () => {
  wake();
  try {
    for (const t of await chrome.tabs.query({ url: 'https://purefocus.me/*' })) {
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['bridge.js'] }).catch(() => {});
    }
  } catch (_) {}
});
wake();
