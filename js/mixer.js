/* ═══════════════════════════════════════════════════════════════════════
   mixer.js — "Custom" in the Tune Library: design your own focus sound

   The person taps sounds in the palette (beats, soundscapes, music) and sets each one's
   volume in the mix beside it. Every change is heard at once. What is being designed is a
   list of layers, the `layers` of Audio.customTune (js/audio.js), which names it, plays it
   and saves it. js/tunes.js owns the dialog and calls mount / sync / load.
   ═══════════════════════════════════════════════════════════════════════ */
const Mixer = (() => {
  'use strict';

  const NEW_VOL = { binaural: 0.5, isochronic: 0.45, tone: 0.4, scape: 0.7, music: 0.8 };
  const MAX_SCAPES = 4;
  const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];

  const TONES = {
    binaural: { label: 'Binaural beat', hint: 'A soft beat made by a slightly different tone in each ear. Wear headphones.', icon: 'headphones',
      bg: 'linear-gradient(135deg,#3a2f7a 0%,#7c6cf2 100%)', freq: 'Tone', beat: 'Beat speed',
      picks: [['Memory', 200, 6], ['Focus flow', 220, 10], ['Laser focus', 240, 14]] },
    isochronic: { label: 'Isochronic pulse', hint: 'One tone that pulses in a steady rhythm. Works on speakers too.', icon: 'pulse',
      bg: 'linear-gradient(135deg,#1d6d66 0%,#53ccb8 100%)', freq: 'Tone', beat: 'Pulse speed',
      picks: [['Steady', 240, 6], ['Flow', 256, 8], ['Drive', 320, 12]] },
    tone: { label: 'Pure tone', hint: 'A single, unchanging note.', icon: 'wave',
      bg: 'linear-gradient(135deg,#8a4f18 0%,#f0b45a 100%)', freq: 'Tone', beat: null,
      picks: [['Low hum', 110, 0], ['Warm', 220, 0], ['Calm', 432, 0]] },
  };

  const beat = (type, freq, hz, vol) => ({ type, freq, beat: hz, wave: 'sine', vol });
  const scape = (id, vol) => ({ type: 'scape', id, vol });
  const genre = (id, vol) => ({ type: 'music', id: `genre:${id}`, vol });
  const STARTERS = [
    { name: 'Rainy library', layers: [beat('binaural', 220, 10, 0.4), scape('scape-steady-rain', 0.65), genre('Lofi', 0.8)] },
    { name: 'Night by the fire', layers: [scape('scape-campfire-glow', 0.75), scape('scape-cricket-night', 0.45), genre('Piano', 0.75)] },
    { name: 'Ocean reading', layers: [beat('isochronic', 240, 6, 0.35), scape('scape-ocean-tide', 0.8), genre('Ambient', 0.65)] },
    { name: 'Deep work', layers: [beat('binaural', 240, 14, 0.45), scape('color-brown-earth', 0.75)] },
  ];

  let ui = null;            // { el, icon } from tunes.js
  let dom = null;
  let layers = [];
  let palette = 'scapes';
  let genreId = '';
  let paused = false;       // the person paused this mix: changes stay silent until they press Play
  let timer = 0;

  const inDemo = () => typeof Demo !== 'undefined' && Demo.on();
  const spec = () => ({ layers });
  const tune = () => (layers.length ? Audio.customTune(spec()) : null);
  const customTrack = () => { const t = Audio.currentTrack(); return t && t.custom ? t : null; };
  const playing = () => { const t = tune(), c = customTrack(); return !!t && !!c && c.id === t.id && Audio.isMusicPlaying(); };
  const find = (key) => layers.find((l) => l.key === key);

  // Keep the layers in the order, and with the keys, that the audio engine gives them.
  function setLayers(list) {
    const t = list.length ? Audio.customTune({ layers: list }) : null;
    layers = t ? t.layers.map((l) => ({ type: l.type, key: l.key, id: l.id, genre: l.genre, freq: l.freq, beat: l.beat, wave: l.wave, vol: l.vol, title: l.title })) : [];
  }

  function load(t) { if (t && t.layers) { setLayers(t.layers); paused = false; } }

  /* The mix changed. It is heard straight away unless the person paused it; in the demo it
     waits for Play, which asks for a free account. */
  function commit(fade) {
    clearTimeout(timer);
    if (!layers.length) { if (customTrack() && Audio.isMusicPlaying()) Audio.pauseMusic(); return; }
    if (!paused && !inDemo()) Audio.playCustom(spec(), fade || 0.6);
  }

  function change(list, fade) {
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
    else change(layers.filter((l) => l.key !== key).concat(Object.assign({ vol: on ? on.vol : NEW_VOL[layer.type] }, layer)));
  }

  function surprise() {
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    const scapes = Audio.tunes().filter((t) => t.toneKind === 'color');
    const type = any(['binaural', 'isochronic']);
    const pick = any(TONES[type].picks);
    const list = [beat(type, pick[1], pick[2], 0.4)];
    if (scapes.length) list.push(scape(any(scapes).id, 0.7));
    const genres = Audio.genres();
    if (genres.length) list.push(genre(any(genres).name, 0.75));
    paused = false;
    change(list, 0.8);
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

    if (palette === 'beats') {
      for (const [type, d] of Object.entries(TONES)) {
        const on = find(type);
        const card = el('div', 'pf-mix-tone');
        const art = el('span', 'pf-mix-art'); art.style.background = d.bg; art.append(icon(d.icon));
        const text = el('div', 'pf-mix-tone-text');
        text.append(el('strong', '', { text: d.label }), el('span', '', { text: d.hint }));
        const picks = el('div', 'pf-mix-picks');
        for (const [name, freq, hz] of d.picks) {
          const same = !!on && on.freq === freq && on.beat === hz;
          const b = pickButton('pf-mix-pick', same, `${d.label}: ${name}`, () => {
            if (same) { toggle({}, type); return; }
            change(layers.filter((l) => l.key !== type).concat({ type, freq, beat: hz, wave: on ? on.wave : 'sine', vol: on ? on.vol : NEW_VOL[type] }));
          });
          b.append(el('span', '', { text: name }), el('small', '', { text: `${hz || freq} Hz` }));
          picks.append(b);
        }
        card.append(art, text, picks);
        dom.palette.append(card);
      }
    } else if (palette === 'scapes') {
      const grid = el('div', 'pf-mix-grid');
      const full = layers.filter((l) => l.type === 'scape').length >= MAX_SCAPES;
      for (const t of Audio.tunes().filter((x) => x.toneKind === 'color')) {
        const key = `scape:${t.id}`;
        const on = !!find(key);
        const b = pickButton('pf-mix-tile', on, t.title, () => toggle({ type: 'scape', id: t.id }, key));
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
        const add = (id, title, sub) => {
          const on = !!cur && cur.id === id;
          const b = pickButton('pf-mix-track', on, title, () => toggle({ type: 'music', id }, 'music'));
          const art = el('span', 'pf-mix-art'); art.style.background = `linear-gradient(135deg, ${g.art[0]}, ${g.art[1]})`; art.append(icon('note'));
          const text = el('span', 'pf-mix-track-text');
          text.append(el('strong', '', { text: title }), el('span', '', { text: sub }));
          b.append(art, text, el('span', 'pf-mix-tick', { 'aria-hidden': 'true', text: on ? '✓' : '+' }));
          list.append(b);
        };
        if (g.tracks.length > 1) add(`genre:${g.name}`, `All ${g.title}`, 'One song after another');
        for (const t of g.tracks) add(t.id, t.title, `${t.artist} · repeats`);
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

  function artOf(l) {
    const { el, icon } = ui;
    const art = el('span', 'pf-mix-art');
    if (TONES[l.type]) { art.style.background = TONES[l.type].bg; art.append(icon(TONES[l.type].icon)); return art; }
    if (l.type === 'scape') {
      const t = Audio.trackById(l.id);
      art.style.background = t.bg; art.style.color = t.fg; art.append(TuneArt.draw(t.icon) || icon('wave'));
      return art;
    }
    const t = l.genre ? null : Audio.trackById(l.id);
    const g = Audio.genreInfo(l.genre || (t && t.genre));
    art.style.background = `linear-gradient(135deg, ${g.art[0]}, ${g.art[1]})`;
    art.append(icon('note'));
    return art;
  }

  function renderStrips() {
    const { el, icon } = ui;
    dom.strips.textContent = '';
    dom.clear.hidden = !layers.length;
    if (!layers.length) {
      const empty = el('div', 'pf-mix-empty');
      empty.append(el('strong', '', { text: 'Tap any sound to start' }), el('p', '', { text: 'Layer as many as you like and set how loud each one is. Or begin with one of these:' }));
      const row = el('div', 'pf-mix-starters');
      for (const s of STARTERS) {
        const b = el('button', 'pf-mix-starter', { type: 'button' });
        const names = Audio.customTune({ layers: s.layers });
        b.append(el('strong', '', { text: s.name }), el('span', '', { text: names ? names.layers.map((l) => l.title).join(' + ') : '' }));
        b.addEventListener('click', () => { paused = false; change(s.layers, 0.8); });
        row.append(b);
      }
      empty.append(row);
      dom.strips.append(empty);
      return;
    }
    for (const l of layers) {
      const strip = el('div', 'pf-mix-strip', { 'data-key': l.key });
      const tone = TONES[l.type];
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
        Audio.setMixVolume(spec(), l.key, l.vol);
      }));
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
    dom.save.title = saved ? 'In My custom focus beats' : 'Keep it in My custom focus beats';
    const state = on ? Audio.mixState() : {};
    for (const l of layers) {
      const strip = Array.from(dom.strips.children).find((n) => n.dataset.key === l.key);
      if (!strip) continue;
      const live = t.layers.find((n) => n.key === l.key);
      const pro = l.type === 'music' && !(l.genre ? Audio.tracksOfGenre(l.genre).length : Audio.tracks().some((x) => x.id === l.id));
      strip.classList.toggle('is-error', pro || state[l.key] === 'error');
      strip.querySelector('.pf-mix-strip-sub').textContent = pro ? 'Part of Focus Pro'
        : state[l.key] === 'error' ? 'Couldn’t load. Press pause, then play, to try again.'
          : state[l.key] === 'loading' ? 'Loading…'
            : TONES[l.type] ? (live ? live.title : '') : l.type === 'scape' ? 'Soundscape' : l.genre ? 'Music, one song after another' : 'Music, repeats';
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
    sync();
  }

  /* Build the mixer: `content` holds the palette and the mix, `bar` stays in view below them. */
  function mount(content, bar, tools) {
    ui = tools;
    const { el } = ui;
    const c = customTrack();
    if (c && Audio.isMusicPlaying()) load(c);
    else if (!layers.length) load(c || Audio.lastMix());
    dom = {};
    const left = el('section', 'pf-mix-pal', { 'aria-label': 'Sounds to add' });
    dom.tabs = el('div', 'pf-mix-tabs', { role: 'group', 'aria-label': 'Kind of sound' });
    for (const [id, label] of [['scapes', 'Soundscapes'], ['music', 'Music'], ['beats', 'Beats & tones']]) {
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
    head.append(el('h3', '', { text: 'Your mix' }), dom.clear, dice);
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

  return { mount, unmount, sync, load };
})();
window.Mixer = Mixer;
