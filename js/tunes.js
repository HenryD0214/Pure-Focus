/* ═══════════════════════════════════════════════════════════════════════
   tunes.js — Tune Library for the music player
   Color tones, binaural beats, isochronic tones and a custom tone builder.
   Presets loop seamlessly via Web Audio; custom tones use live oscillators.
   ═══════════════════════════════════════════════════════════════════════ */
const Tunes = (() => {
  'use strict';

  function el(tag, cls, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') n.textContent = String(v);
      else if (k === 'html') n.innerHTML = String(v);
      else n.setAttribute(k, v === true ? '' : String(v));
    }
    return n;
  }

  let panel = null;
  let panelOpen = false;
  let catalogue = [];
  let category = 'color';
  let current = null; // { kind:'preset'|'custom', id, title, subtitle }
  let playing = false;
  let loadingId = null;

  // Web Audio
  let ctx = null;
  let master = null;
  let presetSource = null;
  let presetGain = null;
  let customNodes = [];
  const bufferCache = new Map();
  const decodePromises = new Map();

  // Settings
  function defaultVolume() {
    try { const v = Number(Store?.settings?.().musicVolume); if (Number.isFinite(v)) return Math.max(0, Math.min(1, v)); } catch (_) {}
    return 0.35;
  }
  let settings = {
    volume: defaultVolume(),
    fade: 0.2,
    stopOnSessionEnd: true,
  };

  // Custom generator state
  let custom = { mode: 'tone', freq: 440, beat: 8, wave: 'sine', volume: 0.28, leftFreq: 220, rightFreq: 228 };

  const CATEGORIES = [
    { id: 'color', label: 'Color tones', icon: '🎨' },
    { id: 'binaural', label: 'Binaural beats', icon: '🎧' },
    { id: 'isochronic', label: 'Isochronic tones', icon: '〰️' },
    { id: 'custom', label: 'Manual generator', icon: '🎛️' },
  ];

  const COLOR_META = {
    'color-white-air':   { bg: 'linear-gradient(135deg,#f5f7ff 0%,#cfd8ea 100%)', fg: '#1f2937', icon: '☁️', accent: '#dbe4ff' },
    'color-pink-rain':   { bg: 'linear-gradient(135deg,#ffd6e8 0%,#f472b6 100%)', fg: '#4a1230', icon: '🌸', accent: '#f9a8d4' },
    'color-blue-glass':  { bg: 'linear-gradient(135deg,#cfe9ff 0%,#60a5fa 100%)', fg: '#0f2a4a', icon: '💧', accent: '#93c5fd' },
    'color-brown-earth': { bg: 'linear-gradient(135deg,#ead7c3 0%,#a36a45 100%)', fg: '#3a1f12', icon: '🌰', accent: '#d6b08a' },
  };

  function bandMeta(id) {
    const s = String(id || '');
    if (s.includes('delta')) return { label: 'Delta', color: '#7c3aed', bg: 'linear-gradient(135deg,#312e81 0%,#7c3aed 100%)', fg: '#f5f3ff' };
    if (s.includes('theta')) return { label: 'Theta', color: '#6366f1', bg: 'linear-gradient(135deg,#3730a3 0%,#818cf8 100%)', fg: '#eef2ff' };
    if (s.includes('alpha')) return { label: 'Alpha', color: '#14b8a6', bg: 'linear-gradient(135deg,#115e59 0%,#2dd4bf 100%)', fg: '#ecfeff' };
    if (s.includes('beta'))  return { label: 'Beta',  color: '#f59e0b', bg: 'linear-gradient(135deg,#92400e 0%,#fbbf24 100%)', fg: '#fffbeb' };
    if (s.includes('gamma')) return { label: 'Gamma', color: '#f43f5e', bg: 'linear-gradient(135deg,#9f1239 0%,#fb7185 100%)', fg: '#fff1f2' };
    return { label: 'Tone', color: '#64748b', bg: 'linear-gradient(135deg,#334155 0%,#94a3b8 100%)', fg: '#f8fafc' };
  }

  function presetMeta(p) {
    if (p.toneKind === 'color') {
      const m = COLOR_META[p.id] || { bg: 'linear-gradient(135deg,#e5e7eb,#9ca3af)', fg: '#111827', icon: '🎨', accent: '#d1d5db' };
      return { ...m, badge: 'Color', icon: m.icon };
    }
    const band = bandMeta(p.id);
    return {
      bg: band.bg,
      fg: band.fg,
      accent: band.color,
      icon: p.toneKind === 'isochronic' ? '〰️' : '🎧',
      badge: band.label,
    };
  }

  function presetsFor(cat) {
    return catalogue.filter((t) => {
      const k = t.toneKind || '';
      if (cat === 'color') return k === 'color';
      if (cat === 'binaural') return k === 'binaural';
      if (cat === 'isochronic') return k === 'isochronic';
      return false;
    });
  }

  async function loadCatalogue() {
    if (catalogue.length) return catalogue;
    try {
      const r = await fetch('assets/music/music.json', { cache: 'no-cache' });
      const doc = await r.json();
      catalogue = (doc.tracks || []).filter((t) => t.genre === 'Binaural');
    } catch (_) { catalogue = []; }
    return catalogue;
  }

  function ensureCtx() {
    if (ctx) return ctx;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = settings.volume;
    master.connect(ctx.destination);
    return ctx;
  }

  async function resumeCtx() {
    const c = ensureCtx();
    if (!c) return null;
    if (c.state === 'suspended') {
      try { await c.resume(); } catch (_) {}
    }
    return c;
  }

  function setMasterVolume(v) {
    settings.volume = Math.max(0, Math.min(1, v));
    if (master && ctx) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(settings.volume, t, 0.03);
    }
  }

  function stopPresetSource(fadeSec) {
    const src = presetSource;
    const gain = presetGain;
    presetSource = null;
    presetGain = null;
    if (!src) return;
    const c = ctx;
    const fade = Math.max(0, fadeSec || 0);
    try {
      if (c && gain && fade > 0) {
        const t = c.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
        src.stop(t + fade + 0.02);
        setTimeout(() => { try { src.disconnect(); } catch (_) {} try { gain.disconnect(); } catch (_) {} }, (fade + 0.1) * 1000);
      } else {
        src.stop();
        try { src.disconnect(); } catch (_) {}
        try { gain && gain.disconnect(); } catch (_) {}
      }
    } catch (_) {
      try { src.disconnect(); } catch (_) {}
      try { gain && gain.disconnect(); } catch (_) {}
    }
  }

  function stopCustomNodes(fadeSec) {
    const nodes = customNodes.slice();
    customNodes = [];
    const c = ctx;
    const fade = Math.max(0, fadeSec || 0);
    nodes.forEach((n) => {
      try {
        if (fade > 0 && n && n.gain && c) {
          const t = c.currentTime;
          n.gain.cancelScheduledValues(t);
          n.gain.setValueAtTime(Math.max(0.0001, n.gain.value), t);
          n.gain.exponentialRampToValueAtTime(0.0001, t + fade);
        }
      } catch (_) {}
    });
    setTimeout(() => {
      nodes.forEach((n) => {
        try { n.stop && n.stop(); } catch (_) {}
        try { n.disconnect && n.disconnect(); } catch (_) {}
      });
    }, fade > 0 ? (fade + 0.08) * 1000 : 0);
  }

  function pauseOtherAudio() {
    try { if (typeof Audio !== 'undefined' && Audio.pauseMusic) Audio.pauseMusic(); } catch (_) {}
  }

  function stop(opts) {
    const fade = opts && typeof opts.fade === 'number' ? opts.fade : settings.fade;
    playing = false;
    loadingId = null;
    stopPresetSource(fade);
    stopCustomNodes(fade);
    updateNow();
    render();
  }

  function getBuffer(url) {
    if (bufferCache.has(url)) return Promise.resolve(bufferCache.get(url));
    if (decodePromises.has(url)) return decodePromises.get(url);
    const p = (async () => {
      const c = await resumeCtx();
      if (!c) throw new Error('Audio unavailable');
      const res = await fetch(url, { cache: 'force-cache' });
      if (!res.ok) throw new Error('Failed to load tune');
      const arr = await res.arrayBuffer();
      const buf = await new Promise((resolve, reject) => {
        const maybe = c.decodeAudioData(arr.slice(0), resolve, reject);
        if (maybe && typeof maybe.then === 'function') maybe.then(resolve, reject);
      });
      bufferCache.set(url, buf);
      decodePromises.delete(url);
      return buf;
    })().catch((err) => { decodePromises.delete(url); throw err; });
    decodePromises.set(url, p);
    return p;
  }

  async function playPreset(p) {
    const wasSame = playing && current && current.id === p.id;
    if (wasSame) { stop(); return; }
    stop({ fade: 0.05 });
    loadingId = p.id;
    current = { kind: 'preset', id: p.id, title: p.title, subtitle: p.subtitle || '' };
    render();
    updateNow();
    pauseOtherAudio();
    try {
      const c = await resumeCtx();
      if (!c) throw new Error('No audio context');
      const url = `assets/music/${p.file}`;
      const buf = await getBuffer(url);
      if (loadingId !== p.id) return; // user switched
      const src = c.createBufferSource();
      const gain = c.createGain();
      src.buffer = buf;
      src.loop = true;
      // Trim tiny encoder padding for seamless loop.
      const pad = Math.min(0.06, buf.duration * 0.02);
      src.loopStart = pad;
      src.loopEnd = Math.max(buf.duration - pad, buf.duration * 0.98);
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(1, c.currentTime + Math.max(0.05, settings.fade));
      src.connect(gain);
      gain.connect(master);
      src.start(0, 0);
      presetSource = src;
      presetGain = gain;
      playing = true;
      loadingId = null;
      updateNow();
      render();
    } catch (_) {
      loadingId = null;
      playing = false;
      current = null;
      updateNow();
      render();
      showError('Could not load this tune. Check the file and try again.');
    }
  }

  function showError(msg) {
    if (!panel) return;
    let node = panel.querySelector('.pf-tune-error');
    if (!node) {
      node = el('div', 'pf-tune-error');
      const content = panel.querySelector('.pf-tune-content');
      if (content) content.prepend(node);
    }
    node.textContent = msg;
    node.hidden = false;
    clearTimeout(node._t);
    node._t = setTimeout(() => { node.hidden = true; }, 3200);
  }

  function playCustom() {
    stop({ fade: 0.05 });
    const c = ensureCtx();
    if (!c) return;
    resumeCtx();
    pauseOtherAudio();
    current = { kind: 'custom', id: 'custom', title: customTitle(), subtitle: customSubtitle() };
    playing = true;

    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.exponentialRampToValueAtTime(Math.max(0.001, custom.volume), c.currentTime + Math.max(0.05, settings.fade));
    out.connect(master);

    const nodes = [];
    const track = (n) => { nodes.push(n); return n; };
    track(out);

    if (custom.mode === 'tone') {
      const o = track(c.createOscillator());
      o.type = custom.wave;
      o.frequency.value = custom.freq;
      o.connect(out);
      o.start();
    } else if (custom.mode === 'binaural') {
      const left = track(c.createOscillator());
      const right = track(c.createOscillator());
      const merger = track(c.createChannelMerger(2));
      const gL = track(c.createGain());
      const gR = track(c.createGain());
      left.type = custom.wave; right.type = custom.wave;
      left.frequency.value = custom.freq;
      right.frequency.value = custom.freq + custom.beat;
      gL.gain.value = 0.7; gR.gain.value = 0.7;
      left.connect(gL); right.connect(gR);
      gL.connect(merger, 0, 0);
      gR.connect(merger, 0, 1);
      merger.connect(out);
      left.start(); right.start();
    } else { // isochronic
      const carrier = track(c.createOscillator());
      const pulse = track(c.createOscillator());
      const pulseGain = track(c.createGain());
      const carrierGain = track(c.createGain());
      carrier.type = custom.wave;
      carrier.frequency.value = custom.freq;
      pulse.type = 'square';
      pulse.frequency.value = custom.beat;
      // Pulse gain oscillates between 0 and 1.
      pulseGain.gain.value = 0.5;
      const offset = track(c.createConstantSource());
      offset.offset.value = 0.5;
      offset.connect(pulseGain.gain);
      pulse.connect(pulseGain.gain);
      carrier.connect(carrierGain);
      pulseGain.connect(carrierGain.gain);
      carrierGain.connect(out);
      carrier.start(); pulse.start(); offset.start();
    }

    customNodes = nodes;
    updateNow();
    render();
  }

  function customTitle() {
    if (custom.mode === 'tone') return `Tone ${custom.freq} Hz`;
    if (custom.mode === 'binaural') return `Binaural ${custom.beat} Hz beat`;
    return `Isochronic ${custom.beat} Hz pulse`;
  }
  function customSubtitle() {
    if (custom.mode === 'tone') return `${custom.wave} wave · continuous`;
    if (custom.mode === 'binaural') return `${custom.freq} Hz carrier · ${custom.wave} · headphones recommended`;
    return `${custom.freq} Hz carrier · ${custom.wave} · pulse`;
  }

  function updateCustomLive() {
    if (!playing || !current || current.id !== 'custom') return;
    // Rebuild for simplicity and correctness.
    playCustom();
  }

  function updateNow() {
    if (!panel) return;
    const line = panel.querySelector('.pf-tune-now');
    if (!line) return;
    if (loadingId) { line.textContent = 'Loading tune…'; return; }
    line.textContent = playing && current ? `Now playing: ${current.title}` : 'No tune selected';
  }

  function renderTabs() {
    const tabs = panel.querySelector('.pf-tune-tabs');
    tabs.textContent = '';
    for (const c of CATEGORIES) {
      const b = el('button', 'pf-tune-tab', { type: 'button', role: 'tab', 'aria-selected': String(c.id === category) });
      b.classList.toggle('is-active', c.id === category);
      b.append(el('span', 'pf-tune-tab-icon', { text: c.icon }));
      b.append(el('span', 'pf-tune-tab-label', { text: c.label }));
      b.addEventListener('click', () => { category = c.id; render(); });
      tabs.appendChild(b);
    }
  }

  function renderSettingsBar(container) {
    const bar = el('div', 'pf-tune-settings');
    const volWrap = el('label', 'pf-tune-setting');
    volWrap.append(el('span', 'pf-tune-setting-label', { text: 'Volume' }));
    const vol = el('input', 'pf-tune-range', { type: 'range', min: '0', max: '100', value: String(Math.round(settings.volume * 100)) });
    const volOut = el('span', 'pf-tune-setting-val', { text: `${Math.round(settings.volume * 100)}%` });
    vol.addEventListener('input', () => {
      setMasterVolume(Number(vol.value) / 100);
      volOut.textContent = `${vol.value}%`;
    });
    volWrap.append(vol, volOut);
    bar.appendChild(volWrap);

    const stopWrap = el('label', 'pf-tune-setting pf-tune-setting-check');
    const chk = el('input', '', { type: 'checkbox' });
    chk.checked = settings.stopOnSessionEnd;
    chk.addEventListener('change', () => { settings.stopOnSessionEnd = chk.checked; });
    stopWrap.append(chk, el('span', '', { text: 'Stop when focus ends' }));
    bar.appendChild(stopWrap);

    container.appendChild(bar);
  }

  function renderPresets() {
    const content = panel.querySelector('.pf-tune-content');
    content.textContent = '';

    const err = el('div', 'pf-tune-error');
    err.hidden = true;
    content.appendChild(err);

    renderSettingsBar(content);

    if (category === 'custom') {
      renderCustom(content);
      return;
    }

    const list = presetsFor(category);
    const listEl = el('div', 'pf-tune-list');
    if (!list.length) {
      listEl.appendChild(el('p', 'pf-tune-empty', { text: 'No tunes found.' }));
    }
    for (const p of list) {
      const meta = presetMeta(p);
      const isActive = playing && current && current.id === p.id;
      const isLoading = loadingId === p.id;
      const card = el('button', 'pf-tune-card', { type: 'button', 'aria-pressed': String(isActive) });
      card.classList.toggle('is-playing', isActive);
      card.classList.toggle('is-loading', isLoading);
      card.style.setProperty('--tune-bg', meta.bg);
      card.style.setProperty('--tune-fg', meta.fg);
      card.style.setProperty('--tune-accent', meta.accent || meta.color || '#8b5cf6');

      const icon = el('div', 'pf-tune-icon', { text: meta.icon });
      const body = el('div', 'pf-tune-body-text');
      body.append(el('div', 'pf-tune-name', { text: p.title }));
      body.append(el('div', 'pf-tune-sub', { text: p.subtitle || `${p.toneKind} tone` }));
      const badges = el('div', 'pf-tune-badges');
      badges.append(el('span', 'pf-tune-badge', { text: meta.badge }));
      badges.append(el('span', 'pf-tune-badge pf-tune-badge-muted', { text: 'Loop' }));
      body.appendChild(badges);

      const action = el('div', 'pf-tune-action');
      if (isLoading) action.append(el('span', 'pf-tune-spinner', { 'aria-label': 'Loading' }));
      else action.append(el('span', 'pf-tune-playicon', { text: isActive ? '❚❚' : '▶' }));

      card.append(icon, body, action);
      card.addEventListener('click', () => { playPreset(p); });
      listEl.appendChild(card);
    }
    content.appendChild(listEl);
  }

  function renderCustom(content) {
    const box = el('div', 'pf-tune-custom');

    const intro = el('p', 'pf-tune-custom-intro', { text: 'Build your own continuous focus tone. It runs until you stop it.' });
    box.appendChild(intro);

    const modeRow = el('div', 'pf-tune-mode-row');
    for (const m of [
      { id: 'tone', label: 'Pure tone' },
      { id: 'binaural', label: 'Binaural' },
      { id: 'isochronic', label: 'Isochronic' },
    ]) {
      const b = el('button', 'pf-tune-mode', { type: 'button', 'aria-pressed': String(custom.mode === m.id) });
      b.textContent = m.label;
      b.classList.toggle('is-active', custom.mode === m.id);
      b.addEventListener('click', () => { custom.mode = m.id; render(); if (playing && current?.id === 'custom') updateCustomLive(); });
      modeRow.appendChild(b);
    }
    box.appendChild(modeRow);

    function slider(label, key, min, max, step, suffix, opts) {
      const wrap = el('div', 'pf-tune-control');
      const top = el('div', 'pf-tune-control-top');
      top.append(el('label', 'pf-tune-label', { text: label }));
      const out = el('output', 'pf-tune-output', { text: `${custom[key]}${suffix}` });
      top.append(out);
      const input = el('input', 'pf-tune-range', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(custom[key]) });
      input.addEventListener('input', () => {
        custom[key] = Number(input.value);
        out.textContent = `${custom[key]}${suffix}`;
        if (opts && opts.live) updateCustomLive();
      });
      wrap.append(top, input);
      return wrap;
    }

    box.appendChild(slider('Frequency / carrier', 'freq', 40, 2000, 1, ' Hz', { live: false }));
    if (custom.mode !== 'tone') {
      box.appendChild(slider('Beat / pulse rate', 'beat', 0.5, 40, 0.5, ' Hz', { live: false }));
      const hint = el('p', 'pf-tune-hint', { text: custom.mode === 'binaural' ? 'Use headphones. Left and right ears get slightly different frequencies.' : 'A single tone pulses on and off at this rate.' });
      box.appendChild(hint);
    }

    const waveRow = el('div', 'pf-tune-control');
    waveRow.append(el('div', 'pf-tune-label', { text: 'Waveform' }));
    const waveButtons = el('div', 'pf-tune-wave-row');
    for (const w of ['sine', 'triangle', 'square', 'sawtooth']) {
      const b = el('button', 'pf-tune-wave', { type: 'button', 'aria-pressed': String(custom.wave === w) });
      b.textContent = w;
      b.classList.toggle('is-active', custom.wave === w);
      b.addEventListener('click', () => { custom.wave = w; render(); if (playing && current?.id === 'custom') updateCustomLive(); });
      waveButtons.appendChild(b);
    }
    waveRow.appendChild(waveButtons);
    box.appendChild(waveRow);

    const vol = slider('Generator volume', 'volume', 0, 100, 1, '%', { live: false });
    // Fix: slider uses 0-100 but state is 0-1
    const volInput = vol.querySelector('input');
    volInput.value = String(Math.round(custom.volume * 100));
    vol.querySelector('output').textContent = `${Math.round(custom.volume * 100)}%`;
    volInput.oninput = () => {
      custom.volume = Number(volInput.value) / 100;
      vol.querySelector('output').textContent = `${volInput.value}%`;
      if (playing && current?.id === 'custom' && customNodes[0] && customNodes[0].gain && ctx) {
        // out gain is first node for custom
        try { customNodes[0].gain.setTargetAtTime(Math.max(0.001, custom.volume), ctx.currentTime, 0.03); } catch (_) {}
      }
    };
    box.appendChild(vol);

    const presets = el('div', 'pf-tune-quick');
    presets.append(el('div', 'pf-tune-label', { text: 'Quick presets' }));
    const presetRow = el('div', 'pf-tune-quick-row');
    const quicks = custom.mode === 'binaural'
      ? [{ label: 'Delta 2', freq: 180, beat: 2 }, { label: 'Theta 6', freq: 200, beat: 6 }, { label: 'Alpha 10', freq: 220, beat: 10 }, { label: 'Beta 14', freq: 240, beat: 14 }]
      : custom.mode === 'isochronic'
      ? [{ label: 'Delta 2', freq: 180, beat: 2 }, { label: 'Theta 6', freq: 220, beat: 6 }, { label: 'Alpha 8', freq: 256, beat: 8 }, { label: 'Beta 12', freq: 300, beat: 12 }]
      : [{ label: '174 Hz', freq: 174 }, { label: '432 Hz', freq: 432 }, { label: '440 Hz', freq: 440 }, { label: '528 Hz', freq: 528 }];
    for (const q of quicks) {
      const b = el('button', 'pf-tune-quick-btn', { type: 'button', text: q.label });
      b.addEventListener('click', () => {
        if (q.freq) custom.freq = q.freq;
        if (q.beat) custom.beat = q.beat;
        render();
        if (playing && current?.id === 'custom') updateCustomLive();
      });
      presetRow.appendChild(b);
    }
    presets.appendChild(presetRow);
    box.appendChild(presets);

    const actions = el('div', 'pf-tune-actions');
    const playBtn = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button' });
    playBtn.textContent = (playing && current?.id === 'custom') ? 'Stop generator' : 'Play generator';
    playBtn.addEventListener('click', () => {
      if (playing && current?.id === 'custom') stop(); else playCustom();
    });
    const applyBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Apply changes' });
    applyBtn.addEventListener('click', () => { if (playing && current?.id === 'custom') updateCustomLive(); else playCustom(); });
    const resetBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Reset' });
    resetBtn.addEventListener('click', () => {
      custom = { mode: custom.mode, freq: 440, beat: 8, wave: 'sine', volume: custom.volume };
      render();
    });
    actions.append(playBtn, applyBtn, resetBtn);
    box.appendChild(actions);

    content.appendChild(box);
  }

  function render() {
    if (!panel) return;
    renderTabs();
    renderPresets();
    updateNow();
  }

  function open() {
    if (!panel) return;
    panelOpen = true;
    panel.hidden = false;
    render();
  }
  function close() {
    if (!panel) return;
    panelOpen = false;
    panel.hidden = true;
  }
  function toggle() { panelOpen ? close() : open(); }
  function isOpen() { return panelOpen; }

  function mount(container) {
    panel = el('div', 'pf-tune-panel', { hidden: true });
    panel.id = 'pf-tune-panel';

    const head = el('div', 'pf-tune-head');
    const titleWrap = el('div', 'pf-tune-head-left');
    titleWrap.append(el('h3', 'pf-tune-title', { text: 'Tune Library' }));
    titleWrap.append(el('span', 'pf-tune-now', { text: 'No tune selected' }));
    const closeBtn = el('button', 'pf-tune-close', { type: 'button', 'aria-label': 'Close tune library', text: '×' });
    closeBtn.addEventListener('click', close);
    head.append(titleWrap, closeBtn);

    const tabs = el('div', 'pf-tune-tabs', { role: 'tablist', 'aria-label': 'Tune categories' });
    const content = el('div', 'pf-tune-content');
    const body = el('div', 'pf-tune-body');
    body.append(tabs, content);

    const foot = el('div', 'pf-tune-foot');
    const stopBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Stop tune' });
    stopBtn.addEventListener('click', () => stop());
    const link = el('a', 'pf-tune-link', { href: 'frequency-lab.html', target: '_blank', rel: 'noopener' });
    link.append(el('span', '', { text: 'Open full Frequency Lab' }));
    link.append(el('span', 'pf-tune-link-arrow', { 'aria-hidden': 'true', text: ' ↗' }));
    foot.append(stopBtn, link);

    panel.append(head, body, foot);
    container.appendChild(panel);

    loadCatalogue().then(() => { if (panelOpen) render(); });

    try {
      if (typeof Timer !== 'undefined' && Timer.on) {
        Timer.on('complete', () => { if (settings.stopOnSessionEnd) stop(); });
        Timer.on('stop', () => { if (settings.stopOnSessionEnd) stop(); });
        Timer.on('discard', () => { if (settings.stopOnSessionEnd) stop(); });
      }
    } catch (_) {}
  }

  function syncVolumeFromApp() {
    // Keep tune volume aligned with app volume unless user is actively using the panel.
    if (panelOpen) return;
    const v = defaultVolume();
    if (Math.abs(v - settings.volume) > 0.001) {
      settings.volume = v;
      if (master && ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
    }
  }

  return { mount, open, close, toggle, stop, isOpen, isPlaying: () => playing, syncVolumeFromApp };
})();
window.Tunes = Tunes;
