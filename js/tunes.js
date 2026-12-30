/* ═══════════════════════════════════════════════════════════════════════
   tunes.js — Tune Library for the music player
   Focus tones that loop seamlessly (Web Audio) + a manual frequency generator.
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

  // ---------- catalog / copy ----------
  const TUNE_META = {
    'color-white-air':   { name: 'Clear Air',   vibe: 'Blocks distractions for reading and note-taking.', use: 'Reading · Notes', type: 'White noise', icon: 'wave', color: '#cfd8ea', bg: 'linear-gradient(135deg,#eef2ff 0%,#c7d2e8 100%)', fg: '#24324a' },
    'color-pink-rain':   { name: 'Soft Rain',   vibe: 'Gentle background for long study sessions and writing.', use: 'Long study · Writing', type: 'Pink noise', icon: 'wave', color: '#f4a6c8', bg: 'linear-gradient(135deg,#ffdced 0%,#f3a8c9 100%)', fg: '#4a1f35' },
    'color-blue-glass':  { name: 'Bright Mist', vibe: 'Crisp texture for light tasks, brainstorming, and resets.', use: 'Brainstorm · Light tasks', type: 'Blue noise', icon: 'wave', color: '#8ec5ff', bg: 'linear-gradient(135deg,#ddf1ff 0%,#8fc6ff 100%)', fg: '#163a5c' },
    'color-brown-earth': { name: 'Cozy Cabin',  vibe: 'Warm, deep sound for reading, writing, and calm focus.', use: 'Deep reading · Writing', type: 'Brown noise', icon: 'wave', color: '#d2a07a', bg: 'linear-gradient(135deg,#f0dcc8 0%,#c9966a 100%)', fg: '#40271a' },

    'binaural-delta-1':  { name: 'Deep Rest',    vibe: 'Wind down and reset after intense work.', use: 'Reset · Wind down', type: 'Delta 1 Hz · Binaural', icon: 'headphones', color: '#8b7cf6', bg: 'linear-gradient(135deg,#3a2f7a 0%,#7c6cf2 100%)', fg: '#f4f2ff' },
    'binaural-delta-2':  { name: 'Night Drift',  vibe: 'Slow, calm background for relaxed review.', use: 'Calm review', type: 'Delta 2 Hz · Binaural', icon: 'headphones', color: '#7c6cf2', bg: 'linear-gradient(135deg,#352b73 0%,#6f63de 100%)', fg: '#f4f2ff' },
    'binaural-theta-3':  { name: 'Memory Flow',  vibe: 'Great for memorizing flashcards and reviewing material.', use: 'Flashcards · Memorizing', type: 'Theta 3 Hz · Binaural', icon: 'headphones', color: '#7a86f0', bg: 'linear-gradient(135deg,#2f3f8f 0%,#7b8bf5 100%)', fg: '#f2f4ff' },
    'binaural-theta-6':  { name: 'Focus Flow',   vibe: 'Settled focus for reading, notes, and steady work.', use: 'Reading · Notes', type: 'Theta 6 Hz · Binaural', icon: 'headphones', color: '#6aa7e8', bg: 'linear-gradient(135deg,#244f86 0%,#6aaeea 100%)', fg: '#f2f8ff' },
    'binaural-alpha-8':  { name: 'Calm Focus',   vibe: 'Easy, balanced focus for everyday tasks.', use: 'Everyday tasks', type: 'Alpha 8 Hz · Binaural', icon: 'headphones', color: '#4ec7b5', bg: 'linear-gradient(135deg,#1d6d66 0%,#53ccb8 100%)', fg: '#effffb' },
    'binaural-alpha-10': { name: 'Study Flow',   vibe: 'Balanced rhythm for assignments and writing sessions.', use: 'Assignments · Writing', type: 'Alpha 10 Hz · Binaural', icon: 'headphones', color: '#40bda8', bg: 'linear-gradient(135deg,#1a665f 0%,#46c2ab 100%)', fg: '#effffb' },
    'binaural-alpha-12': { name: 'Deep Focus',   vibe: 'Alert, steady focus for deep reading and long study sessions.', use: 'Deep reading · Long study', type: 'Alpha 12 Hz · Binaural', icon: 'headphones', color: '#59b89a', bg: 'linear-gradient(135deg,#1f6656 0%,#62c3a2 100%)', fg: '#effffb' },
    'binaural-beta-14':  { name: 'Laser Focus',  vibe: 'Locked-in energy for problem solving and deep work.', use: 'Problem solving · Deep work', type: 'Beta 14 Hz · Binaural', icon: 'headphones', color: '#f0b45a', bg: 'linear-gradient(135deg,#8a4f18 0%,#f0b45a 100%)', fg: '#fffaf2' },
    'binaural-beta-18':  { name: 'Power Focus',  vibe: 'High-drive push for tough tasks and deadlines.', use: 'Tough tasks · Deadlines', type: 'Beta 18 Hz · Binaural', icon: 'headphones', color: '#f09a5a', bg: 'linear-gradient(135deg,#8a3f1a 0%,#f09a5a 100%)', fg: '#fff8f2' },
    'binaural-gamma-40': { name: 'Spark Sprint', vibe: 'Quick burst for short, intense focus sprints.', use: 'Short sprints', type: 'Gamma 40 Hz · Binaural', icon: 'headphones', color: '#f07a8a', bg: 'linear-gradient(135deg,#8a2d45 0%,#f07a8a 100%)', fg: '#fff5f7' },

    'isochronic-delta-2':  { name: 'Deep Drift',   vibe: 'Slow pulse for calm review and winding down.', use: 'Calm review', type: 'Delta 2 Hz · Isochronic', icon: 'pulse', color: '#8b7cf6', bg: 'linear-gradient(135deg,#3a2f7a 0%,#7c6cf2 100%)', fg: '#f4f2ff' },
    'isochronic-theta-4':  { name: 'Memory Pulse', vibe: 'Rhythmic support for memorizing and flashcards.', use: 'Flashcards · Memorizing', type: 'Theta 4 Hz · Isochronic', icon: 'pulse', color: '#7a86f0', bg: 'linear-gradient(135deg,#2f3f8f 0%,#7b8bf5 100%)', fg: '#f2f4ff' },
    'isochronic-theta-6':  { name: 'Steady Study', vibe: 'Gentle pulse for reading, notes, and steady learning.', use: 'Reading · Notes', type: 'Theta 6 Hz · Isochronic', icon: 'pulse', color: '#6aa7e8', bg: 'linear-gradient(135deg,#244f86 0%,#6aaeea 100%)', fg: '#f2f8ff' },
    'isochronic-alpha-8':  { name: 'Flow Pulse',   vibe: 'Smooth rhythm for sustained study sessions.', use: 'Long study · Sustained focus', type: 'Alpha 8 Hz · Isochronic', icon: 'pulse', color: '#4ec7b5', bg: 'linear-gradient(135deg,#1d6d66 0%,#53ccb8 100%)', fg: '#effffb' },
    'isochronic-beta-12':  { name: 'Focus Drive',  vibe: 'Sharper pulse for active work and getting things done.', use: 'Active work · Tasks', type: 'Beta 12 Hz · Isochronic', icon: 'pulse', color: '#f0b45a', bg: 'linear-gradient(135deg,#8a4f18 0%,#f0b45a 100%)', fg: '#fffaf2' },
    'isochronic-gamma-40': { name: 'Sprint Pulse', vibe: 'Fast pulse for quick, high-energy bursts.', use: 'Quick bursts', type: 'Gamma 40 Hz · Isochronic', icon: 'pulse', color: '#f07a8a', bg: 'linear-gradient(135deg,#8a2d45 0%,#f07a8a 100%)', fg: '#fff5f7' },
  };

  function metaFor(p) {
    const m = TUNE_META[p.id];
    if (m) return m;
    const kind = p.toneKind || 'tone';
    return {
      name: p.title || 'Focus Tone',
      vibe: p.subtitle || 'A continuous focus sound.',
      use: 'Focus',
      type: kind === 'binaural' ? 'Binaural' : kind === 'isochronic' ? 'Isochronic' : 'Tone',
      icon: kind === 'isochronic' ? 'pulse' : kind === 'binaural' ? 'headphones' : 'wave',
      color: '#8b7cf6', bg: 'linear-gradient(135deg,#3a2f7a 0%,#7c6cf2 100%)', fg: '#f4f2ff',
    };
  }

  const CATEGORIES = [
    { id: 'focus', label: 'Focus beats', hint: 'Binaural beats for different focus modes. Headphones recommended.' },
    { id: 'pulse', label: 'Pulse tones', hint: 'Isochronic pulses with a steady rhythm.' },
    { id: 'ambient', label: 'Soundscapes', hint: 'Color noise for masking distractions.' },
    { id: 'custom', label: 'Custom', hint: 'Build your own continuous tone.' },
  ];

  const TUNE_CATEGORY = 'Focus Tones';

  let panel = null;
  let panelOpen = false;
  let catalogue = [];
  let category = 'focus';
  let current = null; // { kind:'preset'|'custom', id, title, subtitle, p? }
  let playing = false;
  let loadingId = null;
  let loadToken = 0;
  const listeners = new Set();

  function emit() {
    listeners.forEach((fn) => { try { fn(); } catch (_) {} });
    // The now-playing UI is driven by the Audio engine, so it also needs a refresh when a
    // Focus Tone starts, pauses or stops (the player card and the timer's now-playing bar).
    try {
      if (typeof Settings !== 'undefined' && Settings.renderNowPlayingBar) Settings.renderNowPlayingBar();
      if (typeof Timer !== 'undefined' && Timer.renderNowPlaying) Timer.renderNowPlaying();
    } catch (_) {}
  }
  function onChange(fn) { if (typeof fn === 'function') listeners.add(fn); return () => listeners.delete(fn); }

  // Web Audio
  let ctx = null;
  let master = null;
  let presetSource = null;
  let presetGain = null;
  let customNodes = [];
  const bufferCache = new Map();
  const decodePromises = new Map();

  function defaultVolume() {
    try { const v = Number(Store?.settings?.().musicVolume); if (Number.isFinite(v)) return Math.max(0, Math.min(1, v)); } catch (_) {}
    return 0.35;
  }
  let settings = { volume: defaultVolume(), fade: 0.18, stopOnSessionEnd: true };
  let custom = { mode: 'binaural', freq: 220, beat: 10, wave: 'sine', volume: 0.22 };

  function presetsFor(cat) {
    return catalogue.filter((t) => {
      const k = t.toneKind || '';
      if (cat === 'ambient') return k === 'color';
      if (cat === 'focus') return k === 'binaural';
      if (cat === 'pulse') return k === 'isochronic';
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
    if (c.state === 'suspended') { try { await c.resume(); } catch (_) {} }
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
        src.stop(t + fade + 0.03);
        setTimeout(() => { try { src.disconnect(); } catch (_) {} try { gain.disconnect(); } catch (_) {} }, (fade + 0.12) * 1000);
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
    if (fade > 0 && c) {
      nodes.forEach((n) => {
        try {
          if (n && n._gain && n._gain.gain) {
            const t = c.currentTime;
            n._gain.gain.cancelScheduledValues(t);
            n._gain.gain.setValueAtTime(Math.max(0.0001, n._gain.gain.value), t);
            n._gain.gain.exponentialRampToValueAtTime(0.0001, t + fade);
          }
        } catch (_) {}
      });
    }
    setTimeout(() => {
      nodes.forEach((n) => { try { n.stop && n.stop(); } catch (_) {} try { n.disconnect && n.disconnect(); } catch (_) {} });
    }, fade > 0 ? (fade + 0.08) * 1000 : 0);
  }

  function pauseOtherAudio() {
    try { if (typeof Audio !== 'undefined' && Audio.pauseMusic) Audio.pauseMusic(); } catch (_) {}
  }

  function logTune(title) {
    try { if (typeof Audio !== 'undefined' && Audio.setTuneCategory) Audio.setTuneCategory(title ? TUNE_CATEGORY : '', title || ''); } catch (_) {}
  }

  function stop(opts) {
    const fade = opts && typeof opts.fade === 'number' ? opts.fade : settings.fade;
    loadToken += 1;
    playing = false;
    loadingId = null;
    current = null;
    logTune('');
    stopPresetSource(fade);
    stopCustomNodes(fade);
    syncUI();
  }
  // Pause the current focus tune without losing it: the audio stops but `current`
  // is kept so the same tune can be resumed with resume(). Pausing also stops the
  // session accrual for this tune.
  function pause() {
    if (!playing || !current || loadingId) return;
    loadToken += 1;
    playing = false;
    logTune('');
    stopPresetSource(settings.fade);
    stopCustomNodes(settings.fade);
    syncUI();
  }
  function resume() {
    if (!current || loadingId) return false;
    if (playing) return true;
    if (current.kind === 'preset') { playPreset(current.p); return true; }
    if (current.kind === 'custom') { playCustom(); return true; }
    return false;
  }
  function isPaused() { return !!current && !playing && !loadingId; }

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
    stop({ fade: 0.04 });
    const token = ++loadToken;
    loadingId = p.id;
    const m = metaFor(p);
    current = { kind: 'preset', id: p.id, title: m.name, subtitle: m.vibe, p };
    syncUI();
    pauseOtherAudio();
    try {
      const c = await resumeCtx();
      if (!c) throw new Error('No audio context');
      // The hash changes with the audio, so browsers never keep playing a replaced file.
      const url = `assets/music/${p.file}${p.sha256 ? `?v=${p.sha256.slice(0, 8)}` : ''}`;
      const buf = await getBuffer(url);
      if (token !== loadToken || loadingId !== p.id) return;
      const src = c.createBufferSource();
      const gain = c.createGain();
      src.buffer = buf;
      src.loop = true;
      if (p.loopSec > 0 && p.loopStartSec + p.loopSec <= buf.duration) {
        // Soundscapes repeat exactly every loopSec, so this join is seamless.
        src.loopStart = p.loopStartSec;
        src.loopEnd = p.loopStartSec + p.loopSec;
      } else {
        const pad = Math.min(0.08, buf.duration * 0.03);
        src.loopStart = pad;
        src.loopEnd = Math.max(buf.duration - pad, buf.duration * 0.985);
      }
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(1, c.currentTime + Math.max(0.06, settings.fade));
      src.connect(gain);
      gain.connect(master);
      src.start(0, src.loopStart);
      presetSource = src;
      presetGain = gain;
      playing = true;
      loadingId = null;
      logTune(m.name);
      close();
      syncUI();
    } catch (e) {
      if (token !== loadToken) return;
      loadingId = null;
      playing = false;
      current = null;
      logTune('');
      syncUI();
      showError('Could not load this tune. Please try again.');
    }
  }

  function showError(msg) {
    if (!panel) return;
    let node = panel.querySelector('.pf-tune-error');
    if (!node) return;
    node.textContent = msg;
    node.hidden = false;
    clearTimeout(node._t);
    node._t = setTimeout(() => { if (node) node.hidden = true; }, 3000);
  }

  // Name the custom sound after what it actually is, e.g. "Custom Focus - 250Hz Sawtooth"
  // (or "Custom Focus - 10Hz Beat on 220Hz" for binaural/pulse modes) so it is a distinct,
  // recognisable music category in the focus insights.
  function customTitle() {
    const wave = String(custom.wave || 'sine');
    const waveLabel = wave.charAt(0).toUpperCase() + wave.slice(1);
    if (custom.mode === 'tone') return `Custom Focus - ${custom.freq}Hz ${waveLabel}`;
    if (custom.mode === 'binaural') return `Custom Focus - ${custom.beat}Hz Beat on ${custom.freq}Hz`;
    return `Custom Focus - ${custom.beat}Hz Pulse on ${custom.freq}Hz`;
  }
  function customSubtitle() {
    if (custom.mode === 'tone') return `${custom.freq} Hz · ${custom.wave} · continuous`;
    if (custom.mode === 'binaural') return `${custom.beat} Hz beat · ${custom.freq} Hz carrier · headphones`;
    return `${custom.beat} Hz pulse · ${custom.freq} Hz carrier`;
  }

  function playCustom(opts) {
    stop({ fade: 0.04 });
    const c = ensureCtx();
    if (!c) return;
    resumeCtx();
    pauseOtherAudio();
    current = { kind: 'custom', id: 'custom', title: customTitle(), subtitle: customSubtitle() };
    playing = true;
    logTune(current.title);

    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.exponentialRampToValueAtTime(Math.max(0.001, custom.volume), c.currentTime + 0.08);
    out.connect(master);
    out._gain = out; // marker for fade
    const nodes = [];
    const track = (n) => { nodes.push(n); return n; };
    track(out);

    if (custom.mode === 'tone') {
      const o = track(c.createOscillator());
      o.type = custom.wave; o.frequency.value = custom.freq; o.connect(out); o.start();
    } else if (custom.mode === 'binaural') {
      const left = track(c.createOscillator());
      const right = track(c.createOscillator());
      const merger = track(c.createChannelMerger(2));
      const gL = track(c.createGain());
      const gR = track(c.createGain());
      left.type = custom.wave; right.type = custom.wave;
      left.frequency.value = custom.freq;
      right.frequency.value = custom.freq + custom.beat;
      gL.gain.value = 0.65; gR.gain.value = 0.65;
      left.connect(gL); right.connect(gR);
      gL.connect(merger, 0, 0); gR.connect(merger, 0, 1);
      merger.connect(out); left.start(); right.start();
    } else {
      const carrier = track(c.createOscillator());
      const pulse = track(c.createOscillator());
      const pulseGain = track(c.createGain());
      const carrierGain = track(c.createGain());
      carrier.type = custom.wave; carrier.frequency.value = custom.freq;
      pulse.type = 'square'; pulse.frequency.value = custom.beat;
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

    // store out gain reference for live volume
    nodes._out = out;
    customNodes = nodes;
    if (!(opts && opts.keepOpen)) close();
    syncUI();
  }

  function updateCustomLive() {
    if (!playing || !current || current.id !== 'custom') return;
    playCustom({ keepOpen: true });
  }

  function setCustomVolume(v) {
    custom.volume = Math.max(0, Math.min(1, v));
    if (playing && current && current.id === 'custom' && customNodes._out && ctx) {
      try { customNodes._out.gain.setTargetAtTime(Math.max(0.001, custom.volume), ctx.currentTime, 0.04); } catch (_) {}
    }
  }

  function customMeta() {
    return {
      name: customTitle(),
      vibe: customSubtitle(),
      type: custom.mode === 'tone' ? 'Pure tone' : custom.mode === 'binaural' ? 'Binaural' : 'Isochronic',
      icon: custom.mode === 'binaural' ? 'headphones' : custom.mode === 'isochronic' ? 'pulse' : 'sliders',
      color: '#8b7cf6', bg: 'linear-gradient(135deg,#3a2f7a 0%,#7c6cf2 100%)', fg: '#f4f2ff',
    };
  }

  function nowPlaying() {
    if (!current) return null;
    const m = current.kind === 'preset' ? metaFor(current.p) : customMeta();
    return {
      id: current.id,
      title: current.title,
      subtitle: current.subtitle,
      category: TUNE_CATEGORY,
      icon: m.icon,
      bg: m.bg,
      fg: m.fg,
      color: m.color,
      paused: isPaused(),
      loading: !!loadingId,
    };
  }

  // ---------- UI ----------
  function syncUI() {
    emit();
    if (!panel) return;
    const now = panel.querySelector('.pf-tune-now');
    if (now) {
      if (loadingId) now.textContent = 'Loading…';
      else if (playing && current) now.textContent = current.title + ' · looping';
      else now.textContent = 'Pick a sound · loops continuously';
    }
    // update cards
    panel.querySelectorAll('.pf-tune-card').forEach((card) => {
      const id = card.getAttribute('data-id');
      const isActive = !!(playing && current && current.id === id);
      const isLoading = loadingId === id;
      card.classList.toggle('is-playing', isActive);
      card.classList.toggle('is-loading', isLoading);
      card.setAttribute('aria-pressed', String(isActive));
      const playIcon = card.querySelector('.pf-tune-playicon');
      if (playIcon) { playIcon.textContent = ''; playIcon.appendChild(icon(isActive ? 'pause' : 'play')); }
    });
    const stopBtn = panel.querySelector('[data-tune-stop]');
    if (stopBtn) stopBtn.disabled = !(playing || loadingId);
    const customBtn = panel.querySelector('[data-custom-play]');
    if (customBtn) customBtn.textContent = (playing && current && current.id === 'custom') ? 'Stop generator' : 'Play generator';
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
    const vol = el('input', 'pf-tune-range', { type: 'range', min: '0', max: '100', value: String(Math.round(settings.volume * 100)), 'aria-label': 'Tune volume' });
    vol.addEventListener('input', () => {
      setMasterVolume(Number(vol.value) / 100);
      vol.title = `${vol.value}%`;
    });
    volWrap.append(vol);
    bar.appendChild(volWrap);

    const stopWrap = el('label', 'pf-tune-setting pf-tune-setting-check');
    const chk = el('input', '', { type: 'checkbox' });
    chk.checked = settings.stopOnSessionEnd;
    chk.addEventListener('change', () => { settings.stopOnSessionEnd = chk.checked; });
    stopWrap.append(chk, el('span', '', { text: 'Stop at session end' }));
    bar.appendChild(stopWrap);
    container.appendChild(bar);
  }

  function renderBody() {
    renderTabs();
    const content = panel.querySelector('.pf-tune-content');
    content.textContent = '';
    const err = el('div', 'pf-tune-error');
    err.hidden = true;
    content.appendChild(err);

    if (category === 'custom') { renderCustom(content); syncUI(); return; }
    renderSettings(content);
    renderPresetList(content);
    syncUI();
  }

  function renderPresetList(content) {
    const list = el('div', 'pf-tune-list');
    const items = presetsFor(category);
    for (const p of items) {
      const m = metaFor(p);
      const card = el('button', 'pf-tune-card', { type: 'button', 'data-id': p.id, 'aria-pressed': 'false' });
      card.style.setProperty('--tune-bg', m.bg);
      card.style.setProperty('--tune-fg', m.fg);
      card.style.setProperty('--tune-accent', m.color);

      const art = el('div', 'pf-tune-icon');
      art.appendChild(icon(m.icon));

      const body = el('div', 'pf-tune-body-text');
      body.append(el('div', 'pf-tune-name', { text: m.name }));
      body.append(el('div', 'pf-tune-sub', { text: m.vibe }));
      const meta = el('div', 'pf-tune-meta');
      meta.append(el('span', 'pf-tune-chip', { text: m.use }));
      meta.append(el('span', 'pf-tune-chip pf-tune-chip-muted', { text: m.type }));
      body.appendChild(meta);

      const action = el('div', 'pf-tune-action');
      const playIcon = el('span', 'pf-tune-playicon');
      playIcon.appendChild(icon('play'));
      action.appendChild(playIcon);

      card.append(art, body, action);
      card.addEventListener('click', () => playPreset(p));
      list.appendChild(card);
    }
    content.appendChild(list);
  }

  function renderCustom(content) {
    const box = el('div', 'pf-tune-custom');
    box.append(el('p', 'pf-tune-custom-intro', { text: 'Make a continuous focus sound. Pick a preset, then fine-tune it.' }));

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
        if (playing && current && current.id === 'custom') updateCustomLive();
      });
      presetRow.appendChild(b);
    }
    box.appendChild(presetRow);

    const modeRow = el('div', 'pf-tune-mode-row');
    for (const m of [{ id: 'binaural', label: 'Binaural beat' }, { id: 'isochronic', label: 'Isochronic pulse' }, { id: 'tone', label: 'Pure tone' }]) {
      const b = el('button', 'pf-tune-mode', { type: 'button', 'aria-pressed': String(custom.mode === m.id) });
      b.textContent = m.label;
      b.classList.toggle('is-active', custom.mode === m.id);
      b.addEventListener('click', () => { custom.mode = m.id; renderBody(); if (playing && current && current.id === 'custom') updateCustomLive(); });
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
        clearTimeout(t);
        t = setTimeout(() => { if (playing && current && current.id === 'custom') updateCustomLive(); }, 180);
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
      b.addEventListener('click', () => { custom.wave = w; renderBody(); if (playing && current && current.id === 'custom') updateCustomLive(); });
      waveButtons.appendChild(b);
    }
    waveRow.appendChild(waveButtons);
    box.appendChild(waveRow);

    const vol = slider('Generator volume', 'volume', 0, 100, 1, '%');
    const volInput = vol.querySelector('input');
    volInput.value = String(Math.round(custom.volume * 100));
    vol.querySelector('output').textContent = `${Math.round(custom.volume * 100)}%`;
    volInput.oninput = () => {
      custom.volume = Number(volInput.value) / 100;
      vol.querySelector('output').textContent = `${volInput.value}%`;
      setCustomVolume(custom.volume);
    };
    box.appendChild(vol);

    const actions = el('div', 'pf-tune-actions');
    const playBtn = el('button', 'pf-tune-btn pf-tune-btn-primary', { type: 'button', 'data-custom-play': '1' });
    playBtn.textContent = (playing && current && current.id === 'custom') ? 'Stop generator' : 'Play generator';
    playBtn.addEventListener('click', () => { if (playing && current && current.id === 'custom') stop(); else playCustom(); });
    const useBtn = el('button', 'pf-tune-btn pf-tune-btn-ghost', {
      type: 'button', title: 'Play this custom sound as the focus-session music so it is ranked as its own category in your focus insights',
    });
    useBtn.append(el('span', '', { text: 'Use in focus session' }));
    useBtn.addEventListener('click', () => { playCustom(); });
    const resetBtn = el('button', 'pf-tune-btn', { type: 'button', text: 'Reset' });
    resetBtn.addEventListener('click', () => { custom = { mode: custom.mode, freq: 220, beat: 10, wave: 'sine', volume: custom.volume }; renderBody(); if (playing && current && current.id === 'custom') updateCustomLive(); });
    actions.append(playBtn, useBtn, resetBtn);
    box.appendChild(actions);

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
    // Modal + backdrop live directly on <body>: the music card has
    // backdrop-filter/transform, which would trap fixed descendants.
    close();
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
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
    const stopBtn = el('button', 'pf-tune-btn pf-tune-btn-ghost', { type: 'button', 'data-tune-stop': '1' });
    stopBtn.textContent = 'Stop';
    stopBtn.disabled = true;
    stopBtn.addEventListener('click', () => stop());
    const link = el('a', 'pf-tune-link', { href: 'frequency-lab.html', target: '_blank', rel: 'noopener' });
    link.append(el('span', '', { text: 'Open Frequency Lab' }));
    link.append(el('span', 'pf-tune-link-arrow', { 'aria-hidden': 'true', text: ' ↗' }));
    foot.append(stopBtn, link);

    panel.append(head, body, foot);
    const parent = document.body || document.documentElement;
    parent.appendChild(backdrop);
    parent.appendChild(panel);

    loadCatalogue().then(() => { if (panelOpen) renderBody(); });

    try {
      if (typeof Timer !== 'undefined' && Timer.on) {
        Timer.on('complete', () => { if (settings.stopOnSessionEnd) stop(); });
        Timer.on('stop', () => { if (settings.stopOnSessionEnd) stop(); });
        Timer.on('discard', () => { if (settings.stopOnSessionEnd) stop(); });
      }
    } catch (_) {}
  }

  function syncVolumeFromApp() {
    if (panelOpen) return;
    const v = defaultVolume();
    if (Math.abs(v - settings.volume) > 0.001) {
      settings.volume = v;
      if (master && ctx) master.gain.setTargetAtTime(v, ctx.currentTime, 0.03);
    }
  }

  // The one play/pause action for every transport button. Returns false when no tune is
  // selected, so the caller can control the music library instead.
  function togglePlay() {
    if (!current) return false;
    if (loadingId) stop();          // pressed while loading: cancel
    else if (playing) pause();
    else resume();
    return true;
  }

  return { mount, open, close, toggle, stop, pause, resume, togglePlay, isPaused, isOpen, isPlaying: () => playing, nowPlaying, onChange, syncVolumeFromApp };
})();
window.Tunes = Tunes;
