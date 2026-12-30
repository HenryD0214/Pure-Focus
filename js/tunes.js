/* ═══════════════════════════════════════════════════════════════════════
   tunes.js — the Tune Library dialog: presets by kind + a custom tone generator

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
    } else if (name === 'close') {
      add('path', { d: 'M6 6l12 12M18 6 6 18' });
    }
    return s;
  }

  const CATEGORIES = [
    { id: 'focus', label: 'Focus beats', hint: 'Binaural beats for different focus modes. Headphones recommended.' },
    { id: 'pulse', label: 'Pulse tones', hint: 'Isochronic pulses with a steady rhythm.' },
    { id: 'ambient', label: 'Soundscapes', hint: 'Nature, places and color noise for masking distractions.' },
    { id: 'custom', label: 'Custom', hint: 'Build your own continuous tone.' },
  ];

  const KIND = { focus: 'binaural', pulse: 'isochronic', ambient: 'color' };

  let panel = null;
  let panelOpen = false;
  let category = 'focus';
  let custom = { mode: 'binaural', freq: 220, beat: 10, wave: 'sine' };

  const presetsFor = (cat) => Audio.tunes().filter((t) => t.toneKind === KIND[cat] && !Audio.isHidden(t.id));
  const isOn = (id) => { const t = Audio.currentTrack(); return !!t && t.id === id && Audio.isMusicPlaying(); };
  const customOn = () => { const t = Audio.currentTrack(); return !!t && !!t.custom && Audio.isMusicPlaying(); };

  // In the demo (js/demo.js) the parts that work come first.
  const demoFirst = (kind, list) => (typeof Demo === 'undefined' ? list : list.filter((x) => Demo.allows(kind, x.id)).concat(list.filter((x) => !Demo.allows(kind, x.id))));

  function toggleTune(t) {
    if (typeof Demo !== 'undefined' && !Demo.allows('tune', t.id)) { Demo.ask('tunes'); return; }
    if (isOn(t.id)) { if (!Audio.justWoke()) Audio.pauseMusic(); return; }
    Audio.playTune(t.id);
    close();
  }

  // A slider or button changed while a custom tune plays: retune it quickly, without closing.
  function retune() {
    if (customOn()) Audio.playTune(Audio.customTune(custom).id, 0.15);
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
    const customBtn = panel.querySelector('[data-custom-play]');
    if (customBtn) customBtn.textContent = customOn() ? 'Pause' : 'Play this tune';
    const name = panel.querySelector('[data-custom-name]');
    if (name) name.textContent = Audio.customTune(custom).title;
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
      b.addEventListener('click', () => { category = c.id; renderBody(); });
      tabs.appendChild(b);
    }
  }

  function renderSettings(container) {
    const bar = el('div', 'pf-tune-settings');
    const volWrap = el('label', 'pf-tune-setting pf-tune-setting-vol');
    volWrap.append(el('span', 'pf-tune-setting-label', { text: 'Vol' }));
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
    content.textContent = '';
    const err = el('div', 'pf-tune-error');
    err.hidden = true;
    content.appendChild(err);

    renderSettings(content);
    if (category === 'custom') renderCustom(content);
    else renderCards(content, demoFirst('tune', presetsFor(category)));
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
        card.append(el('span', 'demo-badge', { text: 'Free account' }));
      }
      card.addEventListener('click', () => toggleTune(t));
      list.appendChild(card);
    }
    content.appendChild(list);
  }

  function renderCustom(content) {
    const box = el('div', 'pf-tune-custom');
    box.append(el('p', 'pf-tune-custom-intro', { text: 'Make a continuous focus sound. Pick a starting point, then fine-tune it.' }));

    const presetRow = el('div', 'pf-tune-quick-row');
    const quicks = [
      { label: 'Focus flow', mode: 'binaural', freq: 220, beat: 10, wave: 'sine' },
      { label: 'Memory', mode: 'binaural', freq: 200, beat: 6, wave: 'sine' },
      { label: 'Laser focus', mode: 'binaural', freq: 240, beat: 14, wave: 'sine' },
      { label: 'Calm tone', mode: 'tone', freq: 432, beat: 0, wave: 'sine' },
    ];
    for (const q of quicks) {
      const b = el('button', 'pf-tune-quick-btn', { type: 'button', text: q.label });
      b.addEventListener('click', () => {
        custom.mode = q.mode; custom.freq = q.freq; custom.beat = q.beat; custom.wave = q.wave;
        renderBody();
        retune();
      });
      presetRow.appendChild(b);
    }
    box.appendChild(presetRow);

    const modeRow = el('div', 'pf-tune-mode-row');
    for (const m of [{ id: 'binaural', label: 'Binaural beat' }, { id: 'isochronic', label: 'Isochronic pulse' }, { id: 'tone', label: 'Pure tone' }]) {
      const b = el('button', 'pf-tune-mode', { type: 'button', 'aria-pressed': String(custom.mode === m.id) });
      b.textContent = m.label;
      b.classList.toggle('is-active', custom.mode === m.id);
      b.addEventListener('click', () => { custom.mode = m.id; renderBody(); retune(); });
      modeRow.appendChild(b);
    }
    box.appendChild(modeRow);

    function slider(label, key, min, max, step, suffix) {
      const wrap = el('div', 'pf-tune-control');
      const top = el('div', 'pf-tune-control-top');
      top.append(el('label', 'pf-tune-label', { text: label }));
      const out = el('output', 'pf-tune-output', { text: `${custom[key]}${suffix}` });
      top.append(out);
      const input = el('input', 'pf-tune-range', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(custom[key]) });
      let t = null;
      input.addEventListener('input', () => {
        custom[key] = Number(input.value);
        out.textContent = `${custom[key]}${suffix}`;
        syncUI();
        clearTimeout(t);
        t = setTimeout(() => { retune(); }, 180);
      });
      wrap.append(top, input);
      return wrap;
    }

    box.appendChild(slider('Frequency / carrier', 'freq', 60, 900, 1, ' Hz'));
    if (custom.mode !== 'tone') {
      box.appendChild(slider('Beat / pulse speed', 'beat', 1, 40, 0.5, ' Hz'));
      box.append(el('p', 'pf-tune-hint', { text: custom.mode === 'binaural' ? 'Use headphones for binaural beats (left/right ears get slightly different tones).' : 'Isochronic tones pulse on and off at a steady rhythm.' }));
    }

    const waveRow = el('div', 'pf-tune-control');
    waveRow.append(el('div', 'pf-tune-label', { text: 'Waveform' }));
    const waveButtons = el('div', 'pf-tune-wave-row');
    for (const w of ['sine', 'triangle', 'square', 'sawtooth']) {
      const b = el('button', 'pf-tune-wave', { type: 'button', 'aria-pressed': String(custom.wave === w) });
      b.textContent = w;
      b.classList.toggle('is-active', custom.wave === w);
      b.addEventListener('click', () => { custom.wave = w; renderBody(); retune(); });
      waveButtons.appendChild(b);
    }
    waveRow.appendChild(waveButtons);
    box.appendChild(waveRow);

    const name = el('p', 'pf-tune-hint');
    name.append(el('strong', '', { 'data-custom-name': '1' }), document.createTextNode(' becomes its own music category in your insights once you focus with it for more than a minute.'));
    box.appendChild(name);

    const actions = el('div', 'pf-tune-actions');
    const playBtn = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button', 'data-custom-play': '1' });
    playBtn.addEventListener('click', () => { if (customOn()) { if (!Audio.justWoke()) Audio.pauseMusic(); } else toggleTune(Audio.customTune(custom)); });
    const resetBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Reset' });
    resetBtn.addEventListener('click', () => { custom = { mode: custom.mode, freq: 220, beat: 10, wave: 'sine' }; renderBody(); retune(); });
    actions.append(playBtn, resetBtn);
    box.appendChild(actions);

    const mine = Audio.customTunes();
    if (mine.length) {
      box.appendChild(el('div', 'pf-tune-label', { text: 'Your custom tunes' }));
      renderCards(box, mine);
    }

    content.appendChild(box);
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
    if (track && track.custom) { custom = Object.assign({}, track.spec); if (custom.mode === 'tone') custom.beat = 10; }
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
    body.append(tabs, content);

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
      if (count !== Audio.tunes().length) { count = Audio.tunes().length; renderBody(); } else syncUI();   // the catalogue arrived
    });
  }

  return { mount, open, close, toggle, isOpen };
})();
window.Tunes = Tunes;
