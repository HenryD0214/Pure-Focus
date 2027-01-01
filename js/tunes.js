/* ═══════════════════════════════════════════════════════════════════════
   tunes.js — the Tune Library dialog: presets by kind, the mixer (js/mixer.js) and
   "My custom focus beats"

   This file is only the dialog. Tunes themselves are tracks of the Audio engine
   (js/audio.js, "tunes"): playing, pausing, volume, likes, the timer and the
   session log treat them like any track of the music library. The presets, with
   their names and colours, are `tunes` in assets/music/music.json. A tune's title
   is also its category in the saved focus history, so renaming one starts a new
   category.
   ═══════════════════════════════════════════════════════════════════════ */
const Tunes = (() => {
  'use strict';

  function el(tag, cls, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') n.textContent = String(v);
      else n.setAttribute(k, v === true ? '' : String(v));
    }
    return n;
  }

  function svgEl(name, attrs) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', name);
    if (attrs) for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  }

  function icon(name) {
    const s = svgEl('svg', { viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
    const add = (tag, a) => s.appendChild(svgEl(tag, a));
    if (name === 'lock') {
      add('rect', { x: '5', y: '10', width: '14', height: '10', rx: '2.6' });
      add('path', { d: 'M8.4 10V7.6a3.6 3.6 0 0 1 7.2 0V10' });
    } else if (name === 'headphones') {
      add('path', { d: 'M4 13.5a8 8 0 0 1 16 0' });
      add('rect', { x: '3', y: '13', width: '4', height: '7', rx: '1.5' });
      add('rect', { x: '17', y: '13', width: '4', height: '7', rx: '1.5' });
    } else if (name === 'pulse') {
      add('path', { d: 'M3 12h3l2-5 4 10 2-5h5' });
    } else if (name === 'wave') {
      add('path', { d: 'M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0' });
    } else if (name === 'spark') {
      add('path', { d: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3z' });
    } else if (name === 'sliders') {
      add('path', { d: 'M4 6h16M4 12h16M4 18h16' });
      add('circle', { cx: '8', cy: '6', r: '2', fill: 'currentColor', stroke: 'none' });
      add('circle', { cx: '16', cy: '12', r: '2', fill: 'currentColor', stroke: 'none' });
      add('circle', { cx: '10', cy: '18', r: '2', fill: 'currentColor', stroke: 'none' });
    } else if (name === 'play') {
      const p = svgEl('path', { d: 'M8 6.5v11l9-5.5L8 6.5z', fill: 'currentColor', stroke: 'none' }); s.appendChild(p);
    } else if (name === 'pause') {
      add('path', { d: 'M8 6v12M16 6v12' });
    } else if (name === 'note') {
      add('path', { d: 'M9 18V6l10-2v12' });
      add('circle', { cx: '6.5', cy: '18', r: '2.5' });
      add('circle', { cx: '16.5', cy: '16', r: '2.5' });
    } else if (name === 'edit') {
      add('path', { d: 'M4 20l1-4L16 5l3 3L8 19l-4 1z' });
    } else if (name === 'trash') {
      add('path', { d: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 10.5v6M13.5 10.5v6' });
    } else if (name === 'around') {
      add('circle', { cx: '12', cy: '12', r: '8.5', 'stroke-dasharray': '3.4 3.27' });
      add('circle', { cx: '12', cy: '12', r: '2.6', fill: 'currentColor', stroke: 'none' });
      add('circle', { cx: '18', cy: '6', r: '2.6', fill: 'currentColor', stroke: 'none' });
    } else if (name === 'back') {
      add('path', { d: 'M15 5l-7 7 7 7' });
    } else if (name === 'centre') {
      add('circle', { cx: '12', cy: '12', r: '2.6', fill: 'currentColor', stroke: 'none' });
      add('path', { d: 'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4' });
      add('circle', { cx: '12', cy: '12', r: '6.5' });
    } else if (name === 'orbit') {                // a sound on its way around you
      add('path', { d: 'M12.6 3.6A8.6 8.6 0 1 0 20.5 11.6' });
      add('circle', { cx: '12', cy: '12', r: '2.5', fill: 'currentColor', stroke: 'none' });
      add('circle', { cx: '18.1', cy: '5.9', r: '3.1', fill: 'currentColor', stroke: 'none' });
    } else if (name === 'close') {
      add('path', { d: 'M6 6l12 12M18 6 6 18' });
    }
    return s;
  }

  const CATEGORIES = [
    { id: 'focus', label: 'Focus beats', hint: 'Binaural beats for different focus modes. Headphones recommended.' },
    { id: 'pulse', label: 'Pulse tones', hint: 'Isochronic pulses with a steady rhythm.' },
    { id: 'ambient', label: 'Soundscapes', hint: 'Real recordings of nature and cozy places, each with its own presets.' },
    { id: 'custom', label: 'Custom focus', hint: 'Mix your own from music, soundscapes, beats and pulses.' },
    { id: 'mine', label: 'My custom focus beats', hint: 'The ones you made.' },
  ];

  const KIND = { focus: 'binaural', pulse: 'isochronic', ambient: 'color' };

  let panel = null;
  let panelOpen = false;
  let category = 'focus';
  let place = '';           // id of the soundscape category that is open; '' shows them all
  let opened = '';          // id of the soundscape whose presets are showing
  let naming = '';          // id of the custom tune whose name is being typed
  let sample = null;        // {id, prev, was, timer}: the custom tune being sampled
  let space = null;         // {t, back}: the custom tune in the spatial mixer, and the tab it was opened from
  let undo = null;          // {text, run}: the custom tune just deleted

  const presetsFor = (cat) => Audio.tunes().filter((t) => t.toneKind === KIND[cat] && !Audio.isHidden(t.id));
  const isOn = (id) => { const t = Audio.currentTrack(); return !!t && t.id === id && Audio.isMusicPlaying(); };

  // In the demo (js/demo.js) the parts that work come first.
  const demoFirst = (kind, list) => (typeof Demo === 'undefined' ? list : list.filter((x) => Demo.allows(kind, x.id)).concat(list.filter((x) => !Demo.allows(kind, x.id))));

  function toggleTune(t) {
    if (typeof Demo !== 'undefined' && !Demo.allows('tune', t.id)) { Demo.ask('tunes'); return; }
    if (isOn(t.id)) { if (!Audio.justWoke()) Audio.pauseMusic(); return; }
    Audio.playTune(t.id);
    close();
  }

  /* The mixers, My custom focus beats and the presets need Focus Pro (Audio.needsPro). Beats made
     before stay in the list, to rename, delete or wait for the plan. */
  const locked = () => Audio.needsPro();
  const inDemo = () => typeof Demo !== 'undefined' && Demo.on();
  function lockCard(title, desc) {
    return PremiumGate.overlay({ title, desc, cta: inDemo() ? 'Create my free account' : 'Unlock with Focus Pro', click: () => Audio.askForPro() });
  }
  function lockIcon() { const s = el('span', 'pf-lock-mini'); s.append(icon('lock')); return s; }

  const presetName = (t) => { const p = (t.presets || []).find((x) => x.id === Audio.presetOf(t.id)); return p ? `, ${p.title}` : ''; };

  // ---------- UI ----------
  function syncUI() {
    if (!panel || !panelOpen) return;
    const track = Audio.currentTrack();
    const tune = track && track.tune ? track : null;
    const status = Audio.musicStatus();
    const now = panel.querySelector('.pf-tune-now');
    if (!tune) now.textContent = 'Pick a sound · loops continuously';
    else if (status.state === 'loading') now.textContent = 'Loading…';
    else now.textContent = `${tune.name || tune.title}${presetName(tune)} · ${Audio.isMusicPlaying() ? 'looping' : 'paused'}`;
    now.classList.toggle('is-full', !!(tune && tune.custom));
    const err = panel.querySelector('.pf-tune-error');
    if (err) { err.hidden = !(tune && status.state === 'error'); err.textContent = status.message; }
    panel.querySelectorAll('.pf-tune-card').forEach((card) => {
      const id = card.getAttribute('data-id');
      const on = isOn(id);
      card.classList.toggle('is-playing', on);
      card.classList.toggle('is-loading', on && status.state === 'loading');
      card.setAttribute('aria-pressed', String(on));
      const playIcon = card.querySelector('.pf-tune-playicon');
      playIcon.textContent = '';
      playIcon.appendChild(icon(on ? 'pause' : 'play'));
    });
    panel.querySelectorAll('.pf-preset-box').forEach((box) => {
      const on = Audio.presetOf(box.dataset.id);
      box.querySelectorAll('.pf-preset').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === on)));
    });
    panel.querySelectorAll('.pf-scape-tile').forEach((b) => {
      b.classList.toggle('is-playing', !!tune && Audio.isMusicPlaying() && Audio.soundscapes().some((c) => c.id === b.dataset.place && c.playlists.some((p) => p.tunes.some((t) => t.id === tune.id))));
    });
    const pauseBtn = panel.querySelector('[data-tune-pause]');
    pauseBtn.disabled = !(tune && Audio.isMusicPlaying());
    if (space) SpatialMixer.sync();
    else if (category === 'custom') Mixer.sync();
    if (sample && !sample.held && !isOn(sample.id)) endSample(true);
    panel.querySelectorAll('.pf-mine').forEach((row) => {
      const on = isOn(row.dataset.id);
      row.classList.toggle('is-playing', on);
      const b = row.querySelector('.pf-mine-sample');
      b.textContent = '';
      b.append(icon(on ? 'pause' : 'play'), document.createTextNode(on ? (sample ? 'Stop sample' : 'Pause') : 'Sample'));
    });
    const vol = panel.querySelector('[data-tune-vol]');
    if (vol && document.activeElement !== vol) vol.value = String(Math.round((Number(Store.settings().musicVolume) || 0) * 100));
  }

  function renderTabs() {
    const tabs = panel.querySelector('.pf-tune-tabs');
    tabs.textContent = '';
    for (const c of CATEGORIES) {
      const b = el('button', 'pf-tune-tab', { type: 'button', role: 'tab', 'aria-selected': String(c.id === category) });
      b.classList.toggle('is-active', c.id === category);
      b.append(el('span', 'pf-tune-tab-label', { text: c.label }));
      if (c.id === 'custom' && locked()) { b.append(lockIcon()); b.setAttribute('aria-label', `${c.label}, Focus Pro`); }
      b.addEventListener('click', () => { category = c.id; place = ''; undo = null; naming = ''; leaveSpace(); renderBody(); });
      tabs.appendChild(b);
    }
  }

  function renderSettings(container) {
    const bar = el('div', 'pf-tune-settings');
    const volWrap = el('label', 'pf-tune-setting pf-tune-setting-vol');
    volWrap.append(el('span', 'pf-tune-setting-label', { text: category === 'custom' ? 'Overall volume' : 'Vol' }));
    // The one music volume, shared with the player and Settings › Sounds.
    const vol = el('input', 'pf-tune-range', { type: 'range', min: '0', max: '100', 'data-tune-vol': '1', 'aria-label': 'Music volume' });
    vol.addEventListener('input', () => {
      const v = Number(vol.value) / 100;
      Store.setSetting('musicVolume', v);
      Audio.setMusicVolume(v);
      vol.title = `${vol.value}%`;
    });
    volWrap.append(vol);
    bar.appendChild(volWrap);
    container.appendChild(bar);
  }

  function renderBody() {
    renderTabs();
    const content = panel.querySelector('.pf-tune-content');
    const scroll = content.dataset.category === category + place ? content.scrollTop : 0;
    content.dataset.category = category + place;
    content.textContent = '';
    const bar = panel.querySelector('.pf-mix-bar');
    bar.textContent = '';
    bar.hidden = (category !== 'custom' && !space) || locked();
    Mixer.unmount();
    SpatialMixer.unmount();
    panel.classList.toggle('is-scapes', category === 'ambient' && !space);
    panel.classList.toggle('is-mixer', category === 'custom' || !!space);
    panel.classList.toggle('is-space', !!space);
    const err = el('div', 'pf-tune-error');
    err.hidden = true;
    content.appendChild(err);

    if (space) {
      SpatialMixer.mount(content, bar, { el, icon, tune: space.t, play: playSpace,
        // A beat known only from its focus history is saved with its first change.
        keep: space.back === 'mine' ? () => Audio.saveCustom(space.t, space.t.created) : null,
        saves: space.back === 'mine' ? 'Every change is saved as you make it.' : Audio.isSavedCustom(space.t.id) ? 'Every change is saved as you make it.' : 'Press Done, then Save, to keep it.',
        done: () => { const s = space; leaveSpace(); if (s.back === 'custom') Mixer.load(s.t); renderBody(); focusBack(s.t.id); } });
      syncUI();
      return;
    }
    renderSettings(content);
    if (category === 'custom' && locked()) renderLockedMixer(content, bar);
    else if (category === 'custom') Mixer.mount(content, bar, { el, icon, onSaved, openSpace: (t) => openSpace(t, 'custom') });
    else if (category === 'mine') renderMine(content);
    else if (category === 'ambient') renderScapes(content);
    else renderCards(content, demoFirst('tune', presetsFor(category)));
    content.scrollTop = scroll;
    syncUI();
  }

  // The mixer behind its lock: there to see, not to press.
  function renderLockedMixer(content, bar) {
    content.textContent = '';
    const view = el('div', 'pf-mix-view', { inert: '', 'aria-hidden': 'true' });
    const box = el('div', 'pf-mix-locked');
    Mixer.mount(view, bar, { el, icon, onSaved, openSpace: () => {} });
    box.append(view, lockCard('Mix your own focus sound', 'Layer rain, music and beats, then place each one around you in 3D. The mixers are part of Focus Pro.'));
    content.append(box);
  }

  function renderCards(content, items) {
    const list = el('div', 'pf-tune-list');
    for (const t of items) {
      const card = el('button', 'pf-tune-card', { type: 'button', 'data-id': t.id, 'aria-pressed': 'false' });
      card.style.setProperty('--tune-bg', t.bg);
      card.style.setProperty('--tune-fg', t.fg);
      card.style.setProperty('--tune-accent', t.color);

      const art = el('div', 'pf-tune-icon');
      art.appendChild(TuneArt.draw(t.icon) || icon(t.icon));

      const body = el('div', 'pf-tune-body-text');
      body.append(el('div', 'pf-tune-name', { text: t.title }));
      body.append(el('div', 'pf-tune-sub', { text: t.subtitle }));
      const meta = el('div', 'pf-tune-meta');
      meta.append(el('span', 'pf-tune-chip', { text: t.use }));
      meta.append(el('span', 'pf-tune-chip pf-tune-chip-muted', { text: t.type }));
      body.appendChild(meta);

      const action = el('div', 'pf-tune-action');
      const playIcon = el('span', 'pf-tune-playicon');
      playIcon.appendChild(icon('play'));
      action.appendChild(playIcon);

      card.append(art, body, action);
      if (typeof Demo !== 'undefined' && !Demo.allows('tune', t.id)) {
        card.classList.add('demo-locked');
        card.append(el('span', 'demo-badge', { text: 'Unlock free' }));
      }
      card.addEventListener('click', () => (t.toneKind === 'color' ? toggleScape(t) : toggleTune(t)));
      list.appendChild(card);
      if (t.toneKind === 'color' && t.id === opened) list.appendChild(presetBox(t));
    }
    content.appendChild(list);
  }

  // ---------- Soundscapes: categories, their playlists, and the presets of each sound ----------

  const shownScapes = () => Audio.soundscapes().map((c) => Object.assign({}, c, {
    playlists: c.playlists.map((p) => Object.assign({}, p, { tunes: demoFirst('tune', p.tunes.filter((t) => !Audio.isHidden(t.id))) })).filter((p) => p.tunes.length),
  })).filter((c) => c.playlists.length);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // The dialog stays open, so that the presets are there to try. Pressing the sound again pauses it.
  function toggleScape(t) {
    if (typeof Demo !== 'undefined' && !Demo.allows('tune', t.id)) { Demo.ask('tunes'); return; }
    if (isOn(t.id)) { if (!Audio.justWoke()) Audio.pauseMusic(); } else Audio.playTune(t.id);
    if (opened !== t.id) { opened = t.id; renderBody(); focusOn(`.pf-tune-card[data-id="${t.id}"]`); } else syncUI();
  }

  function focusOn(sel) { const n = panel.querySelector(sel); if (n) n.focus({ preventScroll: true }); }

  function presetBox(t) {
    const box = el('div', 'pf-preset-box', { role: 'group', 'aria-label': `How ${t.title} sounds`, 'data-id': t.id });
    box.style.setProperty('--tune-accent', t.color);
    const row = el('div', 'pf-presets');
    for (const p of [NATURAL].concat(t.presets || [])) {
      const b = el('button', 'pf-preset', { type: 'button', 'data-preset': p.id });
      b.append(el('strong', '', { text: p.title }), el('span', '', { text: p.note }));
      const pro = !!p.id && locked();
      if (pro) { b.classList.add('is-locked'); b.append(lockIcon()); b.setAttribute('aria-label', `${p.title}, ${p.note}, Focus Pro`); }
      b.addEventListener('click', () => {
        if (pro) { Audio.askForPro(); return; }
        Audio.setPreset(t.id, p.id);
        if (!isOn(t.id)) Audio.playTune(t.id);
        syncUI();
      });
      row.append(b);
    }
    box.append(row);
    return box;
  }
  const NATURAL = { id: '', title: 'Natural', note: 'The recording as it is' };

  function renderScapes(content) {
    const all = shownScapes();
    const cur = all.find((c) => c.id === place);
    if (!cur) {
      place = '';
      const grid = el('div', 'pf-scape-grid');
      for (const c of all) {
        const tunes = c.playlists.flatMap((p) => p.tunes);
        const b = el('button', 'pf-scape-tile', { type: 'button', 'data-place': c.id });
        const pics = el('span', 'pf-scape-pics', { 'aria-hidden': 'true' });
        for (const t of tunes.slice(0, 3)) {
          const art = el('span', 'pf-mix-art');
          art.style.background = t.bg; art.style.color = t.fg;
          art.append(TuneArt.draw(t.icon) || icon('wave'));
          pics.append(art);
        }
        b.append(pics, el('strong', '', { text: c.title }), el('span', 'pf-scape-sub', { text: c.subtitle }),
          el('span', 'pf-scape-count', { text: `${plural(tunes.length, 'sound')} · ${plural(c.playlists.length, 'playlist')}` }));
        b.addEventListener('click', () => {
          place = c.id;
          const on = Audio.currentTrack();
          opened = on && tunes.some((t) => t.id === on.id) ? on.id : '';
          renderBody();
          focusOn('.pf-scape-back');
        });
        grid.append(b);
      }
      content.append(el('p', 'pf-tune-custom-intro pf-scape-intro', { text: 'Real recordings. Pick a place, then choose how each sound reaches you.' }), grid);
      return;
    }
    const head = el('div', 'pf-scape-head');
    const back = el('button', 'pf-scape-back', { type: 'button', 'aria-label': 'All soundscapes', title: 'All soundscapes' });
    back.append(icon('back'));
    back.addEventListener('click', () => { const from = place; place = ''; renderBody(); focusOn(`.pf-scape-tile[data-place="${from}"]`); });
    const words = el('div', '');
    words.append(el('h3', '', { text: cur.title }), el('p', '', { text: cur.subtitle }));
    head.append(back, words);
    content.append(head);
    for (const p of cur.playlists) {
      const sec = el('section', 'pf-scape-list', { 'aria-label': p.title });
      sec.append(el('h4', '', { text: p.title }));
      renderCards(sec, p.tunes);
      content.append(sec);
    }
  }

  // ---------- My custom focus beats ----------

  const dateText = (iso) => (iso ? `Created ${new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}` : 'Created before dates were kept');
  const spanText = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${Math.round(min % 60) ? ` ${Math.round(min % 60)} min` : ''}` : `${Math.round(min)} min`);

  function design(t) {
    if (t) Mixer.load(t);
    category = 'custom';
    undo = null;
    renderBody();
  }

  const focusRunning = () => typeof Timer !== 'undefined' && Timer.isRunning() && Timer.mode() === 'focus';

  // Saved in the mixer: on to the list, with its name ready to be typed.
  function onSaved(t) {
    if (!focusRunning() && Audio.isMusicPlaying()) Audio.pauseMusic();
    category = 'mine';
    undo = null;
    naming = t.id;
    renderBody();
  }

  /* A sample plays the tune for a short while, then puts back the music that was chosen before. */
  const SAMPLE_SEC = 20;
  function toggleSample(t) {
    if (isOn(t.id)) { if (sample) endSample(); else if (!Audio.justWoke()) Audio.pauseMusic(); return; }
    const from = sample || { prev: Audio.source(), was: Audio.isMusicPlaying() };
    if (sample) clearTimeout(sample.timer);
    sample = null;
    Audio.playTune(t.id, 0.4);
    sample = { id: t.id, prev: from.prev, was: from.was, timer: setTimeout(() => endSample(), SAMPLE_SEC * 1000) };
    syncUI();
  }

  // `taken`: other music has been picked or paused meanwhile, so what plays now is not ours to stop.
  function endSample(taken) {
    const s = sample;
    if (!s) return;
    sample = null;
    clearTimeout(s.timer);
    if (Audio.source() !== `tune:${s.id}`) return;
    if (!s.was && !taken) Audio.pauseMusic();
    if (s.prev !== `tune:${s.id}`) Audio.setSource(s.prev);
    syncUI();
  }

  // ---------- the spatial mixer (js/spatial-ui.js) ----------

  /* It takes the dialog's place and plays the tune, so that every move is heard. On the way out,
     the music that was chosen before comes back, as after a sample. */
  function openSpace(t, back) {
    if (sample && sample.id !== t.id) endSample();
    space = { t, back };
    naming = '';
    undo = null;
    if (sample) clearTimeout(sample.timer);
    else if (!isOn(t.id)) playSpace();
    renderBody();
    try { panel.querySelector('.pf-sp-back').focus({ preventScroll: true }); } catch (_) {}
  }
  function playSpace() {
    const t = space && space.t;
    if (!t) return;
    if (isOn(t.id)) { if (!Audio.justWoke()) { if (sample) { sample.held = true; } Audio.pauseMusic(); } return; }
    if (!sample && space.back === 'mine') sample = { id: t.id, prev: Audio.source(), was: Audio.isMusicPlaying(), timer: 0 };
    if (sample) sample.held = false;
    const s = sample;
    sample = null;                                  // the change of music below is ours
    Audio.playCustom(t, 0.4);
    sample = s;
  }
  function leaveSpace() {
    if (space) SpatialMixer.unmount();
    space = null;
    endSample();
  }
  function focusBack(id) {
    const row = Array.from(panel.querySelectorAll('.pf-mine')).find((n) => n.dataset.id === id);
    if (row) { row.scrollIntoView({ block: 'nearest' }); row.querySelector('.pf-mine-space').focus({ preventScroll: true }); }
  }

  // The next focus session plays this tune; a session already running switches to it now.
  function useInSession(t) {
    const sampling = !!sample;
    if (sample) { clearTimeout(sample.timer); sample = null; }
    const name = t.name || t.title;
    if (focusRunning()) Audio.playTune(t.id);
    else { if (sampling) Audio.pauseMusic(); Audio.setSource(`tune:${t.id}`); }
    close();
    try {
      App.showView('focus');
      App.toast(focusRunning() ? `Now playing “${name}”` : Audio.isMusicPlaying() ? `“${name}” is on. Press Start when you’re ready to focus.` : `“${name}” is ready. It plays when you start focusing.`);
    } catch (_) {}
  }

  function renderMine(content) {
    if (undo) {
      const note = el('div', 'pf-mine-undo', { role: 'status' });
      const b = el('button', 'pf-mix-link', { type: 'button', text: 'Undo' });
      b.addEventListener('click', () => { const run = undo.run; undo = null; run(); renderBody(); });
      note.append(el('span', '', { text: undo.text }), b);
      content.appendChild(note);
    }
    const mine = Audio.customTunes();
    const pro = locked();
    if (!mine.length && pro) {
      const empty = el('div', 'pf-mix-empty');
      const b = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button', text: inDemo() ? 'Create my free account' : 'Unlock with Focus Pro' });
      b.addEventListener('click', () => Audio.askForPro());
      empty.append(el('strong', '', { text: 'Your custom focus beats will live here' }),
        el('p', '', { text: 'With Focus Pro you can mix music, soundscapes, beats and pulses into a sound of your own, and save as many as you like.' }), b);
      content.appendChild(empty);
      return;
    }
    if (!mine.length) {
      const empty = el('div', 'pf-mix-empty');
      empty.append(el('strong', '', { text: 'Your custom focus beats will live here' }),
        el('p', '', { text: 'Mix one from music, soundscapes, beats and pulses, then save it. One you focus with for more than a minute is saved for you.' }));
      const b = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button', text: 'Make my first one' });
      b.addEventListener('click', () => design(null));
      empty.append(b);
      content.appendChild(empty);
      return;
    }
    if (pro) {
      const note = el('div', 'pf-mine-pro');
      const words = el('div', '');
      words.append(el('strong', '', { text: 'Your beats are safe here' }), el('span', '', { text: 'Playing and editing them is part of Focus Pro.' }));
      const b = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button', text: 'Unlock with Focus Pro' });
      b.addEventListener('click', () => Audio.askForPro());
      note.append(words, b);
      content.appendChild(note);
    } else content.appendChild(el('p', 'pf-tune-custom-intro', { text: 'Each one you focus with for more than a minute has its own category in your focus reports.' }));
    const list = el('div', 'pf-tune-list pf-mine-list');
    let input = null;
    for (const t of mine) {
      const row = el('div', 'pf-mine', { 'data-id': t.id });
      row.style.setProperty('--tune-bg', t.bg);
      row.style.setProperty('--tune-fg', t.fg);
      row.style.setProperty('--tune-accent', t.color);
      const head = el('div', 'pf-mine-head');
      const art = el('div', 'pf-tune-icon');
      art.appendChild(TuneArt.draw(t.icon) || icon(t.icon));
      const body = el('div', 'pf-tune-body-text');
      const shown = t.name || t.title;
      if (naming === t.id) {
        input = el('input', 'pf-mine-input', { type: 'text', maxlength: '60', value: t.name, placeholder: 'Give it a name', 'aria-label': `Name for ${t.title}` });
        let done = false;
        const finish = (keep) => {
          if (done) return;
          done = true;
          naming = '';
          if (keep && input.value.trim() !== t.name) Audio.renameCustom(t, input.value);
          // Later, so that a press on another button isn't lost when the list is drawn again.
          setTimeout(() => { if (panelOpen && category === 'mine' && !naming) renderBody(); }, 200);
        };
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(e.key === 'Enter'); } });
        input.addEventListener('blur', () => finish(true));
        body.append(input);
      } else {
        const line = el('div', 'pf-mine-title');
        const rename = el('button', 'pf-mix-link', { type: 'button', text: t.name ? 'Rename' : 'Name it', 'aria-label': `${t.name ? 'Rename' : 'Name'} ${shown}` });
        rename.addEventListener('click', () => { naming = t.id; renderBody(); });
        line.append(el('span', 'pf-tune-name', { text: shown }), rename);
        body.append(line);
      }
      if (t.name || naming === t.id) body.append(el('div', 'pf-mine-made', { text: t.title }));
      const meta = el('div', 'pf-tune-meta');
      meta.append(el('span', 'pf-mine-date', { text: dateText(t.created) }));
      if (t.focused > 0) meta.append(el('span', 'pf-tune-chip', { text: `${spanText(t.focused)} focused · in your reports` }));
      if (t.layers.some((l) => !Spatial.isCentre(l.pos))) meta.append(el('span', 'pf-tune-chip', { text: 'Placed around you' }));
      body.append(meta);

      const edit = el('button', 'pf-mine-act', { type: 'button', 'aria-label': `Open ${shown} in the mixer`, title: 'Open in the mixer' });
      edit.append(icon('edit'));
      const act = (run) => () => { if (pro) Audio.askForPro(); else run(); };
      edit.addEventListener('click', act(() => { endSample(); design(t); }));
      const del = el('button', 'pf-mine-act', { type: 'button', 'aria-label': `Delete ${shown}`, title: 'Delete' });
      del.append(icon('trash'));
      del.addEventListener('click', () => {
        if (sample && sample.id === t.id) endSample();
        const gone = Audio.removeCustom(t);
        undo = { text: t.focused > 0 ? 'Deleted. Its focus time stays in your reports.' : 'Deleted.', run: () => Audio.restoreCustom(gone) };
        renderBody();
      });
      head.append(art, body, edit, del);

      const acts = el('div', 'pf-mine-buttons');
      const hear = el('button', 'pf-tune-btn pf-mine-sample', { type: 'button', title: `Hear ${SAMPLE_SEC} seconds of it` });
      hear.addEventListener('click', () => { if (isOn(t.id)) toggleSample(t); else act(() => toggleSample(t))(); });
      const use = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button', text: 'Use in focus session' });
      use.addEventListener('click', act(() => useInSession(t)));
      const around = el('button', 'pf-tune-btn pf-mine-space', { type: 'button', title: 'Choose where around you each sound comes from' });
      around.append(icon('around'), document.createTextNode('Spatial mixer'));
      around.addEventListener('click', act(() => openSpace(t, 'mine')));
      if (pro) for (const b of isOn(t.id) ? [edit, use, around] : [edit, hear, use, around]) { b.classList.add('is-locked'); b.title = 'Part of Focus Pro'; }
      acts.append(hear, around, use);
      row.append(head, acts);
      list.appendChild(row);
    }
    content.appendChild(list);
    if (input) { input.focus({ preventScroll: true }); input.select(); }
  }

  let backdrop = null;
  let lastFocus = null;

  function syncChip() {
    try { document.querySelectorAll('.pf-chip[data-id="tune"]').forEach((b) => b.setAttribute('aria-pressed', String(panelOpen))); } catch (_) {}
  }
  function onBackdropClick() { close(); }
  function onDocKeyDown(e) {
    if (!panelOpen) return;
    if (e.key === 'Escape' && !(e.target.closest && e.target.closest('.pf-mine-input'))) {
      e.preventDefault();
      e.stopPropagation();
      if (space) SpatialMixer.done(); else close();
    }
  }
  function open() {
    if (!panel || !backdrop) return;
    lastFocus = document.activeElement;
    const track = Audio.currentTrack();
    if (track && track.custom) Mixer.load(track);
    if (track && track.toneKind === 'color') {
      const c = Audio.soundscapes().find((x) => x.playlists.some((p) => p.tunes.some((t) => t.id === track.id)));
      if (c) { category = 'ambient'; place = c.id; opened = track.id; }
    }
    undo = null;
    panelOpen = true;
    backdrop.hidden = false;
    panel.hidden = false;
    panel.classList.add('is-open');
    renderBody();
    document.addEventListener('keydown', onDocKeyDown, true);
    syncChip();
    try { panel.querySelector('.pf-tune-close')?.focus({ preventScroll: true }); } catch (_) {}
  }
  function close() {
    if (!panel) return;
    leaveSpace();
    naming = '';
    panelOpen = false;
    if (backdrop) backdrop.hidden = true;
    panel.hidden = true;
    panel.classList.remove('is-open');
    document.removeEventListener('keydown', onDocKeyDown, true);
    syncChip();
    if (lastFocus && document.contains(lastFocus)) {
      try { lastFocus.focus({ preventScroll: true }); } catch (_) {}
      lastFocus = null;
    }
  }
  function toggle() { panelOpen ? close() : open(); }
  function isOpen() { return panelOpen; }

  function mount() {
    // One dialog for every player card. It lives directly on <body>: the music card has
    // backdrop-filter/transform, which would trap fixed descendants.
    if (panel) return;
    backdrop = el('div', 'pf-tune-backdrop', { hidden: true });
    backdrop.id = 'pf-tune-backdrop';
    backdrop.addEventListener('click', onBackdropClick);
    panel = el('div', 'pf-tune-panel', { hidden: true });
    panel.id = 'pf-tune-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Focus tones');

    const head = el('div', 'pf-tune-head');
    const titleWrap = el('div', 'pf-tune-head-left');
    titleWrap.append(el('span', 'pf-tune-title', { text: 'Focus tones' }));
    titleWrap.append(el('span', 'pf-tune-now', { text: 'Choose a sound' }));
    const closeBtn = el('button', 'pf-tune-close', { type: 'button', 'aria-label': 'Close tune library' });
    closeBtn.appendChild(icon('close'));
    closeBtn.addEventListener('click', close);
    head.append(titleWrap, closeBtn);

    const tabs = el('div', 'pf-tune-tabs', { role: 'tablist', 'aria-label': 'Tune categories' });
    const content = el('div', 'pf-tune-content');
    const body = el('div', 'pf-tune-body');
    body.append(tabs, content, el('div', 'pf-mix-bar', { hidden: true }));

    const foot = el('div', 'pf-tune-foot');
    const pauseBtn = el('button', 'pf-tune-btn pf-tune-btn-ghost', { type: 'button', 'data-tune-pause': '1' });
    pauseBtn.textContent = 'Pause';
    pauseBtn.disabled = true;
    pauseBtn.addEventListener('click', () => Audio.pauseMusic());
    const link = el('a', 'pf-tune-link', { href: 'frequency-lab.html', target: '_blank', rel: 'noopener' });
    link.append(el('span', '', { text: 'Open Frequency Lab' }));
    link.append(el('span', 'pf-tune-link-arrow', { 'aria-hidden': 'true', text: ' ↗' }));
    foot.append(pauseBtn, link);

    panel.append(head, body, foot);
    const parent = document.body || document.documentElement;
    parent.appendChild(backdrop);
    parent.appendChild(panel);

    if (typeof Demo !== 'undefined') Demo.onChange(() => { if (panelOpen) renderBody(); });
    let count = -1, was = null;
    Store.on('music', () => {
      if (!panelOpen) return;
      const n = Audio.tunes().length + Audio.tracks().length;
      const lock = locked();
      if (was !== null && was !== lock) { was = lock; count = n; if (space && lock) leaveSpace(); renderBody(); return; }
      was = lock;
      if (count !== n && !space) { count = n; renderBody(); } else syncUI();   // the catalogue arrived, or the plan changed
    });
  }

  return { mount, open, close, toggle, isOpen };
})();
window.Tunes = Tunes;
