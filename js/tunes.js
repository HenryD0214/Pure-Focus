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
    if (name === 'headphones') {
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
    } else if (name === 'close') {
      add('path', { d: 'M6 6l12 12M18 6 6 18' });
    }
    return s;
  }

  const CATEGORIES = [
    { id: 'focus', label: 'Focus beats', hint: 'Binaural beats for different focus modes. Headphones recommended.' },
    { id: 'pulse', label: 'Pulse tones', hint: 'Isochronic pulses with a steady rhythm.' },
    { id: 'ambient', label: 'Soundscapes', hint: 'Nature, places and color noise for masking distractions.' },
    { id: 'custom', label: 'Custom focus', hint: 'Mix your own from music, soundscapes, beats and pulses.' },
    { id: 'mine', label: 'My custom focus beats', hint: 'The ones you made.' },
  ];

  const KIND = { focus: 'binaural', pulse: 'isochronic', ambient: 'color' };

  let panel = null;
  let panelOpen = false;
  let category = 'focus';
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

  // ---------- UI ----------
  function syncUI() {
    if (!panel || !panelOpen) return;
    const track = Audio.currentTrack();
    const tune = track && track.tune ? track : null;
    const status = Audio.musicStatus();
    const now = panel.querySelector('.pf-tune-now');
    if (!tune) now.textContent = 'Pick a sound · loops continuously';
    else if (status.state === 'loading') now.textContent = 'Loading…';
    else now.textContent = `${tune.title} · ${Audio.isMusicPlaying() ? 'looping' : 'paused'}`;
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
    const pauseBtn = panel.querySelector('[data-tune-pause]');
    pauseBtn.disabled = !(tune && Audio.isMusicPlaying());
    if (category === 'custom') Mixer.sync();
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
      b.addEventListener('click', () => { category = c.id; undo = null; renderBody(); });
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
    const scroll = content.dataset.category === category ? content.scrollTop : 0;
    content.dataset.category = category;
    content.textContent = '';
    const bar = panel.querySelector('.pf-mix-bar');
    bar.textContent = '';
    bar.hidden = category !== 'custom';
    Mixer.unmount();
    panel.classList.toggle('is-mixer', category === 'custom');
    const err = el('div', 'pf-tune-error');
    err.hidden = true;
    content.appendChild(err);

    renderSettings(content);
    if (category === 'custom') Mixer.mount(content, bar, { el, icon });
    else if (category === 'mine') renderMine(content);
    else renderCards(content, demoFirst('tune', presetsFor(category)));
    content.scrollTop = scroll;
    syncUI();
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
      card.addEventListener('click', () => toggleTune(t));
      list.appendChild(card);
    }
    content.appendChild(list);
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

  function renderMine(content) {
    if (undo) {
      const note = el('div', 'pf-mine-undo', { role: 'status' });
      const b = el('button', 'pf-mix-link', { type: 'button', text: 'Undo' });
      b.addEventListener('click', () => { const run = undo.run; undo = null; run(); renderBody(); });
      note.append(el('span', '', { text: undo.text }), b);
      content.appendChild(note);
    }
    const mine = Audio.customTunes();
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
    content.appendChild(el('p', 'pf-tune-custom-intro', { text: 'Each one you focus with for more than a minute has its own category in your focus reports.' }));
    const list = el('div', 'pf-tune-list pf-mine-list');
    for (const t of mine) {
      const row = el('div', 'pf-mine');
      const card = el('button', 'pf-tune-card', { type: 'button', 'data-id': t.id, 'aria-pressed': 'false' });
      card.style.setProperty('--tune-bg', t.bg);
      card.style.setProperty('--tune-fg', t.fg);
      card.style.setProperty('--tune-accent', t.color);
      const art = el('div', 'pf-tune-icon');
      art.appendChild(TuneArt.draw(t.icon) || icon(t.icon));
      const body = el('div', 'pf-tune-body-text');
      body.append(el('div', 'pf-tune-name', { text: t.title }));
      const meta = el('div', 'pf-tune-meta');
      meta.append(el('span', 'pf-mine-date', { text: dateText(t.created) }));
      if (t.focused > 0) meta.append(el('span', 'pf-tune-chip', { text: `${spanText(t.focused)} focused · in your reports` }));
      body.append(meta);
      const action = el('div', 'pf-tune-action');
      const playIcon = el('span', 'pf-tune-playicon');
      playIcon.appendChild(icon('play'));
      action.append(playIcon);
      card.append(art, body, action);
      card.addEventListener('click', () => toggleTune(t));

      const edit = el('button', 'pf-mine-act', { type: 'button', 'aria-label': `Open ${t.title} in the mixer`, title: 'Open in the mixer' });
      edit.append(icon('edit'));
      edit.addEventListener('click', () => design(t));
      const del = el('button', 'pf-mine-act', { type: 'button', 'aria-label': `Delete ${t.title}`, title: 'Delete' });
      del.append(icon('trash'));
      del.addEventListener('click', () => {
        const gone = Audio.removeCustom(t);
        undo = { text: t.focused > 0 ? 'Deleted. Its focus time stays in your reports.' : 'Deleted.', run: () => Audio.restoreCustom(gone) };
        renderBody();
      });
      row.append(card, edit, del);
      list.appendChild(row);
    }
    content.appendChild(list);
  }

  let backdrop = null;
  let lastFocus = null;

  function syncChip() {
    try { document.querySelectorAll('.pf-chip[data-id="tune"]').forEach((b) => b.setAttribute('aria-pressed', String(panelOpen))); } catch (_) {}
  }
  function onBackdropClick() { close(); }
  function onDocKeyDown(e) {
    if (!panelOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }
  function open() {
    if (!panel || !backdrop) return;
    lastFocus = document.activeElement;
    const track = Audio.currentTrack();
    if (track && track.custom) Mixer.load(track);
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
    let count = -1;
    Store.on('music', () => {
      if (!panelOpen) return;
      const n = Audio.tunes().length + Audio.tracks().length;
      if (count !== n) { count = n; renderBody(); } else syncUI();   // the catalogue arrived, or the plan changed
    });
  }

  return { mount, open, close, toggle, isOpen };
})();
window.Tunes = Tunes;
