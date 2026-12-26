/* ═══════════════════════════════════════════════════════════════════════
   tunes.js — Tune Library for the music player
   Color tones, binaural beats, isochronic tones and a custom tone builder.
   Presets loop continuously; custom tones run on the Web Audio API.
   ═══════════════════════════════════════════════════════════════════════ */
const Tunes = (() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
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
  function svg(paths, cls) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 20 20');
    s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    for (const p of paths) {
      const e = document.createElementNS(NS, p.tag || 'path');
      for (const [k, v] of Object.entries(p)) if (k !== 'tag') e.setAttribute(k, v);
      s.appendChild(e);
    }
    return s;
  }

  let host = null;
  let panel = null;
  let open = false;
  let catalogue = [];
  let category = 'color';
  let current = null;          // { kind:'preset'|'custom', id, title }
  let playing = false;
  let audioEl = null;          // preset player
  let ctx = null, master = null;
  let customNodes = [];
  let custom = { mode: 'tone', freq: 440, beat: 8, wave: 'sine', volume: 0.2 };

  const categories = [
    { id: 'color', label: 'Color tones' },
    { id: 'binaural', label: 'Binaural beats' },
    { id: 'isochronic', label: 'Isochronic tones' },
    { id: 'custom', label: 'Custom' },
  ];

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

  function ensureAudioEl() {
    if (audioEl) return audioEl;
    audioEl = document.createElement('audio');
    audioEl.loop = true;
    audioEl.preload = 'auto';
    audioEl.crossOrigin = 'anonymous';
    document.body.appendChild(audioEl);
    audioEl.addEventListener('ended', () => { if (!audioEl.loop) stop(); });
    return audioEl;
  }

  function ensureCtx() {
    if (ctx) return ctx;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.2;
    master.connect(ctx.destination);
    return ctx;
  }

  function stopCustom() {
    customNodes.forEach((n) => { try { n.stop && n.stop(); } catch (_) {} try { n.disconnect && n.disconnect(); } catch (_) {} });
    customNodes = [];
  }

  function stop() {
    playing = false;
    if (audioEl) { try { audioEl.pause(); } catch (_) {} audioEl.removeAttribute('src'); try { audioEl.load(); } catch (_) {} }
    stopCustom();
    updateNow();
    render();
  }

  function playPreset(p) {
    stop();
    current = { kind: 'preset', id: p.id, title: p.title };
    const a = ensureAudioEl();
    a.src = `assets/music/${p.file}`;
    a.loop = true;
    a.volume = volume();
    const pr = a.play();
    if (pr && pr.catch) pr.catch(() => { stop(); });
    playing = true;
    updateNow();
    render();
  }

  function volume() {
    try { return Math.max(0, Math.min(1, Number(Store.settings().musicVolume) || 0.7)); } catch (_) { return 0.7; }
  }

  function playCustom() {
    const c = ensureCtx();
    if (!c) { stop(); return; }
    if (c.state === 'suspended') c.resume().catch(() => {});
    stop();
    current = { kind: 'custom', id: 'custom', title: 'Custom tone' };
    playing = true;
    const g = c.createGain();
    g.gain.value = custom.volume;
    g.connect(master);
    customNodes.push(g);
    if (custom.mode === 'tone') {
      const o = c.createOscillator();
      o.type = custom.wave;
      o.frequency.value = custom.freq;
      o.connect(g);
      o.start();
      customNodes.push(o);
    } else if (custom.mode === 'binaural') {
      const oL = c.createOscillator(), oR = c.createOscillator();
      const pL = c.createStereoPanner(), pR = c.createStereoPanner();
      oL.type = custom.wave; oR.type = custom.wave;
      oL.frequency.value = custom.freq; oR.frequency.value = custom.freq + custom.beat;
      pL.pan.value = -1; pR.pan.value = 1;
      oL.connect(pL).connect(g); oR.connect(pR).connect(g);
      oL.start(); oR.start();
      customNodes.push(oL, oR, pL, pR);
    } else {
      const o = c.createOscillator();
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      o.type = custom.wave;
      o.frequency.value = custom.freq;
      lfo.frequency.value = custom.beat;
      lfoGain.gain.value = 0.45;
      lfo.connect(lfoGain).connect(g.gain);
      o.connect(g);
      o.start(); lfo.start();
      customNodes.push(o, lfo, lfoGain);
    }
    master.gain.value = volume();
    updateNow();
    render();
  }

  function updateCustom() {
    if (!playing || current?.id !== 'custom') return;
    // Rebuild is simplest and avoids stale node graphs.
    const wasPlaying = playing;
    stop();
    if (wasPlaying) playCustom();
  }

  function updateNow() {
    const line = panel && panel.querySelector('.pf-tune-now');
    if (line) line.textContent = playing && current ? `Now playing: ${current.title}` : 'No tune selected';
  }

  function renderTabs() {
    const tabs = panel.querySelector('.pf-tune-tabs');
    tabs.textContent = '';
    for (const c of categories) {
      const b = el('button', 'pf-tune-tab', { type: 'button', 'aria-selected': String(c.id === category) });
      b.textContent = c.label;
      b.classList.toggle('is-active', c.id === category);
      b.addEventListener('click', () => { category = c.id; render(); });
      tabs.appendChild(b);
    }
  }

  function renderPresets() {
    const content = panel.querySelector('.pf-tune-content');
    content.textContent = '';
    if (category === 'custom') {
      const box = el('div', 'pf-tune-custom');
      const modeRow = el('div', 'pf-tune-mode-row');
      for (const m of ['tone', 'binaural', 'isochronic']) {
        const b = el('button', 'pf-tune-mode', { type: 'button', 'aria-pressed': String(custom.mode === m) });
        b.textContent = m.charAt(0).toUpperCase() + m.slice(1);
        b.classList.toggle('is-active', custom.mode === m);
        b.addEventListener('click', () => { custom.mode = m; render(); });
        modeRow.appendChild(b);
      }
      box.appendChild(modeRow);

      function slider(label, key, min, max, step, suffix) {
        const wrap = el('div', 'pf-tune-control');
        const lab = el('label', 'pf-tune-label', { text: label });
        const out = el('output', 'pf-tune-output', { text: `${custom[key]} ${suffix}` });
        const input = el('input', 'pf-tune-range', { type: 'range', min, max, step, value: custom[key] });
        input.addEventListener('input', () => {
          custom[key] = Number(input.value);
          out.textContent = `${custom[key]} ${suffix}`;
          if (playing && current?.id === 'custom') updateCustom();
        });
        wrap.append(lab, out, input);
        return wrap;
      }
      box.appendChild(slider('Frequency / carrier', 'freq', 40, 2000, 1, 'Hz'));
      if (custom.mode !== 'tone') box.appendChild(slider('Beat / pulse rate', 'beat', 0.5, 40, 0.5, 'Hz'));
      const waveRow = el('div', 'pf-tune-control');
      const waveLabel = el('label', 'pf-tune-label', { text: 'Waveform' });
      const waveButtons = el('div', 'pf-tune-wave-row');
      for (const w of ['sine', 'square', 'triangle', 'sawtooth']) {
        const b = el('button', 'pf-tune-wave', { type: 'button', 'aria-pressed': String(custom.wave === w) });
        b.textContent = w;
        b.classList.toggle('is-active', custom.wave === w);
        b.addEventListener('click', () => { custom.wave = w; render(); if (playing && current?.id === 'custom') updateCustom(); });
        waveButtons.appendChild(b);
      }
      waveRow.append(waveLabel, waveButtons);
      box.appendChild(waveRow);
      box.appendChild(slider('Volume', 'volume', 0, 100, 1, '%'));
      custom.volume = custom.volume; // keep 0..1
      // convert volume slider percent to 0..1
      const volInput = box.querySelectorAll('.pf-tune-range')[box.querySelectorAll('.pf-tune-range').length - 1];
      volInput.value = Math.round(custom.volume * 100);
      volInput.addEventListener('input', () => { custom.volume = Number(volInput.value) / 100; if (master) master.gain.value = custom.volume * volume(); });

      const actions = el('div', 'pf-tune-actions');
      const playBtn = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button' });
      playBtn.textContent = playing && current?.id === 'custom' ? 'Pause custom tone' : 'Play custom tone';
      playBtn.addEventListener('click', () => {
        if (playing && current?.id === 'custom') stop(); else playCustom();
      });
      const stopBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Stop' });
      stopBtn.addEventListener('click', stop);
      const resetBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Reset' });
      resetBtn.addEventListener('click', () => { custom = { mode: 'tone', freq: 440, beat: 8, wave: 'sine', volume: custom.volume }; render(); });
      actions.append(playBtn, stopBtn, resetBtn);
      box.appendChild(actions);
      content.appendChild(box);
      return;
    }

    const grid = el('div', 'pf-tune-grid');
    const list = presetsFor(category);
    if (!list.length) {
      const empty = el('p', 'pf-tune-empty', { text: 'No presets in this category yet.' });
      content.appendChild(empty);
      return;
    }
    for (const p of list) {
      const card = el('button', 'pf-tune-preset', { type: 'button' });
      card.classList.toggle('is-playing', playing && current?.id === p.id);
      const swatch = el('span', 'pf-tune-swatch');
      swatch.style.background = p.toneKind?.startsWith('color') ? 'linear-gradient(135deg,#fff,#999)' : 'linear-gradient(135deg,#6b7280,#1f2937)';
      const title = el('span', 'pf-tune-title', { text: p.title });
      const sub = el('span', 'pf-tune-sub', { text: p.subtitle || `${p.toneKind} tone` });
      const play = el('span', 'pf-tune-play', { text: playing && current?.id === p.id ? 'Pause' : 'Play' });
      card.append(swatch, title, sub, play);
      card.addEventListener('click', () => {
        if (playing && current?.id === p.id) stop(); else playPreset(p);
      });
      grid.appendChild(card);
    }
    content.appendChild(grid);
  }

  function render() {
    if (!panel) return;
    renderTabs();
    renderPresets();
    updateNow();
  }

  function open() {
    if (!panel) return;
    open = true;
    panel.hidden = false;
    render();
  }
  function close() {
    if (!panel) return;
    open = false;
    panel.hidden = true;
  }
  function toggle() { open ? close() : open(); }

  function mount(container) {
    host = container;
    panel = el('div', 'pf-tune-panel', { hidden: true });
    const head = el('div', 'pf-tune-head');
    const title = el('h3', 'pf-tune-title', { text: 'Tune Library' });
    const now = el('span', 'pf-tune-now', { text: 'No tune selected' });
    const closeBtn = el('button', 'pf-tune-close', { type: 'button', 'aria-label': 'Close tune library' });
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', close);
    head.append(title, now, closeBtn);

    const tabs = el('div', 'pf-tune-tabs', { role: 'tablist' });
    const content = el('div', 'pf-tune-content');
    const body = el('div', 'pf-tune-body');
    body.append(tabs, content);

    const foot = el('div', 'pf-tune-foot');
    const stopBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Stop tune' });
    stopBtn.addEventListener('click', stop);
    const link = el('a', 'pf-tune-link', { href: 'frequency-lab.html', target: '_blank', rel: 'noopener', text: 'Open full Frequency Lab' });
    foot.append(stopBtn, link);

    panel.append(head, body, foot);
    host.appendChild(panel);

    loadCatalogue().then(render);
    try {
      if (typeof Timer !== 'undefined' && Timer.on) {
        Timer.on('complete', stop);
        Timer.on('stop', stop);
        Timer.on('discard', stop);
      }
    } catch (_) {}
  }

  return { mount, open, close, toggle, stop, isPlaying: () => playing };
})();
window.Tunes = Tunes;