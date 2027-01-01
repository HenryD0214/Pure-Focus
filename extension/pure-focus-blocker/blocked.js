/* Pure Focus Blocker — the friendly block page (v2-guard §5.3.5). Opened by the extension with
   #<json {d: domain, u: original URL, k: key}>; reopens the original page when the session ends. */
(() => {
  'use strict';
  let info = {};
  try { info = JSON.parse(decodeURIComponent(location.hash.slice(1))) || {}; } catch (_) { info = {}; }
  const d = typeof info.d === 'string' ? info.d.slice(0, 253) : 'This site';
  const u = typeof info.u === 'string' && /^https?:\/\//i.test(info.u) ? info.u : null;
  const $ = (id) => document.getElementById(id);
  const CIRC = 2 * Math.PI * 54;
  const startedAt = Date.now();
  let endsAt = null, lastMinute = null, done = false;
  document.title = d + ' can wait';
  $('title').textContent = d + ' can wait';

  const send = (msg) => chrome.runtime.sendMessage(Object.assign({ from: 'blocked', d, u }, msg));
  const fmtClock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  /* The site is allowed again. A tab in the background waits until you look at it, so nothing starts playing on its own. */
  function restore() {
    if (done) return;
    done = true;
    document.title = d;
    $('title').textContent = 'You can open ' + d + ' now';
    $('body').textContent = '';
    $('time').textContent = '0:00';
    $('passWrap').hidden = $('noPass').hidden = true;
    if (!u) return;
    const open = () => { $('body').textContent = 'Opening ' + d + '…'; setTimeout(() => location.replace(u), 1200); };
    if (document.visibilityState === 'visible') open();
    else document.addEventListener('visibilitychange', open, { once: true });
  }
  async function refresh() {
    let st = null;
    try { st = await send({ type: 'info' }); } catch (_) { st = null; }
    if (!st || done) return;
    if (st.theme && st.theme.accent) document.documentElement.style.setProperty('--accent', st.theme.accent);
    if (st.theme && st.theme.focus) document.documentElement.style.setProperty('--focus', st.theme.focus);
    if (!st.active) { restore(); return; }
    endsAt = st.paused ? null : Date.parse(st.endsAt);
    const brk = st.phase === 'break';
    if (st.paused) {
      $('time').textContent = 'Paused';
      $('body').textContent = (brk ? 'Your break is paused.' : 'Your focus session is paused.') + ' This site stays closed until the timer ends.';
    } else {
      $('body').textContent = (brk ? 'You’re on a break until ' : 'You’re in a focus session until ') + fmtClock(endsAt) + '.';
    }
    const left = st.passesLeft || 0;
    $('passWrap').hidden = left <= 0;
    $('noPass').hidden = left > 0;
    $('passCap').textContent = 'Press and hold one to open it for 5 minutes. ' + left + (left === 1 ? ' pass' : ' passes') + ' left this session.';
    $('noPass').textContent = (!st.passes ? 'Passes are turned off.' : st.passes === 1 ? 'You’ve used your pass for this session.' : 'You’ve used your passes for this session.') +
      ' This tab opens the site again when the timer ends.';
    tick();
  }
  function tick() {
    if (!endsAt || done) return;
    const rem = Math.max(0, endsAt - Date.now());
    const m = Math.floor(rem / 60000), s = Math.floor((rem % 60000) / 1000);
    $('time').textContent = m + ':' + String(s).padStart(2, '0');
    $('arc').style.strokeDashoffset = String(CIRC * (1 - Math.min(1, rem / Math.max(1, endsAt - startedAt))));
    if (m !== lastMinute) { lastMinute = m; $('live').textContent = m + (m === 1 ? ' minute' : ' minutes') + ' left'; }
    if (rem <= 0) refresh();
  }

  $('back').addEventListener('click', () => { send({ type: 'app' }).catch(() => {}); });

  // press-and-hold 1.2 s (pointer, Space or Enter); releasing early cancels
  const HOLD = 1200, RING = 2 * Math.PI * 9;
  function holdButton(btn) {
    const fill = btn.querySelector('.fill');
    let start = null, raf = null;
    function step() {
      if (start == null) return;
      const p = Math.min(1, (performance.now() - start) / HOLD);
      fill.style.strokeDashoffset = String(RING * (1 - p));
      if (p >= 1) { start = null; spend(); return; }
      raf = requestAnimationFrame(step);
    }
    function begin(e) { if (e) e.preventDefault(); if (start != null || done) return; start = performance.now(); raf = requestAnimationFrame(step); }
    function cancel() { start = null; cancelAnimationFrame(raf); fill.style.strokeDashoffset = String(RING); }
    async function spend() {
      const r = await send({ type: 'pass', why: btn.dataset.why }).catch(() => null);
      if (r && r.ok && u) { done = true; location.replace(u); } else { cancel(); refresh(); }
    }
    btn.addEventListener('pointerdown', begin);
    ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((t) => btn.addEventListener(t, cancel));
    btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) begin(); } });
    btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') cancel(); });
    btn.addEventListener('click', (e) => e.preventDefault());
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  document.querySelectorAll('.hold').forEach(holdButton);

  chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes.pf) refresh(); });
  refresh();
  setInterval(tick, 1000);
  setInterval(refresh, 30000);
})();
