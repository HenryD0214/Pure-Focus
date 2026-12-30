/* guides.js: the small tools on the guide pages.
   Rules here mirror the app: js/calendar-tasks.js (PUREFOCUS: events),
   js/assignments.js (when due work appears) and js/engagement.js (XP).
   Change them together. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const set = (root, name, text) => { const n = $(`[data-out="${name}"]`, root); if (n) n.textContent = text; };
  const plural = (n, one) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;
  const hm = (min) => {
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };

  // ── contents list: mark the section being read ──
  const toc = new Map($$('.toc a').map((a) => [a.hash.slice(1), a]));
  if (toc.size && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      toc.forEach((a) => a.classList.remove('is-current'));
      toc.get(e.target.id).classList.add('is-current');
    }), { rootMargin: '-20% 0px -70% 0px' });
    toc.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  // ── tabs: every panel is readable without JavaScript ──
  $$('[data-tabs]').forEach((box) => {
    const panels = $$('.panel', box);
    const bar = document.createElement('div');
    bar.className = 'tabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', box.dataset.tabs);
    const btns = panels.map((p) => {
      const b = document.createElement('button');
      b.type = 'button'; b.id = `tab-${p.id}`; b.textContent = p.dataset.name;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', p.id);
      p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id);
      bar.append(b);
      return b;
    });
    const show = (i, focus) => {
      btns.forEach((b, n) => { b.setAttribute('aria-selected', String(n === i)); b.tabIndex = n === i ? 0 : -1; panels[n].hidden = n !== i; });
      if (focus) btns[i].focus();
    };
    btns.forEach((b, i) => {
      b.addEventListener('click', () => show(i));
      b.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { e.preventDefault(); show((i + d + btns.length) % btns.length, true); }
      });
    });
    panels[0].before(bar);
    const fromHash = () => {
      const i = panels.findIndex((p) => `#${p.id}` === location.hash);
      if (i >= 0) { show(i); panels[i].scrollIntoView(); }
    };
    show(0); fromHash();
    window.addEventListener('hashchange', fromHash);
  });

  // ── Canvas: where an assignment shows up, by days until it is due ──
  const due = $('#tool-due');
  if (due) {
    const slider = $('input', due);
    const draw = () => {
      const n = Number(slider.value);
      set(due, 'days', n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
      set(due, 'where', n === 0 ? 'Today’s Tasks' : n <= 2 ? 'Upcoming' : 'Calendar');
      set(due, 'why', n === 0 ? 'It is at the top of your list with a “Due today” label, ready to start.'
        : n <= 2 ? 'It is already a task, folded under Upcoming in the same panel. You can start it early.'
        : `It is on your calendar on its due date. It becomes a task by itself in ${plural(n - 2, 'day')}.`);
    };
    slider.addEventListener('input', draw); draw();
  }

  // ── Google: type an event, see the task ──
  const ev = $('#tool-event');
  if (ev) {
    const PREFIX = /^\s*pure\s*focus\s*[:：]\s*/i;
    const field = (text, names) => {
      const m = new RegExp(`^[\\s\\-•*]*(?:${names})\\s*[:=][ \\t]*(.*)$`, 'im').exec(text);
      return m ? m[1].trim() : '';
    };
    const mins = (v) => { const [h, m] = String(v || '0:0').split(':').map(Number); return h * 60 + m; };
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const draw = () => {
      const title = $('[name=title]', ev).value, desc = $('[name=desc]', ev).value;
      const focus = Number($('[name=focus]', ev).value);
      const len = mins($('[name=end]', ev).value) - mins($('[name=start]', ev).value);
      const ok = PREFIX.test(title);
      $('[data-yes]', ev).hidden = !ok; $('[data-no]', ev).hidden = ok;
      if (!ok) return;
      const n = len > 0 ? Math.min(12, Math.max(1, Math.round(len / focus))) : 1;
      const type = field(desc, 'type of work|work type|task type|type|category').split(',')[0];
      const place = field(desc, 'location|place|focus spot');
      set(ev, 'title', title.replace(PREFIX, '').trim() || 'Untitled');
      set(ev, 'meta', [type && cap(type), place && cap(place)].filter(Boolean).join(' · ') || 'No type or location yet');
      set(ev, 'est', plural(n, 'session'));
      set(ev, 'math', len > 0 ? `${len} ÷ ${focus} = ${(len / focus).toFixed(1).replace('.0', '')}` : 'The end is before the start');
    };
    ev.addEventListener('input', draw); draw();
  }

  // ── Students: hours of work into sessions and days ──
  const plan = $('#tool-plan');
  if (plan) {
    const v = (n) => Number($(`[name=${n}]`, plan).value);
    const draw = () => {
      const hours = v('hours'), len = v('len'), per = v('per');
      const n = Math.ceil(hours * 60 / len);
      const days = Math.ceil(n / per);
      const first = Math.min(n, per);
      let brk = 0; for (let i = 1; i < first; i++) brk += i % 4 === 0 ? 15 : 5;
      set(plan, 'hours', hm(hours * 60)); set(plan, 'len', `${len} min`); set(plan, 'per', String(per));
      set(plan, 'n', plural(n, 'session'));
      set(plan, 'days', days === 1 ? 'You can finish it in one day.' : `Start at least ${days} days before it is due.`);
      set(plan, 'day', hm(first * len + brk));
      set(plan, 'brk', hm(brk));
      set(plan, 'est', n > 12 ? 'Split it into parts first' : `Set the task to ${n}`);
    };
    plan.addEventListener('input', draw); draw();
  }

  // ── Rewards: XP for a day ──
  const xp = $('#tool-xp');
  if (xp) {
    const LEVELS = [0, 250, 1000, 2450, 4750, 8050, 12450, 18050, 25000, 33400, 43350];
    const v = (n) => Number($(`[name=${n}]`, xp).value);
    const on = (n) => $(`[name=${n}]`, xp).checked;
    const streakPct = (d) => (d >= 60 ? 25 : d >= 30 ? 20 : d >= 14 ? 15 : d >= 7 ? 10 : d >= 3 ? 5 : 0);
    const draw = () => {
      const n = v('n'), len = v('len'), streak = v('streak'), pct = streakPct(streak);
      let before = 0, focus = 0, finish = 0, rate = 0, total = 0;
      for (let i = 0; i < n; i++) {
        const full = Math.max(0, Math.min(before + len, 300) - before);
        const half = Math.max(0, Math.min(before + len, 480) - Math.max(before, 300));
        const base = full * 10 + half * 5;
        const tired = before < 300 ? 1 : before < 480 ? 0.5 : 0;
        const done = Math.floor(Math.min(2 * len, 100) * tired), rated = on('rate') ? Math.floor(20 * tired) : 0;
        const combo = on('breaks') ? Math.min(i * 5, 20) : 0;
        focus += base; finish += done; rate += rated;
        total += Math.floor((base + done + rated) * (100 + pct) * (100 + combo) / 10000);
        before += len;
      }
      const goal = on('goal') && before >= 120 ? 240 : 0;
      const bonus = total - focus - finish - rate;
      total += goal;
      let level = 1; while (level < LEVELS.length && total * 7 >= LEVELS[level]) level++;
      set(xp, 'n', String(n)); set(xp, 'len', `${len} min`); set(xp, 'streak', plural(streak, 'day'));
      set(xp, 'total', `${total.toLocaleString('en-US')} XP`);
      set(xp, 'focus', focus.toLocaleString('en-US')); set(xp, 'finish', finish.toLocaleString('en-US'));
      set(xp, 'rate', String(rate)); set(xp, 'bonus', `+${bonus.toLocaleString('en-US')}`);
      set(xp, 'goalxp', on('goal') && !goal ? 'needs 2 h of focus' : String(goal));
      set(xp, 'level', `Seven days like this earns ${(total * 7).toLocaleString('en-US')} XP. From zero, that is level ${level}.`);
    };
    xp.addEventListener('input', draw); draw();
  }
})();
