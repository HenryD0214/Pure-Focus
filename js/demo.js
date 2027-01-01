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

  /* What the sign-up window says, by what the person reached for: title, lead, button, and the
     screenshot beside it (assets/screens/app-<pic>-<scheme>.webp). Say what they get and why it is
     worth having, never what the demo lacks. All of it must be true of a free account, not Pro. */
  const TOPICS = {
    account: ['Make every session count.', 'Build a streak, level up and pick up where you left off on any device.', 'Create my free account', 'streak'],
    reports: ['See what your focus adds up to.', 'Watch your hours grow day by day, and see which work gets your time.', 'Show me my report', 'reports'],
    settings: ['Make it feel like yours.', 'Choose your sounds and alarm, go light or dark, and set up the app the way you like to work.', 'Set up my space', 'timer'],
    music: ['Find the sound that keeps you going.', 'Get more lo-fi, jazz, piano and ambient music, picked to stay in the background while you work.', 'Unlock more music', 'timer'],
    tunes: ['Find your focus sound.', 'Play every beat, pulse and soundscape, from steady rain to a crackling fire.', 'Unlock every sound', 'timer'],
    mixer: ['Build a sound that’s all yours.', 'The mixer, 3D sound and soundscape presets come with Focus Pro. Create your free account first, then add Pro whenever you’re ready.', 'Create my free account', 'timer'],
    scenes: ['Work somewhere beautiful.', 'Study under the northern lights, by the sea or above the clouds. Every scene is yours, free.', 'Unlock every scene', 'timer'],
    guard: ['Catch yourself before you drift.', 'Focus Guard gives you a gentle nudge when your attention wanders, so one quick check doesn’t become twenty minutes.', 'Turn on Focus Guard', 'timer'],
    rewards: ['Turn studying into a streak.', 'Earn XP, finish daily quests, level up and see how you compare with friends.', 'Start my streak', 'streak'],
    calendar: ['See your whole week in one place.', 'Bring in Canvas, Google and your other calendars, and plan focus time around your classes.', 'Connect my calendar', 'calendar'],
    invite: ['A friend invited you to focus.', 'Create your free account and keep each other going. Your friend will see your first name and how your first sessions add up.', 'Accept the invite', 'streak'],
    session: ['Don’t let that session go to waste.', 'Save it to your account, start your streak and watch your focus time grow.', 'Save my session', 'streak'],
    pro: ['Your best focus starts here.', 'Create your free account first. You can add Focus Pro to it whenever you’re ready.', 'Create my free account', 'reports'],
  };

  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.4 10V7.6a3.6 3.6 0 0 1 7.2 0V10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

  const on = () => active;
  const allows = (kind, id) => !active || !PARTS[kind] || PARTS[kind].has(String(id || ''));
  function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  function ask(topic) {
    if (!active) return;
    const [title, lead, cta, pic] = TOPICS[topic] || TOPICS.account;
    if (typeof AuthGate !== 'undefined' && AuthGate.ask) AuthGate.ask({ title, lead, cta, pic });
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function signUpButton(topic, cls, label) {
    const b = el('button', cls || 'btn btn-primary', label || TOPICS[topic][2]);
    b.type = 'button';
    b.addEventListener('click', (e) => { e.stopPropagation(); ask(topic); });
    return b;
  }

  // ── reminders ──

  const added = [];
  function add(node, place) { place(node); added.push(node); return node; }

  const focusSessions = () => Store.sessions().filter((s) => s.mode === 'focus');
  const minutesOf = (list) => Math.round(list.reduce((n, s) => n + s.minutes, 0));
  const span = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`);

  // The sidebar card talks about what they have already done, once there is something to keep.
  let sideText = null;
  function syncSide() {
    if (!active || !sideText) return;
    const min = minutesOf(focusSessions());
    const tasks = Store.tasks().length;
    const [title, text] = min > 0
      ? [`${span(min)} focused. Keep it!`, 'So far it’s saved only in this browser. Create a free account and start your streak.']
      : tasks > 0
        ? ['Nice, you’ve got a plan', 'So far it’s saved only in this browser. Create a free account and take it anywhere.']
        : ['Your focus, all in one place', 'Get every scene, more music, streaks and your calendars. It’s free.'];
    sideText.title.textContent = title;
    sideText.text.textContent = text;
  }
  function sideCard() {
    const goal = document.getElementById('side-goal-root');
    if (!goal) return;
    const c = el('div', 'demo-side');
    sideText = { title: el('strong'), text: el('p') };
    c.append(sideText.title, sideText.text, signUpButton('account', 'btn btn-primary btn-sm', 'Create free account'));
    add(c, (n) => goal.before(n));
    syncSide();
  }

  // The sidebar is a drawer on small screens, so the reminder needs its own place there.
  function topPill() {
    const b = signUpButton('account', 'btn btn-primary btn-sm demo-pill', 'Create free account');
    add(b, (n) => document.body.append(n));
  }

  let doneCard = null;
  function closeDone() { if (doneCard) { doneCard.remove(); doneCard = null; } }
  function sessionDone() {
    if (!active) return;
    closeDone();
    const list = focusSessions();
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
    c.append(el('h2', '', min ? `Nice work! ${min} ${min === 1 ? 'minute' : 'minutes'} focused.` : 'Nice work!'),
      el('p', '', list.length > 1
        ? `You’re on a roll: ${list.length} sessions so far. Save them all and watch your progress build.`
        : 'Save it, start your first streak and earn XP for the work you just did.'),
      signUpButton('session'), el('span', 'demo-fine', 'Free. No card needed.'), later);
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
    const head = el('h2', '', title);
    card.append(ic, head, text, signUpButton(topic), el('span', 'demo-fine', 'Free. No card needed.'));
    layer.append(card);
    host.append(layer);
    return { head, text, undo() {
      layer.remove();
      host.classList.remove('demo-host');
      nodes.forEach((n) => { n.classList.remove('demo-blur'); n.inert = false; });
    } };
  }

  const undo = [];
  let report = null;
  function syncReport() {
    if (!active || !report) return;
    const weekAgo = Date.now() - 7 * 864e5;
    const min = minutesOf(focusSessions().filter((s) => new Date(s.end) > weekAgo));
    report.head.textContent = min ? `You focused for ${span(min)} this week` : 'See your focus add up';
    report.text.textContent = min
      ? 'Your report is ready. See your days, your streak and where your time went.'
      : 'Every session builds your report: your days, your streak and where your time goes.';
  }

  function lockPages() {
    const reports = document.getElementById('view-reports');
    if (reports) {
      const l = lock(reports, Array.from(reports.children), 'reports', '', '');
      undo.push(l.undo);
      report = l;
      syncReport();
    }
    const groups = Array.from(document.querySelectorAll('#view-settings .settings-group:not([data-group="timer"])'));
    const first = groups.find((g) => !g.hidden);
    if (first) {
      undo.push(lock(first, Array.from(first.children), 'settings', 'Make it feel like yours', 'Pick your sounds and alarm, go light or dark, connect your calendars and let Focus Guard keep you on track.').undo);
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
    Store.on('change', () => { syncReport(); syncSide(); });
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
    report = null; sideText = null;
    for (const fn of Array.from(listeners)) { try { fn(); } catch (err) { console.error('Demo listener failed', err); } }
  }

  return { on, ask, allows, onChange, init, end };
})();
