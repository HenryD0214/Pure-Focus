/* ═══════════════════════════════════════════════════════════════════════
   spatial-ui.js — the spatial mixer: drag each sound of a custom focus beat to where it
   should come from

   A view from above: You in the middle, front at the top. Every sound of the tune is a round
   picture on the stage and a row beside it. Sounds at You sit on the ring around the head.
   What a place does to the sound is js/spatial.js; js/audio.js plays and saves it
   (setMixPlace). js/tunes.js owns the dialog and calls mount / unmount / sync.
   ═══════════════════════════════════════════════════════════════════════ */
const SpatialMixer = (() => {
  'use strict';

  let ui = null;            // { el, icon, tune, play, done } from tunes.js
  let dom = null;
  let t = null;             // the custom tune; its layers hold the volumes and places being set
  let picked = '';          // key of the selected layer
  let drag = null;          // {key, id, moved}
  let past = [];            // places before each change, for Undo
  let frame = 0;

  const layer = (key) => t.layers.find((l) => l.key === key);
  const playing = () => { const c = Audio.currentTrack(); return !!c && c.id === t.id && Audio.isMusicPlaying(); };

  // "Behind you, to the left · far"
  function words(p) {
    if (Spatial.isCentre(p)) return 'At you';
    const a = (Math.atan2(p[0], p[1]) * 180 / Math.PI + 360) % 360;
    const where = ['In front of you', 'In front, to the right', 'To your right', 'Behind you, to the right', 'Behind you', 'Behind you, to the left', 'To your left', 'In front, to the left'][Math.round(a / 45) % 8];
    const d = Spatial.distance(p);
    const far = d < 0.3 ? 'close' : d < 0.7 ? 'nearby' : 'far away';
    return p[2] ? `Slowly circling you · ${far}` : `${where} · ${far}`;
  }

  // ---------- changes ----------

  const snapshot = () => t.layers.map((l) => [l.key, l.pos.slice()]);
  function remember(before) {
    past.push(before || snapshot());
    if (past.length > 30) past.shift();
    dom.undo.disabled = false;
  }

  // Changes are stored with the saved beat, so there has to be one.
  const keep = () => { if (ui.keep && !Audio.isSavedCustom(t.id)) ui.keep(); };

  function place(key, p) {
    keep();
    Audio.setMixPlace(t, key, p);
    draw();
  }

  function setAll(list) { keep(); for (const [key, p] of list) if (String(layer(key).pos) !== String(p)) Audio.setMixPlace(t, key, p); draw(); }

  function undo() {
    const last = past.pop();
    dom.undo.disabled = !past.length;
    if (last) { setAll(last); say('Undone'); }
  }

  /* One tap for a natural scene: beats at You, music in front, soundscapes around. */
  function arrange() {
    remember();
    const spots = [[-0.62, -0.38], [0.62, -0.38], [-0.7, 0.42], [0.7, 0.42]];
    const scapes = t.layers.filter((l) => l.type === 'scape');
    if (scapes.length === 1) spots.unshift([0, -0.62]);
    setAll(t.layers.map((l) => [l.key, l.type === 'scape' ? spots[scapes.indexOf(l)] : l.type === 'music' ? [0, 0.6] : [0, 0]].map((v, i) => (i ? Spatial.clean(v) : v))));
    say('Beats stay at you, music is in front, soundscapes are around you');
  }

  function centreAll() { remember(); setAll(t.layers.map((l) => [l.key, Spatial.CENTRE.slice()])); say('Every sound is back at you'); }

  function pick(key) {
    picked = key;
    for (const [k, n] of dom.dots) n.classList.toggle('is-picked', k === key);
    for (const [k, n] of dom.rows) n.row.classList.toggle('is-picked', k === key);
  }

  function say(text) { dom.live.textContent = text; }
  const sayPlace = (key) => say(`${Mixer.nameOf(layer(key))}: ${words(layer(key).pos)}`);

  // ---------- dragging ----------

  // The stage's edge (1 away) sits a little inside the drawn circle, so that no picture is cut off.
  const EDGE = 0.86;
  function pointAt(e) {
    const r = dom.stage.getBoundingClientRect();
    const half = r.width / 2 * EDGE;
    let x = (e.clientX - r.left - r.width / 2) / half, y = -(e.clientY - r.top - r.height / 2) / half;
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    return [x, y];
  }

  function onDown(e) {
    if (e.button > 0 || drag) return;
    const dot = e.target.closest('.pf-sp-dot');
    const key = dot ? dot.dataset.key : '';
    if (dot) pick(key);
    const from = dot ? [e.clientX, e.clientY] : null;
    drag = { key: key || picked, id: e.pointerId, from, tap: !dot, moved: false, before: snapshot() };
    if (dot) { try { dom.stage.setPointerCapture(e.pointerId); } catch (_) {} dot.focus({ preventScroll: true }); e.preventDefault(); }
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id || drag.tap) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 4) return;
    if (!drag.moved) { drag.moved = true; dom.stage.classList.add('is-dragging'); dom.dots.get(drag.key).classList.add('is-dragged'); }
    drag.at = pointAt(e);
    place(drag.key, [drag.at[0], drag.at[1], layer(drag.key).pos[2]]);
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    dom.stage.classList.remove('is-dragging');
    if (d.moved) { dom.dots.get(d.key).classList.remove('is-dragged'); remember(d.before); sayPlace(d.key); }
    else if (d.tap && e.type === 'pointerup' && d.key) {     // a tap on an empty spot sends the selected sound there
      remember(d.before);
      const p = pointAt(e);
      place(d.key, [p[0], p[1], layer(d.key).pos[2]]);
      sayPlace(d.key);
    }
    draw();
  }

  function onKey(e, key) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    const home = e.key === 'Home' || e.key === 'Delete' || e.key === 'Backspace';
    if (!step && !home) return;
    e.preventDefault();
    const p = layer(key).pos;
    if (!e.repeat) remember();
    if (home) place(key, Spatial.CENTRE);
    else if (Spatial.isCentre(p)) place(key, [step[0] * (Spatial.ZONE + 0.02), step[1] * (Spatial.ZONE + 0.02), 0]);
    else { const by = e.shiftKey ? 0.15 : 0.05; place(key, [p[0] + step[0] * by, p[1] + step[1] * by, p[2]]); }
    sayPlace(key);
  }

  // ---------- drawing ----------

  // Where a sound's picture goes: its place, or its seat on the ring around You.
  function seat(l) {
    if (drag && drag.moved && drag.key === l.key) return drag.at;
    const at = (l.pos[2] && playing() && Audio.mixPlace(l.key)) || l.pos;
    if (!Spatial.isCentre(at)) return at;
    const mid = t.layers.filter((x) => Spatial.isCentre(x.pos));
    const a = (mid.indexOf(l) / mid.length) * Math.PI * 2;
    return [Math.sin(a) * Spatial.ZONE, Math.cos(a) * Spatial.ZONE];
  }

  function position() {
    for (const l of t.layers) {
      const [x, y] = seat(l);
      const n = dom.dots.get(l.key);
      n.style.left = `${50 + x * 50 * EDGE}%`;
      n.style.top = `${50 - y * 50 * EDGE}%`;
    }
  }

  function draw() {
    if (!dom) return;
    position();
    for (const l of t.layers) {
      const w = words(l.pos), name = Mixer.nameOf(l);
      const n = dom.dots.get(l.key), r = dom.rows.get(l.key);
      const mid = Spatial.isCentre(l.pos);
      n.classList.toggle('is-mid', mid);
      n.classList.toggle('is-turning', !!l.pos[2]);
      n.setAttribute('aria-label', `${name}, ${w}. Arrow keys move it, Home brings it back to you.`);
      n.style.setProperty('--far', String(1 - 0.22 * Spatial.distance(l.pos)));
      r.where.textContent = w;
      r.centre.disabled = mid;
      r.turn.setAttribute('aria-pressed', String(!!l.pos[2]));
    }
    dom.stage.classList.toggle('is-many', t.layers.filter((l) => Spatial.isCentre(l.pos)).length > 6);
    dom.all.disabled = t.layers.every((l) => Spatial.isCentre(l.pos));
    animate();
  }

  // Circling sounds move on the stage as they do in the ears.
  function animate() {
    if (frame || !dom || !playing() || !t.layers.some((l) => l.pos[2])) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = 0;
    const tick = (now) => {
      frame = 0;
      if (!dom || !playing() || !t.layers.some((l) => l.pos[2])) return;
      if (!calm || now - last > 1500) { last = now; position(); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  // Play state, loading and errors.
  function sync() {
    if (!dom) return;
    const on = playing();
    dom.play.setAttribute('aria-label', on ? 'Pause' : 'Play this beat');
    dom.play.textContent = '';
    dom.play.append(ui.icon(on ? 'pause' : 'play'));
    dom.play.classList.toggle('is-loading', on && Audio.musicStatus().state === 'loading');
    const state = on ? Audio.mixState() : {};
    const music = on ? Audio.musicPlaceState() : '';
    for (const l of t.layers) {
      const pro = l.type === 'music' && !(l.roll || Audio.tracks().some((x) => x.id === l.id));
      const m = l.type === 'music' ? music : '';
      const note = pro ? 'This song is part of Focus Pro.'
        : state[l.key] === 'error' ? 'Couldn’t load. Press pause, then play, to try again.'
          : state[l.key] === 'loading' ? 'Loading…'
            : m === 'loading' ? 'Moving the music there…'
              : m === 'long' ? 'This song is too long to move in Safari, so only its loudness changes. Shorter songs and other browsers can.'
                : m === 'error' ? 'Couldn’t move the music. It plays at you for now.'
                  : l.type === 'binaural' && !Spatial.isCentre(l.pos) ? (l.pos[2] ? 'It drifts from ear to ear. Each ear keeps its own tone, so the beat still works.' : 'Each ear keeps its own tone so the beat still works. Moving it changes the balance and loudness.') : '';
      const r = dom.rows.get(l.key);
      if (r.note.textContent !== note) r.note.textContent = note;
      r.note.hidden = !note;
      r.row.classList.toggle('is-error', pro || state[l.key] === 'error');
    }
    animate();
  }

  // ---------- building ----------

  function buildStage() {
    const { el } = ui;
    const stage = el('div', 'pf-sp-stage', { role: 'group', 'aria-label': 'You in the middle, seen from above. Front is at the top.' });
    for (const [cls, text] of [['is-front', 'Front'], ['is-behind', 'Behind you'], ['is-left', 'Left'], ['is-right', 'Right']]) stage.append(el('span', `pf-sp-side ${cls}`, { text, 'aria-hidden': 'true' }));
    const you = el('div', 'pf-sp-you', { 'aria-hidden': 'true' });
    // A head from above: nose to the front, headphones on.
    you.innerHTML = '<svg viewBox="0 0 48 48" fill="none"><path d="M24 5.5l4 6h-8z" fill="currentColor"/><circle cx="24" cy="25" r="14.5" fill="currentColor"/><path d="M9 25a15 15 0 0 1 30 0" stroke="var(--sp-band)" stroke-width="3"/><rect x="5" y="19" width="7" height="13" rx="3.5" fill="var(--sp-band)"/><rect x="36" y="19" width="7" height="13" rx="3.5" fill="var(--sp-band)"/></svg>';
    you.append(el('strong', '', { text: 'You' }));
    stage.append(you);
    for (const l of t.layers) {
      const n = el('button', 'pf-sp-dot', { type: 'button', 'data-key': l.key, title: Mixer.nameOf(l) });
      n.append(Mixer.artOf(l, ui), el('span', 'pf-sp-dot-name', { text: Mixer.nameOf(l) }));
      n.addEventListener('focus', () => pick(l.key));
      n.addEventListener('keydown', (e) => onKey(e, l.key));
      dom.dots.set(l.key, n);
      stage.append(n);
    }
    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    return stage;
  }

  function buildRow(l) {
    const { el, icon } = ui;
    const name = Mixer.nameOf(l);
    const row = el('div', 'pf-mix-strip pf-sp-row', { 'data-key': l.key });
    const head = el('div', 'pf-mix-strip-head');
    const text = el('div', 'pf-mix-strip-text');
    const where = el('span', 'pf-sp-where');
    text.append(el('strong', '', { text: name }), where);
    head.append(Mixer.artOf(l, ui), text);
    const turn = el('button', 'pf-sp-circle', { type: 'button', 'aria-pressed': 'false', 'aria-label': `${name}: slowly circle around me`, title: 'Slowly circle around me' });
    turn.append(icon('orbit'), document.createTextNode('Circle'));
    turn.addEventListener('click', () => {
      const at = (l.pos[2] && playing() && Audio.mixPlace(l.key)) || l.pos;
      remember();
      pick(l.key);
      // From You it steps out a little first, away from the others that circle.
      const a = Math.PI / 4 + t.layers.filter((x) => x.pos[2]).length * 1.75, out = [0.42 * Math.sin(a), 0.42 * Math.cos(a), 1];
      place(l.key, l.pos[2] ? [at[0], at[1], 0] : Spatial.isCentre(at) ? out : [at[0], at[1], 1]);
      sayPlace(l.key);
      sync();
    });
    head.append(turn);
    const centre = el('button', 'pf-sp-act', { type: 'button', 'aria-label': `Bring ${name} back to me`, title: 'Bring back to me' });
    centre.append(icon('centre'));
    centre.addEventListener('click', () => { remember(); pick(l.key); place(l.key, Spatial.CENTRE); sayPlace(l.key); });
    head.append(centre);

    const vol = el('label', 'pf-mix-range');
    const value = Math.round(l.vol * 100);
    const out = el('output', '', { text: `${value}%` });
    const input = el('input', 'pf-tune-range', { type: 'range', min: 0, max: 100, step: 1, value, 'aria-label': `${name}: Volume` });
    input.addEventListener('input', () => { out.textContent = `${input.value}%`; keep(); Audio.setMixVolume(t, l.key, Number(input.value) / 100); });
    vol.append(el('span', '', { text: 'Volume' }), input, out);
    const note = el('p', 'pf-sp-note');
    note.hidden = true;
    row.append(head, vol, note);
    row.addEventListener('pointerdown', () => pick(l.key));
    row.addEventListener('focusin', () => pick(l.key));
    dom.rows.set(l.key, { row, where, turn, centre, note });
    return row;
  }

  function mount(content, bar, tools) {
    ui = tools;
    t = ui.tune;
    past = [];
    drag = null;
    dom = { dots: new Map(), rows: new Map() };
    const { el, icon } = ui;

    const top = el('div', 'pf-sp-top');
    const back = el('button', 'pf-mix-link pf-sp-back', { type: 'button', 'aria-label': 'Back' });
    back.append(icon('back'), document.createTextNode('Back'));
    back.addEventListener('click', done);
    const intro = el('p', '', { text: 'Put on headphones, then drag each sound to where you want to hear it.' });
    top.append(back, el('h3', '', { text: 'Spatial mixer' }), intro);

    const left = el('section', 'pf-sp-left', { 'aria-label': 'Where each sound is' });
    dom.stage = buildStage();
    const tools2 = el('div', 'pf-sp-tools');
    const button = (label, title, run) => { const b = el('button', 'pf-mix-link', { type: 'button', text: label, title }); b.addEventListener('click', run); tools2.append(b); return b; };
    button('Arrange for me', 'Beats at you, music in front, soundscapes around you', arrange);
    dom.all = button('Everything to me', 'Bring every sound back to the middle', centreAll);
    dom.undo = button('Undo', 'Undo the last move', undo);
    dom.undo.disabled = true;
    left.append(dom.stage, tools2);

    const right = el('section', 'pf-sp-right', { 'aria-label': 'Sounds' });
    for (const l of t.layers) right.append(buildRow(l));
    const grid = el('div', 'pf-sp');
    grid.append(left, right);
    dom.live = el('p', 'pf-sp-live', { 'aria-live': 'polite' });
    content.append(top, grid, dom.live);

    dom.play = el('button', 'pf-mix-play', { type: 'button' });
    dom.play.addEventListener('click', () => { ui.play(); sync(); });
    const text = el('div', 'pf-mix-bar-text');
    text.append(el('strong', 'pf-mix-title', { text: t.name || t.title }), el('span', '', { text: ui.saves }));
    const ok = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button', text: 'Done' });
    ok.addEventListener('click', done);
    bar.append(dom.play, text, ok);

    const first = t.layers.find((l) => l.type !== 'binaural') || t.layers[0];
    pick(first.key);
    draw();
    sync();
  }

  function done() { if (ui) ui.done(); }
  function unmount() { dom = null; drag = null; if (frame) cancelAnimationFrame(frame); frame = 0; }

  return { mount, unmount, sync, done, words };
})();
window.SpatialMixer = SpatialMixer;
