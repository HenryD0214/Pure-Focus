/* fingerprint-demo.js: the small focus fingerprint on focus-fingerprint.html.
   Same rules as bestOf() in js/insights.js: a time, place or music needs two scored sessions,
   the highest average wins, and more sessions break a tie. Change them together. */
(() => {
  'use strict';
  const root = document.querySelector('[data-fingerprint]');
  if (!root) return;

  // when, part of day, place, music, starting rating
  const WEEK = [
    ['Mon 8 AM', 'Morning', 'Home', 'Piano', 5],
    ['Mon 3 PM', 'Afternoon', 'Library', 'Lo-Fi Beats', 9],
    ['Tue 4 PM', 'Afternoon', 'Café', 'Lo-Fi Beats', 7],
    ['Wed 9 AM', 'Morning', 'Library', 'Piano', 6],
    ['Wed 7 PM', 'Evening', 'Home', 'Lo-Fi Beats', 6],
    ['Thu 2 PM', 'Afternoon', 'Library', 'Jazz Café', 8],
    ['Fri 7 PM', 'Evening', 'Café', 'Piano', 5],
    ['Sat 10 AM', 'Morning', 'Home', 'Jazz Café', 5],
  ].map(([when, time, place, music, score]) => ({ when, time, place, music, score }));
  const DIMS = [['time', 'Best time of day'], ['place', 'Best place'], ['music', 'Best music']];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const mean = (a) => a.reduce((t, s) => t + s.score, 0) / a.length;
  const one = (x) => x.toFixed(1).replace(/\.0$/, '');

  function best(dim) {
    const groups = [...new Set(WEEK.map((s) => s[dim]))]
      .map((key) => ({ key, list: WEEK.filter((s) => s[dim] === key) }))
      .filter((g) => g.list.length >= 2)
      .map((g) => ({ ...g, avg: mean(g.list) }))
      .sort((a, b) => b.avg - a.avg || b.list.length - a.list.length);
    return { ...groups[0], others: mean(WEEK.filter((s) => s[dim] !== groups[0].key)) };
  }

  const list = el('ol', 'fp-week');
  const out = el('div', 'fp-out');
  out.setAttribute('role', 'status');
  const tiles = DIMS.map(([dim, label]) => {
    const tile = el('div', 'fp-tile');
    const value = el('strong'), sub = el('span', 'fp-sub');
    tile.append(el('span', 'fp-k', label), value, sub);
    out.append(tile);
    return { dim, value, sub };
  });

  function draw() {
    for (const t of tiles) {
      const b = best(t.dim);
      if (t.value.textContent !== b.key) t.value.textContent = b.key;
      t.sub.textContent = `Scored ${one(b.avg)} on average, ${one(b.others)} otherwise`;
    }
  }

  for (const s of WEEK) {
    const row = el('li', 'fp-row');
    const text = el('div', 'fp-row-text');
    text.append(el('b', null, s.when), el('span', null, `${s.place}, ${s.music}`));
    const range = el('input', 'mx-range');
    range.type = 'range'; range.min = '1'; range.max = '10'; range.step = '1'; range.value = String(s.score);
    range.setAttribute('aria-label', `Rating for ${s.when}, ${s.place}, ${s.music}`);
    const num = el('output', 'fp-num');
    const show = () => { num.textContent = range.value; range.style.setProperty('--v', `${(s.score - 1) / 9 * 100}%`); };
    range.addEventListener('input', () => { s.score = Number(range.value); show(); draw(); });
    show();
    row.append(text, range, num);
    list.append(row);
  }
  root.textContent = '';
  root.append(list, out);
  draw();
})();
