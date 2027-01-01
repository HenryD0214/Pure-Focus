/* guard-demo.js: the Focus Guard demo on the homepage (#guard). One made-up 25 minute session in three steps:
   a listed site is closed, the question after time away, and what the answer does to the time in the zone.
   Wording and arithmetic follow js/guard.js (gapText, gapButtons) and js/insights-core.js (zoneParts, zoneRatio). */
(() => {
  'use strict';

  const root = document.querySelector('[data-guard]');
  if (!root) return;

  const SESSION = [['zone', 9], ['idle', 1], ['zone', 3], ['away', 5], ['zone', 7]];    // minutes, in order
  let answer = null;               // null: not answered · true: working · false: drifted

  const steps = Array.from(root.querySelectorAll('[role="tab"]'));
  const panels = Array.from(root.querySelectorAll('[role="tabpanel"]'));
  const address = root.querySelector('.gd-address');

  function show(i, focus) {
    steps.forEach((b, n) => { b.setAttribute('aria-selected', String(n === i)); b.tabIndex = n === i ? 0 : -1; });
    panels.forEach((p, n) => { p.hidden = n !== i; });
    address.textContent = i ? 'purefocus.me' : 'youtube.com';
    if (i === 2) result();
    if (focus) steps[i].focus({ preventScroll: true });
  }

  function result() {
    const sum = (kind) => SESSION.reduce((n, [k, m]) => n + (k === kind ? m : 0), 0);
    const away = sum('away');
    const zone = sum('zone') + (answer ? away : 0);
    const drifted = sum('idle') + (answer === false ? away : 0);
    const unchecked = answer === null ? away : 0;
    root.querySelector('.gd-percent').textContent = `${Math.round(zone / (zone + drifted) * 100)}%`;
    const bar = root.querySelector('.gd-bar');
    bar.replaceChildren(...SESSION.map(([kind, m]) => {
      const n = document.createElement('span');
      const is = kind === 'away' ? (answer === null ? 'unchecked' : answer ? 'zone' : 'drift') : kind === 'idle' ? 'drift' : 'zone';
      n.className = `is-${is}`;
      n.style.flexGrow = m;
      return n;
    }));
    for (const [cls, n] of [['zone', zone], ['drift', drifted], ['unchecked', unchecked]]) root.querySelector(`[data-min="${cls}"]`).textContent = `${n} min`;
    root.querySelector('.gd-unchecked').hidden = !unchecked;
    root.querySelector('.gd-why').textContent = answer === null ? 'Five minutes away with no answer. They stay out of the score.'
      : answer ? 'You were working in another tab, so those five minutes count.' : 'You drifted for five minutes, so they don’t count.';
    root.querySelectorAll('.gd-flip [data-answer]').forEach((b) => b.setAttribute('aria-pressed', String(answer === (b.dataset.answer === 'work'))));
  }

  steps.forEach((b, i) => {
    b.addEventListener('click', () => show(i));
    b.addEventListener('keydown', (e) => {
      const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: steps.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      show((to + steps.length) % steps.length, true);
    });
  });
  root.querySelector('.gd-back').addEventListener('click', () => show(1, true));
  root.querySelectorAll('[data-answer]').forEach((b) => b.addEventListener('click', () => {
    answer = b.dataset.answer === 'work';
    if (panels[1].hidden) result(); else show(2, true);
  }));
  show(0);
})();
