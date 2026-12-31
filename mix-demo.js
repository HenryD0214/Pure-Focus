/* mix-demo.js: the playable sound mixer on the homepage (#mix) and custom-focus.html.
   A small stand-in for the app's Custom focus tab (js/mixer.js), with the same sounds, the
   same limits and the same title. Nothing is downloaded until someone presses play.
   Pictures come from js/tune-art.js. Names, colors and gains are those of assets/music/music.json. */
(() => {
  'use strict';

  const DIR = 'assets/music/';
  const MAX_SCAPES = 4;            // js/mixer.js
  const STOP_AFTER = 5 * 60 * 1000;

  const scape = (id, title, art, bg, gain, v) => ({ id, title, art, bg, gain, kind: 'scape', sub: 'Soundscape', vol: 0.7, file: `Binaural/${id}.m4a?v=${v}` });
  const music = (id, title, a, b, gain) => ({ id, title, bg: `linear-gradient(135deg, ${a}, ${b})`, gain, kind: 'music', sub: 'Music', vol: 0.8, file: `free/${id}.m4a` });

  // In the order the app names them: beat, pulse, soundscapes, music.
  const SOUNDS = [
    { id: 'beat', kind: 'beat', title: '10Hz Beat on 220Hz', name: 'Binaural beat', sub: 'Study Flow · wear headphones', bg: 'linear-gradient(135deg, #3a2f7a, #7c6cf2)', gain: -8, vol: 0.4, freq: 220, hz: 10 },
    { id: 'pulse', kind: 'pulse', title: '6Hz Pulse on 240Hz', name: 'Steady pulse', sub: 'Steady Study · works on speakers', bg: 'linear-gradient(135deg, #1d6d66, #53ccb8)', gain: -8, vol: 0.35, freq: 240, hz: 6 },
    scape('color-brown-earth', 'Cozy Cabin', 'cabin', 'linear-gradient(135deg, #f0dcc8, #c9966a)', 2.2, '9dd92e2a'),
    scape('scape-campfire-glow', 'Campfire Glow', 'campfire', 'linear-gradient(160deg, #2a1f4d 0%, #5a2f5e 60%, #a8483c 100%)', 2.0, 'b140af90'),
    scape('scape-cricket-night', 'Cricket Night', 'crickets', 'linear-gradient(160deg, #152a4a, #2f5c62)', 2.1, '790f83e5'),
    scape('scape-distant-thunder', 'Distant Thunder', 'thunder', 'linear-gradient(160deg, #2b3358, #5d6aa3)', 2.1, 'a92623c5'),
    scape('scape-forest-morning', 'Forest Morning', 'songbird', 'linear-gradient(160deg, #fdeec4, #b7dcae)', 2.1, '36bff31a'),
    scape('scape-mountain-stream', 'Mountain Stream', 'stream', 'linear-gradient(160deg, #d4f3ea, #8fd8c8)', 2.1, '35263bd4'),
    scape('scape-ocean-tide', 'Ocean Tide', 'tide', 'linear-gradient(160deg, #ffd9a8 0%, #7cc8e8 55%, #2f8fc4 100%)', 2.1, '94874943'),
    scape('scape-steady-rain', 'Steady Rain', 'drops', 'linear-gradient(160deg, #c9dcec, #7fa6c9)', 2.2, 'afc0443f'),
    music('hz-tranquil-mindscape', 'Lo-Fi Beats', '#F28C6B', '#7A4DD8', -2.2),
    music('km-dreamer', 'Piano', '#94a3b8', '#475569', 3.3),
    music('km-bossa-antigua', 'Jazz Café', '#E0A458', '#6B2D5C', 5.7),
    music('km-deliberate-thought', 'Ambient', '#6D5DFC', '#0EA5E9', 1.7),
  ];
  const byId = (id) => SOUNDS.find((s) => s.id === id);

  // The app's own starting ideas.
  const STARTERS = [
    ['Rainy library', { beat: 0.4, 'scape-steady-rain': 0.65, 'hz-tranquil-mindscape': 0.8 }],
    ['Night by the fire', { 'scape-campfire-glow': 0.75, 'scape-cricket-night': 0.45, 'km-dreamer': 0.75 }],
    ['Ocean reading', { pulse: 0.35, 'scape-ocean-tide': 0.8, 'km-deliberate-thought': 0.65 }],
  ];

  const ICONS = {
    play: 'M8 5.5v13l11-6.5z', pause: 'M7.5 5.5h3.4v13H7.5zM13.1 5.5h3.4v13h-3.4z',
    music: 'M9 18a2.6 2.6 0 1 1-1.6-2.4V6.2L18 4v11.6a2.6 2.6 0 1 1-1.6-2.4V8L9 9.5z',
  };
  const LINES = { beat: 'M4.5 14v-2a7.5 7.5 0 0 1 15 0v2M4.5 14h3v5h-3zM16.5 14h3v5h-3z', pulse: 'M3 12h4l2.4-6.5 4.4 13L16.4 12H21', close: 'M6.5 6.5l11 11M17.5 6.5l-11 11' };

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ICONS[name] || LINES[name]);
    if (LINES[name]) for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
    else p.setAttribute('fill', 'currentColor');
    svg.append(p);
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
    let ctx = null, out = null;
    const live = new Map();         // id → {gain, stop, state}
    const buffers = new Map();      // id → AudioBuffer, for the soundscapes in use
    const level = (s, vol) => vol * Math.pow(10, s.gain / 20);

    function start() {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        const limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -9; limit.ratio.value = 8;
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

    async function build(s, gain) {
      if (s.kind === 'music') {
        const a = new Audio(DIR + s.file);
        a.loop = true;
        ctx.createMediaElementSource(a).connect(gain);
        await a.play();
        return () => { a.pause(); a.removeAttribute('src'); a.load(); };
      }
      if (s.kind === 'scape') {
        if (!buffers.has(s.id)) {
          const r = await fetch(DIR + s.file);
          if (!r.ok) throw new Error(`${r.status}`);
          const data = await r.arrayBuffer();
          buffers.set(s.id, seamless(await new Promise((yes, no) => ctx.decodeAudioData(data, yes, no))));
        }
        const n = ctx.createBufferSource();
        n.buffer = buffers.get(s.id); n.loop = true; n.connect(gain); n.start();
        return () => n.stop();
      }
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
      setTimeout(() => { if (n.stop) n.stop(); n.gain.disconnect(); }, 450);
    }

    // Make what is heard match `mix` (Map of id → volume). `changed` runs when a sound has loaded or failed.
    function play(mix, changed) {
      start();
      for (const id of Array.from(live.keys())) if (!mix.has(id)) drop(id);
      for (const id of Array.from(buffers.keys())) if (!mix.has(id)) buffers.delete(id);
      for (const [id, vol] of mix) {
        const on = live.get(id);
        if (on && on.state !== 'error') { ramp(on.gain.gain, level(byId(id), vol), 0.12); continue; }
        const n = { gain: ctx.createGain(), state: 'loading', vol };
        n.gain.gain.value = 0;
        n.gain.connect(out);
        live.set(id, n);
        build(byId(id), n.gain).then((stop) => {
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
    return { play, volume, stop, state };
  })();

  // ── the panel ──
  function mount(root) {
    const mix = new Map(Object.entries(STARTERS[0][1]));
    let playing = false, starter = 0, stopTimer = 0;
    const strips = new Map();

    const ideas = el('div', 'mx-ideas');
    ideas.setAttribute('role', 'group'); ideas.setAttribute('aria-label', 'Ready-made mixes');
    const ideaButtons = STARTERS.map(([name], i) => {
      const b = el('button', 'mx-idea'); b.type = 'button';
      b.append(icon('play'), el('span', '', name));
      b.addEventListener('click', () => {
        mix.clear();
        for (const [id, v] of Object.entries(STARTERS[i][1])) mix.set(id, v);
        starter = i;
        playing = true;
        update();
      });
      ideas.append(b);
      return b;
    });

    const pal = el('div', 'mx-pal');
    const tiles = new Map();
    for (const [label, kinds] of [['Soundscapes', ['scape']], ['Music', ['music']], ['Beats and pulses', ['beat', 'pulse']]]) {
      pal.append(el('h3', 'mx-label', label));
      const grid = el('div', `mx-tiles${kinds.length > 1 ? ' is-wide' : ''}`);
      grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', label);
      for (const s of SOUNDS.filter((x) => kinds.includes(x.kind))) {
        const b = el('button', 'mx-tile'); b.type = 'button';
        b.append(art(s), el('span', '', s.name || s.title));
        b.addEventListener('click', () => {
          if (mix.has(s.id)) mix.delete(s.id);
          else {
            // One piece of music at a time, as in the app.
            if (s.kind === 'music') SOUNDS.filter((x) => x.kind === 'music').forEach((x) => mix.delete(x.id));
            mix.set(s.id, s.vol);
          }
          starter = -1;
          update();
        });
        tiles.set(s.id, b);
        grid.append(b);
      }
      pal.append(grid);
    }

    const main = el('div', 'mx-main');
    const canvas = el('canvas', 'mx-wave'); canvas.setAttribute('aria-hidden', 'true');
    const list = el('div', 'mx-strips');
    const bar = el('div', 'mx-bar');
    const go = el('button', 'mx-play'); go.type = 'button';
    const words = el('div', 'mx-words');
    const title = el('strong', 'mx-title'); title.setAttribute('aria-live', 'polite');
    const note = el('span', 'mx-note');
    words.append(title, note);
    bar.append(go, words);
    main.append(canvas, list, bar);
    go.addEventListener('click', () => { playing = !playing; update(); });

    root.textContent = '';
    root.append(ideas, pal, main);

    function strip(s) {
      const n = el('div', 'mx-strip');
      const text = el('div', 'mx-strip-text');
      const sub = el('span', '', s.sub);
      text.append(el('strong', '', s.name || s.title), sub);
      const x = el('button', 'mx-x'); x.type = 'button'; x.setAttribute('aria-label', `Remove ${s.name || s.title}`);
      x.append(icon('close'));
      x.addEventListener('click', () => { mix.delete(s.id); starter = -1; update(); tiles.get(s.id).focus({ preventScroll: true }); });
      const vol = el('input', 'mx-range');
      Object.assign(vol, { type: 'range', min: 0, max: 100, step: 1 });
      vol.setAttribute('aria-label', `${s.name || s.title} volume`);
      vol.addEventListener('input', () => {
        const v = Number(vol.value) / 100;
        mix.set(s.id, v);
        vol.style.setProperty('--v', `${vol.value}%`);
        Sound.volume(s.id, v);
        if (still) draw();
      });
      n.append(art(s), text, vol, x);
      return { n, vol, sub, s };
    }

    function status() {
      let loading = false;
      for (const [id, x] of strips) {
        const st = playing ? Sound.state(id) : '';
        if (st === 'loading') loading = true;
        x.n.classList.toggle('is-error', st === 'error');
        x.sub.textContent = st === 'error' ? 'Couldn’t load. Press pause, then play.' : x.s.sub;
      }
      note.textContent = !mix.size ? 'Nothing plays until you press play.'
        : loading ? 'Loading your sounds…'
          : playing ? 'Playing. Move a slider or add a sound.'
            : mix.has('beat') ? 'Press play. Headphones on for the beat.' : 'Press play to hear it.';
    }

    function update() {
      if (!mix.size) playing = false;
      const chosen = SOUNDS.filter((s) => mix.has(s.id));
      const full = chosen.filter((s) => s.kind === 'scape').length >= MAX_SCAPES;
      for (const s of SOUNDS) {
        const on = mix.has(s.id);
        tiles.get(s.id).setAttribute('aria-pressed', String(on));
        tiles.get(s.id).disabled = full && !on && s.kind === 'scape';
      }
      for (const [id, x] of strips) if (!mix.has(id)) { x.n.remove(); strips.delete(id); }
      chosen.forEach((s, i) => {
        if (!strips.has(s.id)) strips.set(s.id, strip(s));
        const { n, vol } = strips.get(s.id);
        vol.value = Math.round(mix.get(s.id) * 100);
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
      paint();
    }
    function quiet() { if (playing) { playing = false; update(); } }

    // ── one line per sound, as tall as it is loud ──
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0, t = 0, last = 0, seen = false;
    const heights = new Map();
    function draw() {
      const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
      if (!w) return;
      if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
      const c = canvas.getContext('2d');
      c.setTransform(d, 0, 0, d, 0, 0);
      c.clearRect(0, 0, w, h);
      c.strokeStyle = getComputedStyle(canvas).color;
      SOUNDS.forEach((s, i) => {
        const want = mix.get(s.id) || 0, now = heights.has(s.id) ? heights.get(s.id) : want;
        const a = still ? want : now + (want - now) * 0.12;
        heights.set(s.id, a);
        if (a < 0.01) return;
        const cycles = s.kind === 'beat' ? 13 : s.kind === 'pulse' ? 10 : 1.6 + (i % 5) * 0.85;
        c.globalAlpha = 0.45 + 0.5 * a;
        c.lineWidth = s.kind === 'music' ? 3 : 2;
        c.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const u = x / w;
          const y = h / 2 + Math.sin(u * Math.PI) * a * h * 0.43 * Math.sin(u * Math.PI * 2 * cycles + i * 1.7 + t * (0.7 + (i % 4) * 0.35));
          if (x) c.lineTo(x, y); else c.moveTo(x, y);
        }
        c.stroke();
      });
    }
    function tick(now) {
      frame = 0;
      t += Math.min(0.05, (now - last) / 1000) * (playing ? 2.2 : 0.35);
      last = now;
      draw();
      if (seen) frame = requestAnimationFrame(tick);
    }
    function paint() {
      if (still) draw();
      else if (seen && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    }
    new IntersectionObserver((es) => {
      seen = es[es.length - 1].isIntersecting;
      if (!seen) quiet();              // scrolled away: fade out rather than play from out of sight
      paint();
    }).observe(root);
    window.addEventListener('resize', draw);
    window.addEventListener('pagehide', quiet);

    update();
    draw();
  }

  document.querySelectorAll('[data-mix]').forEach(mount);
})();
