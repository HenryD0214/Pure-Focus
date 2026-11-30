/* =========================================================
   Pure Focus Frequency Lab — live Web Audio synthesis
   Tone, noise, binaural beat and isochronic tone voices. Nothing is
   fetched: every voice runs until you stop it and can play indefinitely.
   ========================================================= */
(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const WAVES = {
    sine: { label: 'sine · pure' },
    square: { label: 'square · hard harmonics' },
    triangle: { label: 'triangle · soft harmonics' },
    sawtooth: { label: 'saw · full harmonic series' }
  };

  const NOISES = {
    white: {
      color: '#dfe6ff',
      text: 'White noise · equal energy per hertz. A flat spectral density puts the same energy in every 1 Hz slice, so it sounds bright, dense and even — an unfiltered hiss with no single pitch.'
    },
    pink: {
      color: '#ffb3d9',
      text: 'Pink noise · power density falls as 1/f (−3 dB per octave). Equal energy per octave makes it sound even and unhurried — closer to steady rain than a bright hiss.'
    },
    blue: {
      color: '#7fd4ff',
      text: 'Blue noise · power density rises with frequency at about +3 dB per octave. High-frequency energy dominates, giving a thin, airy, forward hiss. Violet noise rises around +6 dB per octave.'
    }
  };

  const voices = {
    tone: { playing: false, type: 'sine', freq: 440, gain: null, osc: null, nodes: [], token: 0 },
    noise: { playing: false, color: 'pink', gain: null, source: null, nodes: [], token: 0 },
    binaural: { playing: false, beat: 8, carrier: 220, gain: null, osc: null, oscRight: null, nodes: [], token: 0 },
    isochronic: { playing: false, beat: 8, carrier: 256, gain: null, osc: null, lfo: null, nodes: [], token: 0 }
  };

  const PLAY_LABELS = {
    tone: 'test tone',
    noise: 'noise color',
    binaural: 'binaural beat',
    isochronic: 'isochronic tone'
  };

  const BEAT_NAMES = (hz) => hz < 4 ? 'delta' : hz < 8 ? 'theta' : hz < 13 ? 'alpha' : hz < 30 ? 'beta' : 'gamma';

  let audioContext = null;
  let masterGain = null;
  let analyser = null;
  let timeData = null;
  let freqData = null;
  const noiseBuffers = {};
  const barLevels = new Array(10).fill(0);

  const dom = {
    demos: $('#explorer'),
    stopAll: $('#stop-all'),
    masterStatus: $('#master-status'),
    masterLed: $('#master-led'),
    heroPreview: $('#hero-preview'),
    frequency: $('#frequency'),
    frequencyOut: $('#frequency-out'),
    waveLabel: $('#wave-label'),
    noiseExplain: $('#noise-explain'),
    noiseCard: $('#demo-noise'),
    statusBand: $('#status-band'),
    canvas: $('#wave-canvas')
  };

  const cssVar = (name, fallback) => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  };

  const bandName = (hz) => hz < 250 ? 'low' : hz < 2000 ? 'mid' : 'high';

  function ensureContext() {
    if (!AudioContextClass) return null;
    try {
      if (!audioContext) {
        audioContext = new AudioContextClass();
        masterGain = audioContext.createGain();
        masterGain.gain.value = 0.9;
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.82;
        masterGain.connect(analyser);
        analyser.connect(audioContext.destination);
        timeData = new Uint8Array(analyser.fftSize);
        freqData = new Uint8Array(analyser.frequencyBinCount);
      }
      if (audioContext.state === 'suspended' && audioContext.resume) {
        audioContext.resume().catch(function () { /* browser may still require a gesture */ });
      }
      return audioContext;
    } catch (error) {
      return null;
    }
  }

  function setStatus(key, message) {
    const node = $('#status-' + key);
    if (node) node.textContent = message;
  }

  function anyPlaying() {
    return Object.keys(voices).some((key) => voices[key].playing);
  }

  function refreshMaster() {
    const active = Object.keys(voices).filter((key) => voices[key].playing);
    if (dom.masterLed) dom.masterLed.classList.toggle('is-live', active.length > 0);
    if (!dom.masterStatus) return;
    dom.masterStatus.textContent = active.length === 0
      ? 'Studio idle — choose a source below'
      : active.length + ' source' + (active.length > 1 ? 's' : '') + ' live · plays until you stop it';
  }

  function refreshPlayButton(key) {
    const button = $('[data-play="' + key + '"]');
    const voice = voices[key];
    if (!button) return;
    const label = PLAY_LABELS[key] || 'sound';
    button.setAttribute('aria-pressed', String(voice.playing));
    button.classList.toggle('is-playing', voice.playing);
    $('.play-icon', button).textContent = voice.playing ? '■' : '▶';
    $('.play-label', button).textContent = (voice.playing ? 'Pause ' : 'Play ') + label;
    const card = $('#demo-' + key);
    if (card) card.classList.toggle('is-playing', voice.playing);
    if (key === 'tone' && dom.heroPreview) {
      dom.heroPreview.innerHTML = voice.playing
        ? 'Test tone playing <span aria-hidden="true">■</span>'
        : 'Play a 440 Hz test tone <span aria-hidden="true">▶</span>';
    }
  }

  function createVoiceGain(level) {
    const gain = audioContext.createGain();
    gain.gain.value = 0;
    gain.connect(masterGain);
    gain.gain.setValueAtTime(0, audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(level, audioContext.currentTime + 0.18);
    return gain;
  }

  function disposeVoice(voice) {
    const token = ++voice.token;
    const gain = voice.gain;
    if (gain && audioContext) {
      const now = audioContext.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.09);
    }
    window.setTimeout(function () {
      if (token !== voice.token) return;
      voice.nodes.forEach(function (node) {
        try { if (typeof node.stop === 'function') node.stop(); } catch (ignored) { /* already stopped */ }
        try { node.disconnect(); } catch (ignored) { /* already disconnected */ }
      });
      if (gain) { try { gain.disconnect(); } catch (ignored) { /* noop */ } }
    }, 130);
    voice.nodes = [];
    voice.gain = null;
    voice.osc = null;
    voice.source = null;
  }

  function toneLevel() { return Number($('#volume-tone').value) / 100 * 0.16; }
  function noiseLevel() { return Number($('#volume-noise').value) / 100 * 0.12; }
  function binauralLevel() { return Number($('#volume-binaural').value) / 100 * 0.22; }
  function isochronicLevel() { return Number($('#volume-isochronic').value) / 100 * 0.18; }
  function levelFor(key) {
    if (key === 'noise') return noiseLevel();
    if (key === 'binaural') return binauralLevel();
    if (key === 'isochronic') return isochronicLevel();
    return toneLevel();
  }

  function startTone() {
    const ctx = ensureContext();
    const voice = voices.tone;
    if (!ctx) { setStatus('tone', 'Web Audio is unavailable in this browser'); return; }
    if (voice.playing) return;
    voice.token += 1;

    const gain = createVoiceGain(toneLevel());
    const osc = ctx.createOscillator();
    osc.type = voice.type;
    osc.frequency.value = voice.freq;
    osc.connect(gain);
    osc.start();

    voice.gain = gain;
    voice.osc = osc;
    voice.nodes = [osc, gain];
    voice.playing = true;
    refreshPlayButton('tone');
    refreshMaster();
    setStatus('tone', 'Playing · ' + voice.freq + ' Hz ' + voice.type + ' · ' + bandName(voice.freq) + ' range');
  }

  function makeNoiseBuffer(kind) {
    if (noiseBuffers[kind]) return noiseBuffers[kind];
    const rate = audioContext.sampleRate;
    const length = Math.floor(rate * 4);
    const buffer = audioContext.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);

    if (kind === 'white') {
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } else if (kind === 'pink') {
      /* Paul Kellet's 1/f approximation: energy per octave stays constant. */
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    } else {
      /* Differenced white noise: spectral density climbs with frequency. */
      let previous = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        data[i] = (white - previous) * 0.45;
        previous = white;
      }
    }

    /* Short taper keeps the loop point free of clicks. */
    const fade = Math.floor(rate * 0.02);
    for (let i = 0; i < fade; i += 1) {
      const factor = i / fade;
      data[i] *= factor;
      data[length - 1 - i] *= factor;
    }

    noiseBuffers[kind] = buffer;
    return buffer;
  }

  function startNoise() {
    const ctx = ensureContext();
    const voice = voices.noise;
    if (!ctx) { setStatus('noise', 'Web Audio is unavailable in this browser'); return; }
    if (voice.playing) return;
    voice.token += 1;

    const gain = createVoiceGain(noiseLevel());
    const source = ctx.createBufferSource();
    source.buffer = makeNoiseBuffer(voice.color);
    source.loop = true;
    source.connect(gain);
    source.start();

    voice.gain = gain;
    voice.source = source;
    voice.nodes = [source, gain];
    voice.playing = true;
    refreshPlayButton('noise');
    refreshMaster();
    setStatus('noise', 'Playing · ' + voice.color + ' noise · ' + (voice.color === 'white' ? 'flat' : voice.color === 'pink' ? '1/f' : '+3 dB/oct') + ' slope');
  }

  function startBinaural() {
    const ctx = ensureContext();
    const voice = voices.binaural;
    if (!ctx) { setStatus('binaural', 'Web Audio is unavailable in this browser'); return; }
    if (voice.playing) return;
    voice.token += 1;

    const gain = createVoiceGain(binauralLevel());
    const leftOsc = ctx.createOscillator();
    const rightOsc = ctx.createOscillator();
    const leftGain = ctx.createGain();
    const rightGain = ctx.createGain();
    leftOsc.frequency.value = voice.carrier;
    rightOsc.frequency.value = voice.carrier + voice.beat;
    leftGain.gain.value = 1;
    rightGain.gain.value = 1;
    leftOsc.connect(leftGain);
    rightOsc.connect(rightGain);

    /* Hard-pan the two carriers: the beat is created by the listener's ears. */
    const merger = ctx.createChannelMerger ? ctx.createChannelMerger(2) : null;
    if (merger) {
      leftGain.connect(merger, 0, 0);
      rightGain.connect(merger, 0, 1);
      merger.connect(gain);
    } else {
      leftGain.connect(gain);
      rightGain.connect(gain);
    }
    leftOsc.start();
    rightOsc.start();

    voice.gain = gain;
    voice.osc = leftOsc;
    voice.oscRight = rightOsc;
    voice.nodes = [leftOsc, rightOsc, leftGain, rightGain, merger, gain].filter(Boolean);
    voice.playing = true;
    refreshPlayButton('binaural');
    refreshMaster();
    setStatus('binaural', 'Playing · ' + voice.carrier + ' Hz left / ' + (voice.carrier + voice.beat) + ' Hz right · ' + voice.beat + ' Hz ' + BEAT_NAMES(voice.beat));
  }

  function startIsochronic() {
    const ctx = ensureContext();
    const voice = voices.isochronic;
    if (!ctx) { setStatus('isochronic', 'Web Audio is unavailable in this browser'); return; }
    if (voice.playing) return;
    voice.token += 1;

    const gain = createVoiceGain(isochronicLevel());
    const carrier = ctx.createOscillator();
    const gate = ctx.createGain();
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    carrier.type = 'sine';
    carrier.frequency.value = voice.carrier;
    gate.gain.value = 0.5;
    lfo.type = 'sine';
    lfo.frequency.value = voice.beat;
    depth.gain.value = 0.5;
    lfo.connect(depth);
    depth.connect(gate.gain);   /* smooth 0 → 1 → 0 amplitude gate */
    carrier.connect(gate);
    gate.connect(gain);
    carrier.start();
    lfo.start();

    voice.gain = gain;
    voice.osc = carrier;
    voice.lfo = lfo;
    voice.nodes = [carrier, lfo, gate, depth, gain];
    voice.playing = true;
    refreshPlayButton('isochronic');
    refreshMaster();
    setStatus('isochronic', 'Playing · ' + voice.carrier + ' Hz carrier · ' + voice.beat + ' pulses/s · ' + BEAT_NAMES(voice.beat));
  }

  function stopVoice(key, silent) {
    const voice = voices[key];
    if (!voice || !voice.playing) return;
    voice.playing = false;
    disposeVoice(voice);
    refreshPlayButton(key);
    refreshMaster();
    if (silent) return;
    if (reduceMotion) resetVisual();
    if (key === 'tone') setStatus(key, 'Stopped · ' + voice.freq + ' Hz ' + voice.type + ' ready');
    else if (key === 'noise') setStatus(key, 'Stopped · ' + voice.color + ' noise selected');
    else if (key === 'binaural') setStatus(key, 'Stopped · ' + voice.carrier + ' Hz carrier · ' + voice.beat + ' Hz difference ready');
    else setStatus(key, 'Stopped · ' + voice.carrier + ' Hz carrier · ' + voice.beat + ' pulses ready');
  }

  function toggleVoice(key) {
    const voice = voices[key];
    if (!voice) return;
    if (voice.playing) { stopVoice(key); return; }
    if (key === 'tone') startTone();
    else if (key === 'noise') startNoise();
    else if (key === 'binaural') startBinaural();
    else if (key === 'isochronic') startIsochronic();
  }

  /* ---- Oscillator controls ---- */
  function setFrequency(hz) {
    const value = Math.max(40, Math.min(4000, Math.round(hz)));
    voices.tone.freq = value;
    if (dom.frequency) {
      dom.frequency.value = String(value);
      dom.frequency.style.setProperty('--fill', ((value - 40) / (4000 - 40) * 100) + '%');
    }
    if (dom.frequencyOut) dom.frequencyOut.textContent = value + ' Hz';
    $$('[data-freq]').forEach(function (button) {
      button.classList.toggle('is-active', Number(button.dataset.freq) === value);
    });
    if (voices.tone.playing && voices.tone.osc && audioContext) {
      voices.tone.osc.frequency.setTargetAtTime(value, audioContext.currentTime, 0.04);
      setStatus('tone', 'Playing · ' + value + ' Hz ' + voices.tone.type + ' · ' + bandName(value) + ' range');
    } else {
      setStatus('tone', 'Ready · ' + value + ' Hz ' + voices.tone.type);
    }
  }

  function setWave(type) {
    if (!WAVES[type]) return;
    voices.tone.type = type;
    $$('[data-wave]').forEach(function (button) {
      const active = button.dataset.wave === type;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (dom.waveLabel) dom.waveLabel.textContent = WAVES[type].label;
    if (voices.tone.playing && voices.tone.osc) {
      voices.tone.osc.type = type;
      setStatus('tone', 'Playing · ' + voices.tone.freq + ' Hz ' + type + ' · ' + bandName(voices.tone.freq) + ' range');
    } else {
      setStatus('tone', 'Ready · ' + voices.tone.freq + ' Hz ' + type);
    }
  }

  if (dom.frequency) {
    dom.frequency.addEventListener('input', function () { setFrequency(Number(dom.frequency.value)); });
  }

  $$('[data-freq]').forEach(function (button) {
    button.addEventListener('click', function () { setFrequency(Number(button.dataset.freq)); });
  });

  $$('[data-wave]').forEach(function (button) {
    button.addEventListener('click', function () { setWave(button.dataset.wave); });
  });

  /* ---- Noise color tabs ---- */
  const tabs = $$('.color-tab');
  function selectNoise(tab, focusIt) {
    const color = tab.dataset.noise;
    const preset = NOISES[color];
    if (!preset) return;
    const wasPlaying = voices.noise.playing;
    voices.noise.color = color;

    tabs.forEach(function (item) {
      const active = item === tab;
      item.setAttribute('aria-selected', String(active));
      item.setAttribute('tabindex', active ? '0' : '-1');
      item.classList.toggle('is-active', active);
    });
    if (dom.noiseExplain) {
      dom.noiseExplain.textContent = preset.text;
      dom.noiseExplain.setAttribute('aria-labelledby', tab.id);
    }
    if (dom.noiseCard) dom.noiseCard.style.setProperty('--orb', preset.color);

    if (wasPlaying) {
      stopVoice('noise', true);
      startNoise();
    } else {
      setStatus('noise', 'Ready · ' + color + ' noise selected');
    }
    if (focusIt) tab.focus();
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { selectNoise(tab, false); });
    tab.addEventListener('keydown', function (event) {
      let next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = tabs[(index + 1) % tabs.length];
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = tabs[(index - 1 + tabs.length) % tabs.length];
      if (event.key === 'Home') next = tabs[0];
      if (event.key === 'End') next = tabs[tabs.length - 1];
      if (next) { event.preventDefault(); selectNoise(next, true); }
    });
  });

  /* ---- Binaural / isochronic rate and carrier controls ---- */
  function beatStatus(key) {
    const voice = voices[key];
    if (key === 'binaural') {
      return 'Playing · ' + voice.carrier + ' Hz left / ' + (voice.carrier + voice.beat) + ' Hz right · ' + voice.beat + ' Hz ' + BEAT_NAMES(voice.beat);
    }
    return 'Playing · ' + voice.carrier + ' Hz carrier · ' + voice.beat + ' pulses/s · ' + BEAT_NAMES(voice.beat);
  }

  function readyStatus(key) {
    const voice = voices[key];
    if (key === 'binaural') return 'Ready · ' + voice.carrier + ' Hz carrier · ' + voice.beat + ' Hz difference';
    return 'Ready · ' + voice.carrier + ' Hz carrier · ' + voice.beat + ' pulses per second';
  }

  function setBeat(key, hz) {
    const voice = voices[key];
    if (!voice) return;
    voice.beat = hz;
    const attr = key === 'binaural' ? 'binauralBeat' : 'isochronicBeat';
    $$('[data-' + key + '-beat]').forEach(function (button) {
      const active = Number(button.dataset[attr]) === hz;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const label = $('#' + key + '-beat-label');
    if (label) label.textContent = hz + ' Hz · ' + BEAT_NAMES(hz);
    const gap = $('#' + key + '-gap');
    if (gap) gap.textContent = key === 'binaural' ? hz + ' Hz difference' : hz + ' pulses per second';
    const card = $('#demo-' + key);
    /* Clamp the visual animation so fast rates stay readable. */
    if (card) card.style.setProperty('--beat-duration', Math.max(0.18, 1 / hz).toFixed(3) + 's');

    if (voice.playing && audioContext) {
      if (key === 'binaural' && voice.oscRight) {
        voice.oscRight.frequency.setTargetAtTime(voice.carrier + hz, audioContext.currentTime, 0.04);
      } else if (key === 'isochronic' && voice.lfo) {
        voice.lfo.frequency.setTargetAtTime(hz, audioContext.currentTime, 0.04);
      }
      setStatus(key, beatStatus(key));
    } else {
      setStatus(key, readyStatus(key));
    }
  }

  function setCarrier(key, hz) {
    const voice = voices[key];
    if (!voice) return;
    const value = Math.max(160, Math.min(400, Math.round(hz)));
    voice.carrier = value;
    const input = $('#' + key + '-carrier');
    if (input) {
      input.value = String(value);
      input.style.setProperty('--fill', ((value - 160) / (400 - 160) * 100) + '%');
    }
    const out = $('#' + key + '-carrier-out');
    if (out) out.textContent = value + ' Hz';
    if (voice.playing && voice.osc && audioContext) {
      voice.osc.frequency.setTargetAtTime(value, audioContext.currentTime, 0.04);
      if (key === 'binaural' && voice.oscRight) voice.oscRight.frequency.setTargetAtTime(value + voice.beat, audioContext.currentTime, 0.04);
      setStatus(key, beatStatus(key));
    } else {
      setStatus(key, readyStatus(key));
    }
  }

  ['binaural', 'isochronic'].forEach(function (key) {
    $$('[data-' + key + '-beat]').forEach(function (button) {
      button.addEventListener('click', function () { setBeat(key, Number(button.dataset[key + 'Beat'])); });
    });
    const carrier = $('#' + key + '-carrier');
    if (carrier) carrier.addEventListener('input', function () { setCarrier(key, Number(carrier.value)); });
  });

  /* ---- Spectrum band tuning ---- */
  $$('[data-band-freq]').forEach(function (button) {
    button.addEventListener('click', function () {
      const hz = Number(button.dataset.bandFreq);
      setFrequency(hz);
      $$('[data-band-freq]').forEach(function (item) { item.classList.toggle('is-active', item === button); });
      if (dom.statusBand) dom.statusBand.textContent = 'Oscillator tuned to ' + button.dataset.band + ' · ' + hz + ' Hz';
    });
  });

  /* ---- Volume sliders ---- */
  $$('input[type="range"]').forEach(function (slider) {
    const isCarrier = slider.id === 'binaural-carrier' || slider.id === 'isochronic-carrier';
    function paint() {
      const hzSlider = slider === dom.frequency || isCarrier;
      const ratio = hzSlider
        ? (Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min)) * 100
        : Number(slider.value);
      slider.style.setProperty('--fill', ratio + '%');
      const output = $('#' + slider.id + '-out');
      if (output) output.textContent = hzSlider ? slider.value + ' Hz' : slider.value + '%';
    }
    paint();
    slider.addEventListener('input', function () {
      paint();
      if (slider === dom.frequency || isCarrier) return;
      const key = slider.id === 'volume-noise' ? 'noise'
        : slider.id === 'volume-binaural' ? 'binaural'
        : slider.id === 'volume-isochronic' ? 'isochronic' : 'tone';
      const voice = voices[key];
      if (voice && voice.playing && voice.gain && audioContext) {
        voice.gain.gain.setTargetAtTime(levelFor(key), audioContext.currentTime, 0.05);
      }
    });
  });

  /* ---- Playback buttons and hero shortcut ---- */
  function safeToggle(key) {
    try {
      toggleVoice(key);
    } catch (error) {
      setStatus(key, 'Audio could not start in this browser');
    }
  }

  $$('[data-play]').forEach(function (button) {
    button.addEventListener('click', function () { safeToggle(button.dataset.play); });
  });

  if (dom.stopAll) {
    dom.stopAll.addEventListener('click', function () {
      Object.keys(voices).forEach(function (key) { stopVoice(key, true); });
      if (reduceMotion) resetVisual();
      Object.keys(PLAY_LABELS).forEach(function (key) { setStatus(key, 'Stopped · all sounds off'); });
      if (dom.masterStatus) dom.masterStatus.textContent = 'All sources stopped · studio idle';
    });
  }

  if (dom.heroPreview) {
    dom.heroPreview.addEventListener('click', function () {
      if (voices.tone.playing) {
        stopVoice('tone');
      } else {
        setFrequency(440);
        setWave('sine');
        safeToggle('tone');
      }
      const explorer = $('#explorer');
      if (explorer) explorer.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  }

  /* ---- Visualizer: oscilloscope + live band meter ---- */
  const canvas = dom.canvas;
  const ctx2d = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  const bars = $$('.band-bar i');

  function sizeCanvas() {
    if (!canvas || !ctx2d) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawScope() {
    if (!canvas || !ctx2d) return;
    const width = canvas.clientWidth || 520;
    const height = canvas.clientHeight || 150;
    ctx2d.clearRect(0, 0, width, height);

    ctx2d.strokeStyle = cssVar('--border', 'rgba(0,0,0,.12)');
    ctx2d.lineWidth = 1;
    ctx2d.setLineDash([3, 8]);
    for (let y = 1; y < 4; y += 1) {
      const line = height * y / 4;
      ctx2d.beginPath(); ctx2d.moveTo(0, line); ctx2d.lineTo(width, line); ctx2d.stroke();
    }
    ctx2d.setLineDash([]);

    ctx2d.strokeStyle = cssVar('--accent', '#4c46e8');
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    const active = anyPlaying();
    if (active && timeData) {
      const step = Math.max(1, Math.floor(timeData.length / width));
      for (let x = 0; x < width; x += 1) {
        const sample = timeData[Math.min(timeData.length - 1, x * step)] / 128 - 1;
        const y = height / 2 + sample * height * 0.42;
        if (x === 0) ctx2d.moveTo(x, y); else ctx2d.lineTo(x, y);
      }
    } else {
      ctx2d.moveTo(0, height / 2); ctx2d.lineTo(width, height / 2);
    }
    ctx2d.stroke();

    if (!active) {
      ctx2d.fillStyle = cssVar('--muted', '#5e6380');
      ctx2d.font = '10px Inter, sans-serif';
      ctx2d.fillText('SIGNAL IDLE · press play', 12, 18);
    }
  }

  function drawBars() {
    const active = anyPlaying();
    const nyquist = audioContext ? audioContext.sampleRate / 2 : 22050;
    if (!freqData) freqData = new Uint8Array(1024);

    for (let b = 0; b < bars.length; b += 1) {
      let value = 0;
      if (active && analyser) {
        const low = 20 * Math.pow(1000, b / bars.length);
        const high = 20 * Math.pow(1000, (b + 1) / bars.length);
        const from = Math.max(0, Math.floor(low / nyquist * freqData.length));
        const to = Math.min(freqData.length - 1, Math.max(from, Math.floor(high / nyquist * freqData.length)));
        for (let i = from; i <= to; i += 1) value = Math.max(value, freqData[i]);
      }
      barLevels[b] += (value - barLevels[b]) * 0.3;
      const height = Math.max(4, Math.min(100, barLevels[b] * 0.45));
      bars[b].style.height = height.toFixed(1) + '%';
    }
  }

  function resetVisual() {
    if (timeData) timeData.fill(128);
    if (freqData) freqData.fill(0);
    barLevels.fill(0);
    drawScope();
    drawBars();
  }

  function frame() {
    const active = anyPlaying();
    if (!reduceMotion || active) {
      if (analyser && active) {
        analyser.getByteTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);
      }
      drawScope();
      drawBars();
    }
    window.requestAnimationFrame(frame);
  }

  sizeCanvas();
  if (window.ResizeObserver && canvas) {
    new ResizeObserver(sizeCanvas).observe(canvas);
  } else {
    window.addEventListener('resize', sizeCanvas);
  }
  window.requestAnimationFrame(frame);

  /* ---- Initial paint ---- */
  setFrequency(voices.tone.freq);
  setWave(voices.tone.type);
  setCarrier('binaural', voices.binaural.carrier);
  setCarrier('isochronic', voices.isochronic.carrier);
  setBeat('binaural', voices.binaural.beat);
  setBeat('isochronic', voices.isochronic.beat);
  if (dom.noiseExplain) dom.noiseExplain.textContent = NOISES[voices.noise.color].text;
  resetVisual();
  refreshMaster();

  window.addEventListener('pagehide', function () {
    Object.keys(voices).forEach(function (key) { stopVoice(key, true); });
  });
})();
