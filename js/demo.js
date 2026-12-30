/* ═══════════════════════════════════════════════════════════════════════
   demo.js — the demo version: the app before anyone signs up

   A first-time visitor gets the real app with less in it, not a sign-in window.
   The first inline script in app.html decides: a browser that has never held an
   account starts with html.pf-demo; one that has starts with html.auth-locked and
   the sign-in gate, as before.

   Works in the demo: the timer and its settings, tasks, the whole calendar (all saved
   in this browser under the guest profile, js/profile.js), one track per genre, three
   Focus Tones and three scenes. Everything else asks for a free account. Signing up
   moves the guest's tasks, sessions and calendar into the account (Cloud.linkProfile).

   Demo.on()            → is this the demo?
   Demo.ask(topic)      → opens the sign-up window with copy for that topic
   Demo.allows(kind, id)→ 'track' | 'tune' | 'scene': is it part of the demo?
   Demo.onChange(fn)    → fn() when the demo ends
   Demo.end()           → signed in (js/auth-gate.js)
   ═══════════════════════════════════════════════════════════════════════ */
const Demo = (() => {
  'use strict';

  const root = document.documentElement;
  let active = root.classList.contains('pf-demo');
  const listeners = new Set();

  // One per genre. Each is also in Audio's FREE_TRACKS, so it has a file in assets/music/free/.
  const TRACKS = new Set(['hz-tranquil-mindscape', 'km-sincerely', 'km-bossa-antigua', 'km-dreamer',
    'km-satie-gymnopedie-1', 'km-deliberate-thought', 'km-cherry-blossom', 'km-what-is-love', 'km-wisps-of-whorls']);
  const TUNES = new Set(['binaural-alpha-10', 'isochronic-theta-6', 'color-pink-rain']);   // one per kind
  const SCENES = new Set(['', 'rainy-window', 'misty-forest', 'fireplace']);
  const PARTS = { track: TRACKS, tune: TUNES, scene: SCENES };

  const TOPICS = {
    account: ['Keep your focus going.', 'A free account saves your tasks and sessions and brings them to every device.'],
    reports: ['See your focus report.', 'Your sessions are already counted. Sign up free to see your days, streak and type of work.'],
    settings: ['Make it yours.', 'Alarms, sounds, the look of the app and more come with a free account.'],
    music: ['Get more music.', 'The demo has one track in each genre. A free account has 28.'],
    tunes: ['Get every Focus Tone.', 'A free account opens all the beats, pulses and soundscapes, and lets you make your own.'],
    scenes: ['Open every scene.', 'A free account includes all the backgrounds.'],
    guard: ['Stay on task.', 'Focus Guard checks in when you drift away. It comes with a free account.'],
    rewards: ['Make your focus count.', 'Streaks, levels, daily quests and friends come with a free account.'],
    calendar: ['Connect your calendars.', 'Bring in Google, Canvas and other calendars with a free account.'],
    session: ['Keep this session.', 'Sign up free and the focus time you just finished comes with you.'],
    pro: ['Start with a free account.', 'Focus Pro is tied to your account, so sign up free first.'],
  };

  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.4 10V7.6a3.6 3.6 0 0 1 7.2 0V10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

  const on = () => active;
  const allows = (kind, id) => !active || !PARTS[kind] || PARTS[kind].has(String(id || ''));
  function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  function ask(topic) {
    if (!active) return;
    const [title, lead] = TOPICS[topic] || TOPICS.account;
    if (typeof AuthGate !== 'undefined' && AuthGate.ask) AuthGate.ask(title, lead);
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function signUpButton(topic, cls) {
    const b = el('button', cls || 'btn btn-primary', 'Sign up free');
    b.type = 'button';
    b.addEventListener('click', (e) => { e.stopPropagation(); ask(topic); });
    return b;
  }

  // ── reminders ──

  const added = [];
  function add(node, place) { place(node); added.push(node); return node; }

  function sideCard() {
    const goal = document.getElementById('side-goal-root');
    if (!goal) return;
    const c = el('div', 'demo-side');
    c.append(el('strong', '', 'You’re using the demo'),
      el('p', '', 'Your tasks are saved in this browser only. A free account keeps them everywhere.'),
      signUpButton('account', 'btn btn-primary btn-sm'));
    add(c, (n) => goal.before(n));
  }

  // The sidebar is a drawer on small screens, so the reminder needs its own place there.
  function topPill() {
    const b = signUpButton('account', 'btn btn-primary btn-sm demo-pill');
    add(b, (n) => document.body.append(n));
  }

  let doneCard = null;
  function closeDone() { if (doneCard) { doneCard.remove(); doneCard = null; } }
  function sessionDone() {
    if (!active) return;
    closeDone();
    const list = Store.sessions().filter((s) => s.mode === 'focus');
    const last = list.reduce((a, b) => (!a || new Date(b.end) > new Date(a.end) ? b : a), null);
    const min = last ? Math.max(1, Math.round(last.minutes)) : 0;
    const c = el('section', 'demo-done');
    c.setAttribute('role', 'status');
    const later = el('button', 'btn btn-glass', 'Take my break');
    later.type = 'button';
    later.addEventListener('click', () => {
      closeDone();
      if (!Timer.isRunning() && Timer.mode() !== 'focus') Timer.start();
    });
    c.append(el('h2', '', min ? `${min} ${min === 1 ? 'minute' : 'minutes'} done` : 'Session done'),
      el('p', '', 'Sign up free to keep this session, start a streak and see your focus report.'),
      signUpButton('session'), later);
    // Over the ring only: the session's rating and check-in stay in reach below it.
    (document.querySelector('#view-focus .timer-card') || document.body).append(c);
    doneCard = c;
  }

  // ── locked pages ──

  /* Blurs `nodes` and takes them out of reach; `host` carries the card. */
  function lock(host, nodes, topic, title, desc) {
    host.classList.add('demo-host');
    nodes.forEach((n) => { n.classList.add('demo-blur'); n.inert = true; });
    const layer = el('div', 'demo-lock');
    const card = el('div', 'demo-lock-card');
    const ic = el('span', 'pf-lock-ic');
    ic.innerHTML = LOCK;
    const text = el('p', '', desc);
    card.append(ic, el('h2', '', title), text, signUpButton(topic));
    layer.append(card);
    host.append(layer);
    return { text, undo() {
      layer.remove();
      host.classList.remove('demo-host');
      nodes.forEach((n) => { n.classList.remove('demo-blur'); n.inert = false; });
    } };
  }

  const undo = [];
  let reportText = null;
  function syncReport() {
    if (!active || !reportText) return;
    const weekAgo = Date.now() - 7 * 864e5;
    const min = Math.round(Store.sessions().filter((s) => s.mode === 'focus' && new Date(s.end) > weekAgo)
      .reduce((n, s) => n + s.minutes, 0));
    const time = min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`;
    reportText.textContent = min
      ? `You focused for ${time} in the last 7 days. Sign up free to see your days, streak and type of work.`
      : 'Finish a focus session and it is counted here. Sign up free to see your days, streak and type of work.';
  }

  function lockPages() {
    const reports = document.getElementById('view-reports');
    if (reports) {
      const l = lock(reports, Array.from(reports.children), 'reports', 'Your focus report', '');
      l.undo && undo.push(l.undo);
      reportText = l.text;
      syncReport();
    }
    const groups = Array.from(document.querySelectorAll('#view-settings .settings-group:not([data-group="timer"])'));
    const first = groups.find((g) => !g.hidden);
    if (first) {
      undo.push(lock(first, Array.from(first.children), 'settings', 'Make it yours', 'Sounds, the look of the app, Focus Guard and calendar connections come with a free account.').undo);
      groups.filter((g) => g !== first).forEach((g) => {
        g.classList.add('demo-blur'); g.inert = true;
        undo.push(() => { g.classList.remove('demo-blur'); g.inert = false; });
      });
    }
  }

  // ── single controls that need an account: caught before their own click handler ──

  const GATED = [
    ['[data-pro-open]', 'pro'],
    ['#account-root button', 'account'],
    ['#guard-chip', 'guard'],
    ['#side-goal-root button, .pf-hud', 'rewards'],
  ];
  function onClick(e) {
    if (!active || !(e.target instanceof Element)) return;
    const hit = GATED.find(([sel]) => e.target.closest(sel));
    const chip = !hit && e.target.closest('.settings-chip');
    if (!hit && !(chip && chip.dataset.target !== 'timer')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    ask(hit ? hit[1] : 'settings');
  }

  // ── start / end ──

  /* After every module has built its UI (js/app.js). */
  function init() {
    if (!active) return;
    sideCard();
    topPill();
    lockPages();
    document.addEventListener('click', onClick, true);
    Store.on('focus:completed', sessionDone);
    Store.on('change', syncReport);
    Timer.on('start', closeDone);
  }

  function end() {
    if (!active) return;
    active = false;
    root.classList.remove('pf-demo');
    document.removeEventListener('click', onClick, true);
    closeDone();
    added.forEach((n) => n.remove());
    undo.forEach((fn) => fn());
    reportText = null;
    for (const fn of Array.from(listeners)) { try { fn(); } catch (err) { console.error('Demo listener failed', err); } }
  }

  return { on, ask, allows, onChange, init, end };
})();
