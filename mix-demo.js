/* mix-demo.js: the playable sound mixer on the homepage (#mix) and custom-focus.html.
   A small stand-in for the app's Custom focus tab (js/mixer.js) and spatial mixer (js/spatial-ui.js),
   with the same limits and the same title. The soundscapes come from assets/music/music.json, so new
   recordings show up here by themselves; js/spatial.js places the sounds and js/tune-art.js draws them.
   No sound is downloaded until someone presses play. */
(() => {
  'use strict';

  const DIR = 'assets/music/';
  const MAX_SCAPES = 4;            // js/mixer.js
  const STOP_AFTER = 5 * 60 * 1000;

  const music = (id, title, a, b) => ({ id, title, bg: `linear-gradient(135deg, ${a}, ${b})`, kind: 'music', file: `free/${id}.m4a` });
  const BEATS = [
    { id: 'beat', kind: 'beat', title: '10Hz Beat on 220Hz', name: 'Binaural beat', bg: 'linear-gradient(135deg, #3a2f7a, #7c6cf2)', gain: -14, freq: 220, hz: 10 },
    { id: 'pulse', kind: 'pulse', title: '6Hz Pulse on 240Hz', name: 'Steady pulse', bg: 'linear-gradient(135deg, #1d6d66, #53ccb8)', gain: -11, freq: 240, hz: 6 },
  ];
  const MUSIC = [
    music('hz-tranquil-mindscape', 'Lo-Fi Beats', '#F28C6B', '#7A4DD8'),
    music('km-dreamer', 'Piano', '#94a3b8', '#475569'),
    music('km-bossa-antigua', 'Jazz Café', '#E0A458', '#6B2D5C'),
    music('km-deliberate-thought', 'Ambient', '#6D5DFC', '#0EA5E9'),
  ];
  const FIRST = ['scape-steady-rain', 'scape-ocean-tide', 'scape-campfire-glow', 'scape-corner-cafe', 'scape-forest-morning', 'scape-distant-thunder', 'scape-reading-room', 'scape-night-train'];

  // Ready-made mixes: id → place, which is js/spatial.js's [x, y, circling] with you at 0, 0 and the front at y 1.
  // The combinations are the app's; here the main sounds are spread out too, to show what the stage does.
  const YOU = null, FRONT = [0, 0.5], BEHIND = [0, -0.5];
  const STARTERS = [
    ['Rainy library', { beat: YOU, 'scape-steady-rain': [-0.38, -0.36], 'hz-tranquil-mindscape': [0.32, 0.42] }],
    ['Night by the fire', { 'scape-campfire-glow': [0.45, 0.2], 'scape-cricket-night': [-0.5, -0.3], 'km-dreamer': [-0.2, 0.48] }],
    ['Rainy café', { 'scape-corner-cafe': [-0.48, 0.12], 'scape-attic-window': [0.45, -0.3], 'km-bossa-antigua': FRONT }],
    ['Ocean reading', { pulse: YOU, 'scape-ocean-tide': BEHIND, 'km-deliberate-thought': FRONT }],
    ['Forest study', { beat: YOU, 'scape-forest-brook': [0.5, -0.25], 'scape-forest-morning': [-0.4, 0.3] }],
    ['Storm shelter', { 'scape-distant-thunder': [0, -0.6], 'scape-hearth': [0.3, 0.4] }],
  ];

  /* The app's automatic balance (js/mixer.js): music leads, soundscapes share the space under it,
     beats sit just inside. Recordings with sharp peaks go 3 dB lower beside others.
     `lift` makes up for the distance a ready-made mix puts between you and a sound. */
  function balance(mix) {
    const list = Array.from(mix, ([id, m]) => [byId(id), m]);
    const hasMusic = list.some(([s]) => s.kind === 'music');
    const scapes = list.filter(([s]) => s.kind === 'scape').length;
    for (const [s, m] of list) {
      if (!m.auto) continue;
      let v = s.kind === 'music' ? 0.9 : list.length === 1 ? 0.75 : 0.42;
      if (s.kind === 'scape') v = Math.pow(10, ((hasMusic ? -8 : -1.5) - 10 * Math.log10(scapes) - (list.length > 1 && s.sharp ? 3 : 0)) / 40);
      m.vol = Math.min(1, Math.round(v * (m.lift || 1) * 100) / 100);
    }
  }

  let SOUNDS = [];                 // in the order the app names them: beat, pulse, soundscapes, music
  let GROUPS = [];                 // the soundscape categories: [title, [id, …]]
  const byId = (id) => SOUNDS.find((s) => s.id === id);

  async function load() {
    const r = await fetch(`${DIR}music.json`);
    if (!r.ok) throw new Error(`${r.status}`);
    const doc = await r.json();
    const tunes = new Map(doc.tunes.map((t) => [t.id, t]));
    GROUPS = doc.soundscapes.map((c) => [c.title, c.playlists.flatMap((p) => p.tunes).filter((id) => tunes.has(id))]);
    const all = Array.from(new Set(GROUPS.flatMap((g) => g[1]))).sort();
    GROUPS.unshift(['First picks', FIRST.filter((id) => tunes.has(id))]);
    const scapes = all.map((id) => {
      const t = tunes.get(id);
      return { id, title: t.title, art: t.icon, bg: t.bg, gain: t.gainDb, sharp: t.truePeakDb - t.lufs >= 13.5, kind: 'scape', file: `${t.file}?v=${t.sha256.slice(0, 8)}` };
    });
    for (const m of MUSIC) {
      const t = doc.tracks.find((x) => x.id === m.id), g = doc.genres.find((x) => x.id === t.genre || x.name === t.genre);
      m.gain = t.gainDb + ((g && g.trimDb) || 0);
    }
    SOUNDS = [...BEATS, ...scapes, ...MUSIC];
    for (const s of STARTERS) s[1] = Object.fromEntries(Object.entries(s[1]).filter(([id]) => byId(id)));
  }

  const ICONS = {
    play: 'M8 5.5v13l11-6.5z', pause: 'M7.5 5.5h3.4v13H7.5zM13.1 5.5h3.4v13h-3.4z',
    music: 'M9 18a2.6 2.6 0 1 1-1.6-2.4V6.2L18 4v11.6a2.6 2.6 0 1 1-1.6-2.4V8L9 9.5z',
  };
  const LINES = { beat: 'M4.5 14v-2a7.5 7.5 0 0 1 15 0v2M4.5 14h3v5h-3zM16.5 14h3v5h-3z', pulse: 'M3 12h4l2.4-6.5 4.4 13L16.4 12H21', close: 'M6.5 6.5l11 11M17.5 6.5l-11 11', turn: 'M12.6 3.6A8.6 8.6 0 1 0 20.5 11.6' };

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ICONS[name] || LINES[name]);
    if (LINES[name]) for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
    else p.setAttribute('fill', 'currentColor');
    svg.append(p);
    if (name === 'turn') for (const [x, y, r] of [[12, 12, 2.5], [18.1, 5.9, 3.1]]) {     // the app's picture: a sound on its way around you
      const c = document.createElementNS(NS, 'circle');
      for (const [k, v] of Object.entries({ cx: x, cy: y, r, fill: 'currentColor' })) c.setAttribute(k, v);
      svg.append(c);
    }
    return svg;
  }
  function art(s) {
    const n = el('span', 'mx-art');
    n.style.background = s.bg;
    n.append((s.art && window.TuneArt && TuneArt.draw(s.art)) || icon(s.kind === 'scape' ? 'pulse' : s.kind));
    return n;
  }

  // ── sound ──
  const Sound = (() => {
    let ctx = null, out = null, turning = 0;
    const live = new Map();         // id → {gain, space, stop, state, pos, turnAt}
    const buffers = new Map();      // id → AudioBuffer, for the sounds in use
    const SAFARI = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
    const level = (s, vol) => vol * vol * Math.pow(10, s.gain / 20);

    function start() {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        const limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -1.5; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002;
        out = ctx.createGain(); out.gain.value = 0;
        out.connect(limit); limit.connect(ctx.destination);
      }
      if (ctx.state !== 'running') ctx.resume();
      ramp(out.gain, 0.85, 0.5);
    }
    function ramp(p, to, sec) {
      const now = ctx.currentTime;
      p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(to, now + sec);
    }

    // The last second is faded into the first, so the loop has no seam.
    function seamless(buf) {
      const fade = Math.min(buf.sampleRate, buf.length >> 2), len = buf.length - fade;
      const loop = ctx.createBuffer(buf.numberOfChannels, len, buf.sampleRate);
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const from = buf.getChannelData(c), to = loop.getChannelData(c);
        to.set(from.subarray(0, len));
        for (let i = 0; i < fade; i++) { const t = i / fade * Math.PI / 2; to[i] = from[i] * Math.sin(t) + from[len + i] * Math.cos(t); }
      }
      return loop;
    }

    async function loop(s, gain, seam) {
      if (!buffers.has(s.id)) {
        const r = await fetch(DIR + s.file);
        if (!r.ok) throw new Error(`${r.status}`);
        const data = await r.arrayBuffer();
        const buf = await new Promise((yes, no) => ctx.decodeAudioData(data, yes, no));
        buffers.set(s.id, seam ? seamless(buf) : buf);
      }
      const n = ctx.createBufferSource();
      n.buffer = buffers.get(s.id); n.loop = true; n.connect(gain); n.start();
      return () => n.stop();
    }

    async function build(s, gain) {
      if (s.kind === 'music') {
        // In Safari a media element drops out inside a graph (see js/audio.js), so there the song is decoded.
        if (SAFARI) return loop(s, gain, false);
        const a = new Audio(DIR + s.file);
        a.loop = true;
        ctx.createMediaElementSource(a).connect(gain);
        await a.play();
        return () => { a.pause(); a.removeAttribute('src'); a.load(); };
      }
      if (s.kind === 'scape') return loop(s, gain, true);
      const osc = (f) => { const o = ctx.createOscillator(); o.frequency.value = f; o.start(); return o; };
      if (s.kind === 'beat') {
        const l = osc(s.freq), r = osc(s.freq + s.hz), m = ctx.createChannelMerger(2);
        l.connect(m, 0, 0); r.connect(m, 0, 1); m.connect(gain);
        return () => { l.stop(); r.stop(); };
      }
      const o = osc(s.freq), lfo = osc(s.hz), depth = ctx.createGain(), am = ctx.createGain();
      am.gain.value = 0.5; depth.gain.value = 0.5;
      lfo.connect(depth); depth.connect(am.gain); o.connect(am); am.connect(gain);
      return () => { o.stop(); lfo.stop(); };
    }

    function drop(id) {
      const n = live.get(id);
      if (!n) return;
      live.delete(id);
      n.dead = true;
      ramp(n.gain.gain, 0, 0.35);
      setTimeout(() => { if (n.stop) n.stop(); n.space.dispose(); n.gain.disconnect(); }, 450);
    }

    // Where a sound is right now: a circling one moves on from where it was put.
    const now = (n) => (n.pos[2] ? Spatial.turned(n.pos, (performance.now() - n.turnAt) / 1000) : n.pos);
    function place(id, pos) {
      const n = live.get(id);
      if (!n || String(n.pos) === String(pos)) return;
      n.pos = pos; n.turnAt = performance.now();
      n.space.set(pos);
      if (pos[2] && !turning) turning = setInterval(turn, 60);
    }
    function turn() {
      const moving = Array.from(live.values()).filter((n) => n.pos[2]);
      if (!moving.length) { clearInterval(turning); turning = 0; return; }
      for (const n of moving) n.space.set(now(n));
    }
    const at = (id) => { const n = live.get(id); return n && now(n); };

    // Make what is heard match `mix` (Map of id → {vol, pos}). `changed` runs when a sound has loaded or failed.
    function play(mix, changed) {
      start();
      for (const id of Array.from(live.keys())) if (!mix.has(id)) drop(id);
      for (const id of Array.from(buffers.keys())) if (!mix.has(id)) buffers.delete(id);
      for (const [id, { vol, pos }] of mix) {
        const on = live.get(id);
        if (on && on.state !== 'error') { on.vol = vol; ramp(on.gain.gain, level(byId(id), vol), 0.12); place(id, pos); continue; }
        const s = byId(id);
        const n = { gain: ctx.createGain(), space: Spatial.node({ ctx, beat: s.kind === 'beat', mono: s.kind === 'pulse' }), state: 'loading', vol, pos: Spatial.CENTRE };
        n.gain.gain.value = 0;
        n.space.output.connect(n.gain);
        n.gain.connect(out);
        live.set(id, n);
        n.space.set(pos, true);
        place(id, pos);
        build(s, n.space.input).then((stop) => {
          n.stop = stop;
          if (n.dead) { stop(); return; }
          n.state = 'on';
          ramp(n.gain.gain, level(byId(id), n.vol), 0.6);
          changed();
        }, () => { n.state = 'error'; if (!n.dead) changed(); });
      }
    }
    function volume(id, vol) {
      const n = live.get(id);
      if (!n) return;
      n.vol = vol;
      if (n.state === 'on') ramp(n.gain.gain, level(byId(id), vol), 0.06);
    }
    function stop() {
      if (!ctx) return;
      ramp(out.gain, 0, 0.35);
      Array.from(live.keys()).forEach(drop);
    }
    const state = (id) => (live.get(id) || {}).state;
    return { play, volume, place, at, stop, state };
  })();

  // ── the panel ──
  const EDGE = 0.84;               // the edge of the stage sits inside the drawn circle, so no picture is cut off

  function words(p) {
    if (Spatial.isCentre(p)) return 'At you';
    if (p[2]) return 'Slowly circling you';
    const a = (Math.atan2(p[0], p[1]) * 180 / Math.PI + 360) % 360;
    return ['In front of you', 'In front, to the right', 'To your right', 'Behind you, to the right', 'Behind you', 'Behind you, to the left', 'To your left', 'In front, to the left'][Math.round(a / 45) % 8];
  }
  const nameOf = (s) => s.name || s.title;

  function mount(root) {
    const mix = new Map();         // id → {vol, pos}
    let playing = false, starter = 0, stopTimer = 0, group = 0, drag = null, frame = 0, seen = false;
    const strips = new Map(), dots = new Map(), tiles = new Map();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function use(i) {
      mix.clear();
      for (const [id, at] of Object.entries(STARTERS[i][1])) {
        const pos = Spatial.clean(at);
        mix.set(id, { auto: true, pos, lift: 1 / Math.sqrt(Spatial.loudness(pos)) });
      }
      starter = i;
    }
    const button = (cls, label, run) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', run); return b; };

    // ready-made mixes
    const ideas = el('div', 'mx-ideas');
    ideas.setAttribute('role', 'group'); ideas.setAttribute('aria-label', 'Ready-made mixes');
    const ideaButtons = STARTERS.map(([name], i) => {
      const b = button('mx-idea', null, () => { use(i); playing = true; update(); });
      b.append(icon('play'), el('span', '', name));
      ideas.append(b);
      return b;
    });

    // the sounds to pick from
    const pal = el('div', 'mx-pal');
    function tile(s) {
      const b = button('mx-tile', null, () => {
        if (mix.has(s.id)) mix.delete(s.id);
        else {
          // One piece of music at a time, as in the app.
          let pos = Spatial.CENTRE;
          if (s.kind === 'music') MUSIC.forEach((x) => { if (mix.has(x.id)) pos = mix.get(x.id).pos; mix.delete(x.id); });
          mix.set(s.id, { auto: true, pos });
        }
        starter = -1;
        update();
      });
      b.append(art(s), el('span', '', nameOf(s)));
      tiles.set(s.id, b);
      return b;
    }
    function grid(label, sounds, cls) {
      const g = el('div', `mx-tiles ${cls || ''}`);
      g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
      g.append(...sounds.map(tile));
      return g;
    }
    pal.append(el('h3', 'mx-label', `${SOUNDS.filter((s) => s.kind === 'scape').length} soundscapes`));
    const chips = el('div', 'mx-chips');
    chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Kinds of soundscapes');
    const scapeBox = el('div', 'mx-scapes');
    const chipButtons = GROUPS.map(([name], i) => {
      const b = button('mx-chip', name, () => { group = i; showGroup(); marks(); });
      chips.append(b);
      return b;
    });
    function showGroup() {
      for (const b of scapeBox.querySelectorAll('.mx-tile')) for (const [id, x] of tiles) if (x === b) tiles.delete(id);
      scapeBox.replaceChildren(grid(GROUPS[group][0], GROUPS[group][1].map(byId)));
      chipButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === group)));
    }
    pal.append(chips, scapeBox, el('h3', 'mx-label', 'Music'), grid('Music', MUSIC),
      el('h3', 'mx-label', 'Beats and pulses'), grid('Beats and pulses', BEATS, 'is-wide'));

    // you in the middle, the sounds around you
    const main = el('div', 'mx-main');
    const stage = el('div', 'mx-stage');
    stage.setAttribute('role', 'group'); stage.setAttribute('aria-label', 'You in the middle, seen from above. Drag each sound to where it should come from.');
    for (const [cls, text] of [['is-front', 'Front'], ['is-behind', 'Behind you'], ['is-left', 'Left'], ['is-right', 'Right']]) {
      const n = el('span', `mx-side ${cls}`, text); n.setAttribute('aria-hidden', 'true'); stage.append(n);
    }
    const you = el('div', 'mx-you'); you.setAttribute('aria-hidden', 'true');
    you.innerHTML = '<svg viewBox="0 0 48 48" fill="none"><path d="M24 5.5l4 6h-8z" fill="currentColor"/><circle cx="24" cy="25" r="14.5" fill="currentColor"/><path d="M9 25a15 15 0 0 1 30 0" stroke="var(--glow)" stroke-width="3"/><rect x="5" y="19" width="7" height="13" rx="3.5" fill="var(--glow)"/><rect x="36" y="19" width="7" height="13" rx="3.5" fill="var(--glow)"/></svg><strong>You</strong>';
    stage.append(you);
    const tools = el('div', 'mx-tools');
    const spread = button('mx-link', 'Arrange them for me', () => {
      const spots = [[-0.62, -0.38], [0.62, -0.38], [-0.7, 0.42], [0.7, 0.42]];
      const scapes = Array.from(mix.keys()).filter((id) => byId(id).kind === 'scape');
      if (scapes.length === 1) spots.unshift([0, -0.6]);
      for (const [id, m] of mix) { const k = byId(id).kind; m.pos = Spatial.clean(k === 'scape' ? spots[scapes.indexOf(id)] : k === 'music' ? [0, 0.6] : null); }
      moved();
    });
    const home = button('mx-link', 'Bring them all to me', () => { for (const m of mix.values()) m.pos = Spatial.CENTRE; moved(); });
    tools.append(spread, home);

    const list = el('div', 'mx-strips');
    const bar = el('div', 'mx-bar');
    const go = button('mx-play', null, () => { playing = !playing; update(); });
    const text = el('div', 'mx-words');
    const title = el('strong', 'mx-title'); title.setAttribute('aria-live', 'polite');
    const note = el('span', 'mx-note');
    text.append(title, note);
    bar.append(go, text);
    main.append(stage, tools, bar, list);

    root.textContent = '';
    root.append(ideas, main, pal);

    // ── places ──
    function put(id, pos) { mix.get(id).pos = Spatial.clean(pos); moved(); }
    function moved() { for (const [id, m] of mix) Sound.place(id, m.pos); starterOff(); places(); }
    const starterOff = () => { starter = -1; ideaButtons.forEach((b) => b.classList.remove('is-on')); };

    function dot(s) {
      const n = button('mx-dot', null, () => {});
      n.append(art(s), el('span', 'mx-dot-name', nameOf(s)));
      n.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || drag) return;
        drag = { id: s.id, pointer: e.pointerId, x: e.clientX, y: e.clientY };
        try { n.setPointerCapture(e.pointerId); } catch (_) { /* the pointer is already gone */ }
      });
      n.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.pointer) return;
        if (!drag.at && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
        const r = stage.getBoundingClientRect(), half = r.width / 2 * EDGE;
        let x = (e.clientX - r.left - r.width / 2) / half, y = -(e.clientY - r.top - r.height / 2) / half;
        const d = Math.hypot(x, y);
        if (d > 1) { x /= d; y /= d; }
        drag.at = [x, y];
        n.classList.add('is-dragged');
        put(s.id, [x, y, mix.get(s.id).pos[2]]);
      });
      const end = (e) => {
        if (!drag || e.pointerId !== drag.pointer) return;
        drag = null;
        n.classList.remove('is-dragged');
        places();
      };
      n.addEventListener('pointerup', end);
      n.addEventListener('pointercancel', end);
      n.addEventListener('keydown', (e) => {
        const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (!step && e.key !== 'Home') return;
        e.preventDefault();
        const p = mix.get(s.id).pos, by = Spatial.isCentre(p) ? Spatial.ZONE + 0.02 : 0.08;
        put(s.id, step ? [p[0] + step[0] * by, p[1] + step[1] * by, p[2]] : null);
      });
      return n;
    }

    // Where a picture goes: its place, or a seat on the ring around You.
    function seat(id, p) {
      if (drag && drag.at && drag.id === id) return drag.at;
      const at = (p[2] && playing && Sound.at(id)) || p;
      if (!Spatial.isCentre(at)) return at;
      const mid = Array.from(mix.keys()).filter((k) => Spatial.isCentre(mix.get(k).pos));
      const a = mid.indexOf(id) / mid.length * Math.PI * 2;
      return [Math.sin(a) * Spatial.ZONE, Math.cos(a) * Spatial.ZONE];
    }
    function seats() {
      for (const [id, m] of mix) {
        const [x, y] = seat(id, m.pos), n = dots.get(id);
        n.style.left = `${50 + x * 50 * EDGE}%`;
        n.style.top = `${50 - y * 50 * EDGE}%`;
      }
    }
    function places() {
      seats();
      for (const [id, m] of mix) {
        const s = byId(id), n = dots.get(id), x = strips.get(id), where = words(m.pos);
        n.classList.toggle('is-mid', Spatial.isCentre(m.pos));
        n.classList.toggle('is-turning', !!m.pos[2]);
        n.setAttribute('aria-label', `${nameOf(s)}, ${where}. Arrow keys move it, Home brings it back to you.`);
        x.turn.setAttribute('aria-pressed', String(!!m.pos[2]));
        if (!x.n.classList.contains('is-error')) x.sub.textContent = where;
      }
      home.disabled = Array.from(mix.values()).every((m) => Spatial.isCentre(m.pos));
      spread.disabled = !mix.size;
      animate();
    }
    // Circling sounds move on the stage as they do in the ears.
    function animate() {
      if (frame || !seen || !playing || !Array.from(mix.values()).some((m) => m.pos[2])) return;
      frame = (calm ? (f) => setTimeout(f, 1500) : requestAnimationFrame)(() => { frame = 0; seats(); animate(); });
    }

    function strip(s) {
      const n = el('div', 'mx-strip');
      const box = el('div', 'mx-strip-text');
      const sub = el('span', '');
      box.append(el('strong', '', nameOf(s)), sub);
      const turn = button('mx-x mx-turn', null, () => {
        const m = mix.get(s.id), at = (m.pos[2] && playing && Sound.at(s.id)) || m.pos;
        put(s.id, m.pos[2] ? [at[0], at[1], 0] : Spatial.isCentre(at) ? [0.42, 0.42, 1] : [at[0], at[1], 1]);
      });
      turn.title = 'Slowly circle around me'; turn.setAttribute('aria-label', `${nameOf(s)}: slowly circle around me`);
      turn.append(icon('turn'));
      const x = button('mx-x', null, () => { mix.delete(s.id); starter = -1; update(); (tiles.get(s.id) || go).focus({ preventScroll: true }); });
      x.title = 'Remove'; x.setAttribute('aria-label', `Remove ${nameOf(s)}`);
      x.append(icon('close'));
      const vol = el('input', 'mx-range');
      Object.assign(vol, { type: 'range', min: 0, max: 100, step: 1 });
      vol.setAttribute('aria-label', `${nameOf(s)} volume`);
      vol.addEventListener('input', () => {
        const v = Number(vol.value) / 100;
        Object.assign(mix.get(s.id), { vol: v, auto: false });
        vol.style.setProperty('--v', `${vol.value}%`);
        Sound.volume(s.id, v);
      });
      n.append(art(s), box, vol, turn, x);
      return { n, vol, sub, turn };
    }

    // ── state ──
    function status() {
      let loading = false;
      for (const [id, x] of strips) {
        const st = playing ? Sound.state(id) : '';
        if (st === 'loading') loading = true;
        x.n.classList.toggle('is-error', st === 'error');
        x.sub.textContent = st === 'error' ? 'Couldn’t load. Press pause, then play.' : words(mix.get(id).pos);
      }
      note.textContent = !mix.size ? 'Nothing plays until you press play.'
        : loading ? 'Loading your sounds…'
          : playing ? 'Playing. Drag a sound around you.'
            : 'Put on headphones and press play.';
    }
    function marks() {
      const full = Array.from(mix.keys()).filter((id) => byId(id).kind === 'scape').length >= MAX_SCAPES;
      for (const [id, b] of tiles) {
        b.setAttribute('aria-pressed', String(mix.has(id)));
        b.disabled = full && !mix.has(id) && byId(id).kind === 'scape';
      }
    }
    function update() {
      if (!mix.size) playing = false;
      balance(mix);
      const chosen = SOUNDS.filter((s) => mix.has(s.id));
      marks();
      for (const [id, x] of strips) if (!mix.has(id)) { x.n.remove(); strips.delete(id); dots.get(id).remove(); dots.delete(id); }
      chosen.forEach((s, i) => {
        if (!strips.has(s.id)) { strips.set(s.id, strip(s)); dots.set(s.id, dot(s)); stage.append(dots.get(s.id)); }
        const { n, vol } = strips.get(s.id);
        vol.value = Math.round(mix.get(s.id).vol * 100);
        vol.style.setProperty('--v', `${vol.value}%`);
        if (list.children[i] !== n) list.insertBefore(n, list.children[i] || null);
      });
      title.textContent = `Custom Focus - ${chosen.map((s) => s.title).join(' + ') || 'pick your first sound'}`;
      go.disabled = !mix.size;
      go.setAttribute('aria-label', playing ? 'Pause' : 'Play this mix');
      go.replaceChildren(icon(playing ? 'pause' : 'play'));
      ideaButtons.forEach((b, i) => b.classList.toggle('is-on', i === starter));
      clearTimeout(stopTimer);
      if (playing) {
        Sound.play(mix, status);
        stopTimer = setTimeout(quiet, STOP_AFTER);
      } else Sound.stop();
      status();
      root.classList.toggle('is-playing', playing);
      places();
    }
    function quiet() { if (playing) { playing = false; update(); } }

    new IntersectionObserver((es) => {
      seen = es[es.length - 1].isIntersecting;
      if (!seen) quiet();              // scrolled away: fade out rather than play from out of sight
      animate();
    }).observe(root);
    window.addEventListener('pagehide', quiet);

    showGroup();
    use(0);
    update();
  }

  // The list of sounds is fetched when the mixer comes near.
  for (const root of document.querySelectorAll('[data-mix]')) {
    root.textContent = '';
    root.append(el('p', 'mx-fallback', 'Loading the mixer…'));
    const near = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      near.disconnect();
      load().then(() => mount(root)).catch(() => {
        const p = el('p', 'mx-fallback', 'The mixer couldn’t load here. ');
        const a = el('a', '', 'Try it in the app'); a.href = 'https://purefocus.me/app.html';
        p.append(a);
        root.replaceChildren(p);
      });
    }, { rootMargin: '1200px' });
    near.observe(root);
  }
})();
