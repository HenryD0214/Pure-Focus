/* ═══════════════════════════════════════════════════════════════════════
   mixer.js — "Custom" in the Tune Library: design your own focus sound

   The person taps sounds in the palette (beats, soundscapes, music) and sets each one's
   volume in the mix beside it. Every change is heard at once. What is being designed is a
   list of layers, the `layers` of Audio.customTune (js/audio.js), which names it, plays it
   and saves it. js/tunes.js owns the dialog and calls mount / sync / load.
   ═══════════════════════════════════════════════════════════════════════ */
const Mixer = (() => {
  'use strict';

  const MAX_SCAPES = 4;
  const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];

  const TONES = {
    binaural: { label: 'Binaural beat', hint: 'A soft beat made by a slightly different tone in each ear. Wear headphones.', icon: 'headphones', kind: 'binaural',
      bg: 'linear-gradient(135deg,#3a2f7a 0%,#7c6cf2 100%)', freq: 'Tone', beat: 'Beat speed' },
    isochronic: { label: 'Isochronic pulse', hint: 'One tone that pulses in a steady rhythm. Works on speakers too.', icon: 'pulse', kind: 'isochronic',
      bg: 'linear-gradient(135deg,#1d6d66 0%,#53ccb8 100%)', freq: 'Tone', beat: 'Pulse speed' },
    tone: { label: 'Pure tone', hint: 'A single, unchanging note.', icon: 'wave',
      bg: 'linear-gradient(135deg,#8a4f18 0%,#f0b45a 100%)', freq: 'Tone', beat: null,
      picks: [
        { title: 'Low Hum', use: 'Masking · Deep work', type: 'Pure tone 110 Hz', freq: 110, beat: 0 },
        { title: 'Warm Tone', use: 'Reading · Writing', type: 'Pure tone 220 Hz', freq: 220, beat: 0 },
        { title: 'Calm Tone', use: 'Unwinding · Review', type: 'Pure tone 432 Hz', freq: 432, beat: 0 }] },
  };

  // Every beat and pulse of the Tune Library, under its own name and description.
  const picksOf = (type) => TONES[type].picks || Audio.tunes().filter((t) => t.toneKind === TONES[type].kind)
    .map((t) => ({ title: t.title, use: t.use, type: t.type, freq: t.carrierHz, beat: t.beatHz, tune: t }));
  const pickOf = (l) => picksOf(l.type).find((p) => p.freq === l.freq && p.beat === l.beat);

  /* Volumes that make any combination sound finished: music leads, soundscapes share the space
     under it (or lead when there is no music), beats and tones sit just inside. Every recording is
     already matched in loudness, so the total stays about the same however many sounds there are
     (most ready-made mixes measure -17 to -19 LUFS, a song on its own -16). A sound with sharp peaks, like a
     crackle or a clock, is set 3 dB lower beside others: it stands out by itself. */
  function balance(list) {
    const music = list.some((l) => l.type === 'music');
    const scapes = list.filter((l) => l.type === 'scape').length;
    return list.map((l) => {
      if (l.type === 'music') return 0.9;
      if (l.type !== 'scape') return list.length === 1 ? 0.75 : l.type === 'tone' ? 0.34 : 0.42;
      const t = Audio.trackById(l.id) || {};
      const sharp = list.length > 1 && t.truePeakDb - t.lufs >= 13.5;
      const db = (music ? -8 : -1.5) - 10 * Math.log10(scapes) - (sharp ? 3 : 0);
      return Math.round(Math.pow(10, db / 40) * 100) / 100;          // a slider's level is its square
    });
  }

  const beat = (type, freq, hz) => ({ type, freq, beat: hz, wave: 'sine' });
  // `pos`: where it sits around the listener (js/spatial.js). The main sounds stay at You.
  const scape = (id, pos) => ({ type: 'scape', id, pos });
  const genre = (id) => ({ type: 'music', id: `genre:${id}` });
  const LEFT = [-0.5, -0.3], RIGHT = [0.5, -0.3];
  const STARTERS = [
    { name: 'Rainy library', use: 'Reading · Essays', layers: [beat('binaural', 220, 10), scape('scape-steady-rain'), genre('Lofi')] },
    { name: 'Night by the fire', use: 'Evening study', layers: [scape('scape-campfire-glow'), scape('scape-cricket-night', LEFT), genre('Piano')] },
    { name: 'Ocean reading', use: 'Reading · Notes', layers: [beat('isochronic', 240, 6), scape('scape-ocean-tide'), genre('Ambient')] },
    { name: 'Deep work', use: 'Hard problems', layers: [beat('binaural', 240, 14), scape('color-brown-earth')] },
    { name: 'Rainy café', use: 'Writing · Ideas', layers: [scape('scape-corner-cafe'), scape('scape-attic-window', RIGHT), genre('Jazz')] },
    { name: 'Forest study', use: 'Fresh start', layers: [beat('binaural', 220, 10), scape('scape-forest-brook', RIGHT), scape('scape-forest-morning')] },
    { name: 'Night train', use: 'Long sessions', layers: [scape('scape-night-train'), scape('scape-steady-rain', LEFT), genre('Chill')] },
    { name: 'Storm shelter', use: 'Calm focus', layers: [scape('scape-distant-thunder', [0, -0.5]), scape('scape-hearth')] },
    { name: 'Study hall', use: 'Exam prep', layers: [scape('scape-reading-room'), scape('scape-pencil-paper', RIGHT), genre('Classical')] },
    { name: 'Night drive', use: 'Coding · Energy', layers: [beat('binaural', 240, 14), scape('scape-night-drive'), genre('Synthwave')] },
  ];
  // Soundscape categories that go with any music, for "Surprise me".
  const EASY = ['rain', 'ocean', 'rivers-lakes', 'forest-birds', 'wind', 'night', 'fire-cabin'];

  let ui = null;            // { el, icon } from tunes.js
  let dom = null;
  let layers = [];          // `auto`: its volume is ours to balance, until the person moves the slider
  let before = null;        // the mix a ready-made one replaced
  let palette = 'scapes';
  let genreId = '';
  let place = '';           // the soundscape category shown in the palette
  let paused = false;       // the person paused this mix: changes stay silent until they press Play
  let timer = 0;

  const inDemo = () => typeof Demo !== 'undefined' && Demo.on();
  const spec = () => ({ layers });
  const tune = () => (layers.length ? Audio.customTune(spec()) : null);
  const customTrack = () => { const t = Audio.currentTrack(); return t && t.custom ? t : null; };
  const playing = () => { const t = tune(), c = customTrack(); return !!t && !!c && c.id === t.id && Audio.isMusicPlaying(); };
  const find = (key) => layers.find((l) => l.key === key);

  function rebalance() {
    const v = balance(layers);
    layers.forEach((l, i) => { if (l.auto) l.vol = v[i]; });
  }

  // Keep the layers in the order, and with the keys, that the audio engine gives them.
  function setLayers(list) {
    const t = list.length ? Audio.customTune({ layers: list }) : null;
    const own = new Map(list.map((l) => [l.key || (l.type === 'scape' ? `scape:${l.id}` : l.type), l.auto]));
    layers = t ? t.layers.map((l) => ({ type: l.type, key: l.key, id: l.id, genre: l.genre, roll: l.roll, fx: l.fx, freq: l.freq, beat: l.beat, wave: l.wave, vol: l.vol, pos: l.pos, title: l.title, auto: own.get(l.key) !== false })) : [];
    rebalance();
  }

  // "Balance for me": heard at once, and stored like any volume the person sets.
  function balanceAll() {
    for (const l of layers) l.auto = true;
    rebalance();
    for (const l of layers) Audio.setMixVolume(spec(), l.key, l.vol);
    renderStrips();
    sync();
  }

  // Volumes that are what the balance would give are still ours; any others the person set.
  function load(t) {
    if (!t || !t.layers) return;
    const v = balance(t.layers);
    setLayers(t.layers.map((l, i) => Object.assign({}, l, { auto: Math.abs(l.vol - v[i]) < 0.011 })));
    before = null;
    paused = false;
  }

  /* The mix changed. It is heard straight away unless the person paused it; in the demo it
     waits for Play, which asks for a free account. */
  function commit(fade) {
    clearTimeout(timer);
    if (!layers.length) { if (customTrack() && Audio.isMusicPlaying()) Audio.pauseMusic(); return; }
    if (!paused && !inDemo()) Audio.playCustom(spec(), fade || 0.6);
  }

  function change(list, fade) {
    before = null;
    setLayers(list);
    commit(fade);
    renderPalette();
    const had = new Set(Array.from(dom.strips.children, (n) => n.dataset.key));
    renderStrips();
    sync();
    // Bring a new sound's slider into view, where the mix scrolls on its own.
    const added = Array.from(dom.strips.children).find((n) => n.dataset.key && !had.has(n.dataset.key));
    if (added && dom.strips.scrollHeight > dom.strips.clientHeight + 4) dom.strips.scrollTop = added.offsetTop - dom.strips.offsetTop - 8;
  }

  function toggle(layer, key) {
    const on = find(key);
    if (on && (key !== 'music' || on.id === layer.id)) change(layers.filter((l) => l.key !== key));
    else change(layers.filter((l) => l.key !== key).concat(Object.assign(on ? { vol: on.vol, pos: on.pos, auto: on.auto } : {}, layer)));
  }

  function surprise() {
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    const list = [];
    const scapes = Audio.soundscapes().filter((c) => EASY.includes(c.id)).flatMap((c) => c.playlists.flatMap((p) => p.tunes));
    if (scapes.length) list.push(scape(any(scapes).id));
    const genres = Audio.genres();
    if (genres.length) list.push(genre(any(genres).name));
    if (Math.random() < 0.6 || !list.length) {
      const type = any(['binaural', 'isochronic']);
      const pick = any(picksOf(type));
      list.push(beat(type, pick.freq, pick.beat));
    }
    paused = false;
    change(list, 0.8);
  }

  // A ready-made mix takes the place of the one being designed, which can be brought back.
  function useStarter(s) {
    const old = layers;
    paused = false;
    change(s.layers, 0.8);
    before = old.length ? old : null;
    renderStrips();
    sync();
  }

  // ---------- palette ----------

  function pickButton(cls, on, label, click) {
    const b = ui.el('button', cls, { type: 'button', 'aria-pressed': String(!!on), 'aria-label': label });
    b.classList.toggle('is-on', !!on);
    b.addEventListener('click', click);
    return b;
  }

  function renderPalette() {
    const { el, icon } = ui;
    dom.tabs.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.palette === palette;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const keep = dom.palette.scrollTop;
    const focused = dom.palette.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    dom.palette.textContent = '';

    if (palette === 'mixes') {
      const list = el('div', 'pf-mix-tracks');
      const cur = tune();
      for (const s of STARTERS) {
        const t = Audio.customTune({ layers: s.layers });
        if (!t || t.layers.length < s.layers.length) continue;
        const on = !!cur && cur.id === t.id;
        const b = pickButton('pf-mix-track', on, `${s.name}, ${s.use}`, () => useStarter(s));
        const art = artOf(t.layers.find((l) => l.type === 'scape'));
        const words = el('span', 'pf-mix-track-text');
        words.append(el('strong', '', { text: s.name }), el('span', '', { text: s.use }), el('span', 'pf-mix-track-type', { text: t.layers.map((l) => l.title).join(' + ') }));
        b.append(art, words, el('span', 'pf-mix-tick', { 'aria-hidden': 'true', text: on ? '✓' : '+' }));
        list.append(b);
      }
      dom.palette.append(list);
      if (!list.children.length) dom.palette.append(el('p', 'pf-tune-hint', { text: 'The sound library is still loading.' }));
    } else if (palette === 'beats') {
      for (const [type, d] of Object.entries(TONES)) {
        const on = find(type);
        const card = el('div', 'pf-mix-tone');
        const art = el('span', 'pf-mix-art'); art.style.background = d.bg; art.append(icon(d.icon));
        const text = el('div', 'pf-mix-tone-text');
        text.append(el('strong', '', { text: d.label }), el('span', '', { text: d.hint }));
        card.append(art, text);
        const list = el('div', 'pf-mix-tracks');
        for (const p of picksOf(type)) {
          const same = !!on && on.freq === p.freq && on.beat === p.beat;
          const b = pickButton('pf-mix-track', same, `${p.title}, ${p.use}, ${p.type}`, () => {
            if (same) change(layers.filter((l) => l.key !== type));
            else change(layers.filter((l) => l.key !== type).concat({ type, freq: p.freq, beat: p.beat, wave: on ? on.wave : 'sine', vol: on ? on.vol : undefined, pos: on && on.pos, auto: on ? on.auto : true }));
          });
          const pic = el('span', 'pf-mix-art'); pic.style.background = p.tune ? p.tune.bg : d.bg; pic.append(icon(d.icon));
          const words = el('span', 'pf-mix-track-text');
          words.append(el('strong', '', { text: p.title }), el('span', '', { text: p.use }), el('span', 'pf-mix-track-type', { text: p.type }));
          b.append(pic, words, el('span', 'pf-mix-tick', { 'aria-hidden': 'true', text: same ? '✓' : '+' }));
          list.append(b);
        }
        dom.palette.append(card, list);
      }
    } else if (palette === 'scapes') {
      const grid = el('div', 'pf-mix-grid');
      const full = layers.filter((l) => l.type === 'scape').length >= MAX_SCAPES;
      const places = Audio.soundscapes();
      if (!places.some((c) => c.id === place)) place = places.length ? places[0].id : '';
      const row = el('div', 'pf-mix-genres');
      for (const c of places) {
        const b = pickButton('pf-mix-genre', c.id === place, `Show ${c.title}`, () => { place = c.id; dom.palette.scrollTop = 0; renderPalette(); });
        const n = c.playlists.reduce((sum, p) => sum + p.tunes.filter((t) => find(`scape:${t.id}`)).length, 0);
        b.textContent = n ? `${c.title} · ${n}` : c.title;
        row.append(b);
      }
      dom.palette.append(row);
      for (const t of places.filter((c) => c.id === place).flatMap((c) => c.playlists.flatMap((p) => p.tunes))) {
        const key = `scape:${t.id}`;
        const on = !!find(key);
        const b = pickButton('pf-mix-tile', on, t.title, () => toggle({ type: 'scape', id: t.id, fx: Audio.presetOf(t.id) }, key));
        b.disabled = full && !on;
        const art = el('span', 'pf-mix-art'); art.style.background = t.bg; art.style.color = t.fg;
        art.append(TuneArt.draw(t.icon) || icon('wave'));
        b.append(art, el('span', 'pf-mix-tile-name', { text: t.title }));
        grid.append(b);
      }
      dom.palette.append(grid);
      if (full) dom.palette.append(el('p', 'pf-tune-hint', { text: `That’s ${MAX_SCAPES} soundscapes, the most one mix can hold. Take one out to add another.` }));
    } else {
      const genres = Audio.genres();
      const cur = find('music');
      const stations = Audio.stations().filter((s) => s.count);
      if (stations.length) genres.unshift({ name: 'stations', title: 'Stations', tracks: [] });
      if (cur && String(cur.id).startsWith('station:') && !genreId) genreId = 'stations';
      if (!genres.some((g) => g.name === genreId)) {
        const t = cur && !cur.genre ? Audio.trackById(cur.id) : null;
        genreId = (cur && cur.genre) || (t && t.genre) || (genres[0] && genres[0].name) || '';
      }
      const row = el('div', 'pf-mix-genres');
      for (const g of genres) {
        row.append(pickButton('pf-mix-genre', g.name === genreId, `Show ${g.title}`, () => { genreId = g.name; dom.palette.scrollTop = 0; renderPalette(); }));
        row.lastChild.textContent = g.title;
      }
      dom.palette.append(row);
      const g = genres.find((x) => x.name === genreId);
      if (g) {
        const list = el('div', 'pf-mix-tracks');
        const add = (id, title, sub, colors) => {
          const on = !!cur && cur.id === id;
          const b = pickButton('pf-mix-track', on, title, () => toggle({ type: 'music', id }, 'music'));
          const art = el('span', 'pf-mix-art'); art.style.background = `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`; art.append(icon('note'));
          const text = el('span', 'pf-mix-track-text');
          text.append(el('strong', '', { text: title }), el('span', '', { text: sub }));
          b.append(art, text, el('span', 'pf-mix-tick', { 'aria-hidden': 'true', text: on ? '✓' : '+' }));
          list.append(b);
        };
        if (g.tracks.length > 1) add(`genre:${g.name}`, `All ${g.title}`, 'One song after another', g.art);
        for (const t of g.tracks) add(t.id, t.title, `${t.artist} · repeats`, g.art);
        if (g.name === 'stations') for (const s of stations) add(`station:${s.id}`, s.title, s.subtitle, (Audio.stationInfo(s.id) || {}).art || ['#6b7280', '#1f2937']);
        else {
          // The same songs as the regular player on this plan; Pro has the rest.
          const more = Audio.libraryCount(g.name) - g.tracks.length;
          const pro = typeof PremiumGate !== 'undefined' && PremiumGate.isLocked();
          if (more > 0 && (inDemo() || pro)) {
            const b = el('button', 'pf-mix-more', { type: 'button', text: inDemo() ? 'Get more songs, free' : `${more} more ${g.title} ${more === 1 ? 'song' : 'songs'} with Focus Pro` });
            b.addEventListener('click', () => { if (inDemo()) Demo.ask('music'); else PremiumGate.openPro(); });
            list.append(b);
          }
        }
        dom.palette.append(list);
      } else dom.palette.append(el('p', 'pf-tune-hint', { text: 'The music library is still loading.' }));
    }
    dom.palette.scrollTop = keep;
    if (focused) { const b = Array.from(dom.palette.querySelectorAll('button')).find((x) => x.getAttribute('aria-label') === focused); if (b) b.focus({ preventScroll: true }); }
  }

  // ---------- the mix ----------

  function range(label, min, max, step, value, suffix, onInput) {
    const { el } = ui;
    const wrap = el('label', 'pf-mix-range');
    const out = el('output', '', { text: `${value}${suffix}` });
    const input = el('input', 'pf-tune-range', { type: 'range', min, max, step, value, 'aria-label': label });
    input.addEventListener('input', () => { out.textContent = `${input.value}${suffix}`; onInput(Number(input.value)); });
    wrap.append(el('span', '', { text: label.split(': ').pop() }), input, out);
    return wrap;
  }

  function retune(l, key, v) {
    l[key] = v;
    sync();
    clearTimeout(timer);
    timer = setTimeout(() => commit(0.15), 90);
  }

  function artOf(l, tools) {
    const { el, icon } = tools || ui;
    const art = el('span', 'pf-mix-art');
    if (TONES[l.type]) { art.style.background = TONES[l.type].bg; art.append(icon(TONES[l.type].icon)); return art; }
    if (l.type === 'scape') {
      const t = Audio.trackById(l.id);
      art.style.background = t.bg; art.style.color = t.fg; art.append(TuneArt.draw(t.icon) || icon('wave'));
      return art;
    }
    const t = l.roll ? null : Audio.trackById(l.id);
    const station = String(l.id).startsWith('station:') ? Audio.stationInfo(l.id.slice(8)) : null;
    const g = station && station.art ? station : Audio.genreInfo(l.genre || (t && t.genre));
    art.style.background = `linear-gradient(135deg, ${g.art[0]}, ${g.art[1]})`;
    art.append(icon('note'));
    return art;
  }

  function renderStrips() {
    const { el, icon } = ui;
    dom.strips.textContent = '';
    dom.clear.hidden = !layers.length;
    dom.space.hidden = !layers.length;
    if (!layers.length) {
      const empty = el('div', 'pf-mix-empty');
      empty.append(el('strong', '', { text: 'Tap any sound to start' }), el('p', '', { text: 'Pick a ready-made mix, or layer sounds of your own. The volumes balance themselves, and you can change each one.' }));
      dom.strips.append(empty);
      return;
    }
    const note = el('p', 'pf-mix-auto');
    dom.auto = () => {
      const all = layers.every((l) => l.auto);
      note.textContent = '';
      const link = (text, run) => { const b = el('button', 'pf-mix-link', { type: 'button', text }); b.addEventListener('click', run); return b; };
      if (before) note.append(document.createTextNode('Ready-made mix loaded. '), link('Bring back my mix', () => { const old = before; change(old, 0.6); }));
      else if (all) note.append('Volumes balance themselves. Move a slider to set your own.');
      else note.append(document.createTextNode('You set some volumes yourself. '), link('Balance for me', balanceAll));
    };
    dom.auto();
    dom.strips.append(note);
    for (const l of layers) {
      const strip = el('div', 'pf-mix-strip', { 'data-key': l.key });
      const tone = TONES[l.type];
      const presets = (l.type === 'scape' && (Audio.trackById(l.id) || {}).presets) || [];
      const name = tone ? tone.label : l.title;
      const head = el('div', 'pf-mix-strip-head');
      const text = el('div', 'pf-mix-strip-text');
      text.append(el('strong', '', { text: name }), el('span', 'pf-mix-strip-sub'));
      const x = el('button', 'pf-mix-x', { type: 'button', 'aria-label': `Remove ${name}`, title: 'Remove' });
      x.append(icon('close'));
      x.addEventListener('click', () => change(layers.filter((n) => n.key !== l.key)));
      head.append(artOf(l), text, x);
      strip.append(head, range(`${name}: Volume`, 0, 100, 1, Math.round(l.vol * 100), '%', (v) => {
        l.vol = v / 100;
        if (l.auto) { l.auto = false; dom.auto(); }
        Audio.setMixVolume(spec(), l.key, l.vol);
      }));
      if (presets.length) {
        const wrap = el('label', 'pf-mix-range pf-mix-preset');
        const sel = el('select', '', { 'aria-label': `${name}: Preset` });
        for (const p of [{ id: '', title: 'Natural' }].concat(presets)) sel.append(el('option', '', { value: p.id, text: p.title }));
        sel.value = l.fx || '';
        sel.addEventListener('change', () => { l.fx = sel.value; Audio.setMixPreset(spec(), l.key, l.fx); });
        wrap.append(el('span', '', { text: 'Preset' }), sel);
        strip.append(wrap);
      }
      if (tone) {
        strip.append(range(`${name}: ${tone.freq}`, 60, 900, 1, l.freq, ' Hz', (v) => retune(l, 'freq', v)));
        if (tone.beat) strip.append(range(`${name}: ${tone.beat}`, 1, 40, 0.5, l.beat, ' Hz', (v) => retune(l, 'beat', v)));
        const waves = el('div', 'pf-mix-waves', { role: 'group', 'aria-label': `${name}: Waveform` });
        for (const w of WAVES) {
          const b = el('button', 'pf-mix-wave', { type: 'button', 'aria-pressed': String(l.wave === w), text: w });
          b.addEventListener('click', () => {
            waves.querySelectorAll('button').forEach((n) => n.setAttribute('aria-pressed', String(n === b)));
            retune(l, 'wave', w);
          });
          waves.append(b);
        }
        strip.append(waves);
      }
      dom.strips.append(strip);
    }
  }

  // ---------- title, play, save ----------

  function sync() {
    if (!dom) return;
    const t = tune();
    const on = playing();
    dom.title.textContent = t ? t.title : 'Custom Focus - pick your first sound';
    dom.play.disabled = !t;
    dom.play.setAttribute('aria-label', on ? 'Pause' : 'Play this mix');
    dom.play.textContent = '';
    dom.play.append(ui.icon(on ? 'pause' : 'play'));
    dom.play.classList.toggle('is-loading', on && Audio.musicStatus().state === 'loading');
    const saved = !!t && Audio.isSavedCustom(t.id);
    dom.save.disabled = !t || saved;
    dom.save.textContent = saved ? 'Saved' : 'Save';
    dom.save.title = saved ? 'In My custom focus beats' : 'Keep it in My custom focus beats, where you can name it';
    const state = on ? Audio.mixState() : {};
    for (const l of layers) {
      const strip = Array.from(dom.strips.children).find((n) => n.dataset.key === l.key);
      if (!strip) continue;
      const live = t.layers.find((n) => n.key === l.key);
      const pro = l.type === 'music' && !(l.roll || Audio.tracks().some((x) => x.id === l.id));
      strip.classList.toggle('is-error', pro || state[l.key] === 'error');
      strip.querySelector('.pf-mix-strip-sub').textContent = pro ? 'Part of Focus Pro'
        : state[l.key] === 'error' ? 'Couldn’t load. Press pause, then play, to try again.'
          : state[l.key] === 'loading' ? 'Loading…'
            : TONES[l.type] ? (live ? [(pickOf(live) || {}).title, live.title].filter(Boolean).join(' · ') : '') : l.type === 'scape' ? 'Soundscape' : l.roll ? 'Music, one song after another' : 'Music, repeats';
    }
  }

  function togglePlay() {
    const t = tune();
    if (!t) return;
    if (inDemo()) { Demo.ask('tunes'); return; }
    if (playing()) { if (!Audio.justWoke()) { paused = true; Audio.pauseMusic(); } } else { paused = false; Audio.playCustom(spec()); }
    sync();
  }

  function save() {
    const t = tune();
    if (!t) return;
    if (inDemo()) { Demo.ask('tunes'); return; }
    Audio.saveCustom(t);
    ui.onSaved(t);
  }

  // Set where each sound comes from (js/spatial-ui.js), then come back here.
  function openSpace() {
    const t = tune();
    if (!t) return;
    if (inDemo()) { Demo.ask('tunes'); return; }
    ui.openSpace(t);
  }

  /* Build the mixer: `content` holds the palette and the mix, `bar` stays in view below them. */
  function mount(content, bar, tools) {
    ui = tools;
    const { el } = ui;
    const c = customTrack();
    if (c && Audio.isMusicPlaying()) load(c);
    else if (!layers.length) load(c || Audio.lastMix());
    if (!layers.length) palette = 'mixes';
    dom = {};
    const left = el('section', 'pf-mix-pal', { 'aria-label': 'Sounds to add' });
    dom.tabs = el('div', 'pf-mix-tabs', { role: 'group', 'aria-label': 'Kind of sound' });
    for (const [id, label] of [['mixes', 'Ready-made'], ['scapes', 'Soundscapes'], ['music', 'Music'], ['beats', 'Beats & tones']]) {
      const b = el('button', 'pf-mix-tab', { type: 'button', 'data-palette': id, text: label });
      b.addEventListener('click', () => { palette = id; dom.palette.scrollTop = 0; renderPalette(); });
      dom.tabs.append(b);
    }
    dom.palette = el('div', 'pf-mix-palette');
    left.append(dom.tabs, dom.palette);

    const right = el('section', 'pf-mix-main', { 'aria-label': 'Your mix' });
    const head = el('div', 'pf-mix-head');
    dom.clear = el('button', 'pf-mix-link', { type: 'button', text: 'Clear' });
    dom.clear.addEventListener('click', () => change([]));
    const dice = el('button', 'pf-mix-link', { type: 'button', text: 'Surprise me' });
    dice.addEventListener('click', surprise);
    dom.space = el('button', 'pf-mix-link', { type: 'button', text: 'Spatial mixer', title: 'Choose where around you each sound comes from' });
    dom.space.addEventListener('click', openSpace);
    head.append(el('h3', '', { text: 'Your mix' }), dom.clear, dice, dom.space);
    dom.strips = el('div', 'pf-mix-strips');
    right.append(head, dom.strips);
    const grid = el('div', 'pf-mix');
    grid.append(left, right);
    content.append(grid);

    dom.play = el('button', 'pf-mix-play', { type: 'button' });
    dom.play.addEventListener('click', togglePlay);
    const text = el('div', 'pf-mix-bar-text');
    dom.title = el('strong', 'pf-mix-title', { 'aria-live': 'polite' });
    text.append(dom.title, el('span', '', { text: 'Focus with it for more than a minute and it gets its own category in your reports.' }));
    dom.save = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button' });
    dom.save.addEventListener('click', save);
    bar.append(dom.play, text, dom.save);

    renderPalette();
    renderStrips();
    sync();
  }

  function unmount() { dom = null; }

  return { mount, unmount, sync, load, artOf, nameOf: (l) => (TONES[l.type] ? TONES[l.type].label : l.title) };
})();
window.Mixer = Mixer;
