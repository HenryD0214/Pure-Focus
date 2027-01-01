/* Pure Focus Blocker — content script on purefocus.me (v2-guard §5.3.4).
   Relays {pf:'app', v:1} window messages to the background script and {pf:'ext', v:1} replies back.
   Trusts only messages from this window and this origin; caps lists and strings. */
(() => {
  'use strict';
  if (globalThis.pfBridgeStop) globalThis.pfBridgeStop();   // an older copy left behind by an extension update
  const VERSION = chrome.runtime.getManifest().version;
  const own = location.hostname.replace(/^www\./, '');
  const toPage = (msg) => { try { window.postMessage(Object.assign({ pf: 'ext', v: 1 }, msg), location.origin); } catch (_) {} };
  const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : null);
  const cleanList = (list) => (Array.isArray(list) ? list : []).slice(0, 500)
    .filter((e) => e && (e.kind === 'domain' || e.kind === 'url') && typeof e.value === 'string')
    .map((e) => ({ kind: e.kind, value: e.value.slice(0, 253) }))
    .filter((e) => { const h = e.value.split('/')[0].toLowerCase(); return h !== own && h !== 'www.' + own; });   // never Pure Focus itself
  function clean(d) {
    const out = { type: d.type, origin: location.origin };
    if (d.type === 'hello') return out;
    out.runID = str(d.runID, 80);
    if (typeof d.on === 'boolean') out.on = d.on;
    if (Array.isArray(d.list)) out.list = cleanList(d.list);
    if (d.type === 'focus') {
      out.phase = d.phase === 'break' ? 'break' : 'focus';
      out.paused = d.paused === true;
      out.endsAt = str(d.endsAt, 40);
      out.passes = Math.max(0, Math.min(5, Number(d.passes) || 0));
      const t = d.theme && typeof d.theme === 'object' ? d.theme : {};
      const col = (c) => (typeof c === 'string' && /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%/]+\)$/i.test(c.trim()) ? c.trim().slice(0, 40) : null);
      out.theme = { accent: col(t.accent), focus: col(t.focus) };
    }
    return out;
  }
  const onPage = (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const d = e.data;
    if (!d || d.pf !== 'app' || d.v !== 1 || !['hello', 'focus', 'stop'].includes(d.type)) return;
    // After an update or removal this copy is cut off from the extension and stays quiet.
    try {
      if (!chrome.runtime.id) return;
      if (d.type === 'hello') toPage({ type: 'hello', version: VERSION });
      chrome.runtime.sendMessage({ from: 'bridge', msg: clean(d) }).then((r) => { if (r && r.type) toPage(r); }).catch(() => {});
    } catch (_) {}
  };
  const onExt = (m) => { if (m && m.to === 'app' && m.msg && m.msg.type) toPage(m.msg); };
  window.addEventListener('message', onPage);
  chrome.runtime.onMessage.addListener(onExt);
  globalThis.pfBridgeStop = () => {
    window.removeEventListener('message', onPage);
    try { chrome.runtime.onMessage.removeListener(onExt); } catch (_) {}
  };
  toPage({ type: 'hello', version: VERSION });
})();
