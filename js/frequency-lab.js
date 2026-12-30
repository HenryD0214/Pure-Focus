/* =========================================================
   Pure Focus Frequency Lab — live Web Audio synthesis
   Tone, noise, binaural beat and isochronic tone voices. Nothing is
   fetched: every voice runs until you stop it.
   ========================================================= */
(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* `level` evens out loudness: square and saw carry far more energy than a sine. */
  const WAVES = {
    sine: { label: 'one pure pitch', level: 1 },
    square: { label: 'hollow, odd harmonics', level: 0.45 },
    triangle: { label: 'soft, faint harmonics', level: 1 },
    sawtooth: { label: 'buzzy, every harmonic', level: 0.55 }
  };

  const NOISES = {
    white: {
      color: '#dfe6ff',
      slope: 'flat',
      text: 'White noise has the same energy in every hertz. It sounds like a bright, even hiss, close to a radio between stations.'
    },
    pink: {
      color: '#ffb3d9',
      slope: '−3 dB per octave',
      text: 'Pink noise loses about 3 dB with each octave, so every octave carries the same energy. It sounds softer than white noise, more like steady rain.'
    },
    blue: {
      color: '#7fd4ff',
      slope: '+3 dB per octave',
      text: 'Blue noise gains about 3 dB with each octave, so the high pitches dominate. It sounds thin and airy, like a fine spray.'
    }
  };

  const voices = {
    tone: { playing: false, type: 'sine', freq: 440, gain: null, osc: null, nodes: [] },
    noise: { playing: false, color: 'pink', gain: null, source: null, nodes: [] },
    binaural: { playing: false, beat: 8, carrier: 220, gain: null, osc: null, oscRight: null, nodes: [] },
    isochronic: { playing: false, beat: 8, carrier: 256, gain: null, osc: null, lfo: null, nodes: [] }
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
  let analyser = null;      /* everything you hear, for the band meter */
  let toneAnalyser = null;  /* the test tone alone, for the oscilloscope */
  let timeData = null;
  let freqData = null;
  const noiseBuffers = {};
  const barLevels = new Array(10).fill(0);
  const BAND_EDGE = 1000 / Math.pow(2, 5.5);   /* octave bands centered on 31 Hz ... 16 kHz */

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


  function ensureContext() {
    if (!AudioContextClass) return null;
    try {
      if (!audioContext) {
        audioContext = new AudioContextClass();
        masterGain = audioContext.createGain();
        masterGain.gain.value = 0.9;
        analyser = audioContext.createAnalyser();
        /* 2048 points give 23 Hz steps, too coarse to tell the lowest bands apart. */
        analyser.fftSize = 16384;
        analyser.smoothingTimeConstant = 0.8;
        toneAnalyser = audioContext.createAnalyser();
        toneAnalyser.fftSize = 8192;
        masterGain.connect(analyser);
        analyser.connect(audioContext.destination);
        timeData = new Float32Array(toneAnalyser.fftSize);
        freqData = new Float32Array(analyser.frequencyBinCount);
      }
      if (audioContext.state !== 'running' && audioContext.resume) {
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
    requestDraw();
    refreshFocusButtons();
    const active = Object.keys(voices).filter((key) => voices[key].playing);
    if (dom.masterLed) dom.masterLed.classList.toggle('is-live', active.length > 0);
    if (!dom.masterStatus) return;
    dom.masterStatus.textContent = active.length === 0
      ? 'Nothing playing. Pick a sound below.'
      : active.length + (active.length > 1 ? ' sounds' : ' sound') + ' playing until you stop ' + (active.length > 1 ? 'them' : 'it');
  }

  function refreshPlayButton(key) {
    const button = $('[data-play="' + key + '"]');
    const voice = voices[key];
    if (!button) return;
    const label = PLAY_LABELS[key] || 'sound';
    button.setAttribute('aria-pressed', String(voice.playing));
    button.classList.toggle('is-playing', voice.playing);
    $('.play-icon', button).textContent = voice.playing ? '■' : '▶';
    $('.play-label', button).textContent = (voice.playing ? 'Stop ' : 'Play ') + label;
    const card = $('#demo-' + key);
    if (card) card.classList.toggle('is-playing', voice.playing);
    if (key === 'tone') refreshToneViews();
    if (key === 'tone' && dom.heroPreview) {
      dom.heroPreview.innerHTML = voice.playing
        ? 'Stop the test tone <span aria-hidden="true">■</span>'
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
    /* Hold on to this run's nodes: the voice may already be playing again when the fade ends. */
    const gain = voice.gain;
    const nodes = voice.nodes;
    if (gain && audioContext) {
      const now = audioContext.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.09);
    }
    window.setTimeout(function () {
      nodes.forEach(function (node) {
        try { if (typeof node.stop === 'function') node.stop(); } catch (ignored) { /* already stopped */ }
        try { node.disconnect(); } catch (ignored) { /* already disconnected */ }
      });
    }, 130);
    voice.nodes = [];
    voice.gain = null;
    voice.osc = null;
    voice.oscRight = null;
    voice.lfo = null;
    voice.source = null;
  }

  function toneLevel() { return Number($('#volume-tone').value) / 100 * 0.16 * WAVES[voices.tone.type].level; }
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

    const gain = createVoiceGain(toneLevel());
    const osc = ctx.createOscillator();
    osc.type = voice.type;
    osc.frequency.value = voice.freq;
    osc.connect(gain);
    osc.connect(toneAnalyser);
    osc.start();

    voice.gain = gain;
    voice.osc = osc;
    voice.nodes = [osc, gain];
    voice.playing = true;
    refreshPlayButton('tone');
    refreshMaster();
    setStatus('tone', toneStatus());
  }

  /* Loudness target per color. The ear is most sensitive to treble, so white and
     blue are set lower to sound about as loud as pink. */
  const NOISE_RMS = { white: 0.14, pink: 0.2, blue: 0.1 };

  function makeNoiseBuffer(kind) {
    if (noiseBuffers[kind]) return noiseBuffers[kind];
    const rate = audioContext.sampleRate;
    const length = Math.floor(rate * 8);
    const fade = Math.floor(rate * 0.05);
    const raw = new Float32Array(length + fade);

    /* Paul Kellet's 1/f filter: energy per octave stays constant. */
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    function pink() {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const out = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      return out;
    }

    if (kind === 'white') {
      for (let i = 0; i < raw.length; i += 1) raw[i] = Math.random() * 2 - 1;
    } else {
      let previous = 0;
      for (let i = 0; i < 8192; i += 1) previous = pink();   /* let the filter settle */
      for (let i = 0; i < raw.length; i += 1) {
        const value = pink();
        /* Differencing adds 6 dB per octave, which turns pink (−3) into blue (+3). */
        raw[i] = kind === 'blue' ? value - previous : value;
        previous = value;
      }
    }

    const buffer = audioContext.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    data.set(raw.subarray(0, length));
    /* Blend the extra tail into the start, so the loop has no click and no gap. */
    for (let i = 0; i < fade; i += 1) {
      const angle = i / fade * Math.PI / 2;
      data[i] = raw[i] * Math.sin(angle) + raw[length + i] * Math.cos(angle);
    }

    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += data[i] * data[i];
    const scale = NOISE_RMS[kind] / Math.sqrt(sum / length);
    for (let i = 0; i < length; i += 1) data[i] *= scale;

    noiseBuffers[kind] = buffer;
    return buffer;
  }

  function startNoise() {
    const ctx = ensureContext();
    const voice = voices.noise;
    if (!ctx) { setStatus('noise', 'Web Audio is unavailable in this browser'); return; }
    if (voice.playing) return;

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
    setStatus('noise', 'Playing · ' + voice.color + ' noise · ' + NOISES[voice.color].slope);
  }

  function startBinaural() {
    const ctx = ensureContext();
    const voice = voices.binaural;
    if (!ctx) { setStatus('binaural', 'Web Audio is unavailable in this browser'); return; }
    if (voice.playing) return;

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
    setStatus('binaural', beatStatus('binaural'));
  }

  function startIsochronic() {
    const ctx = ensureContext();
    const voice = voices.isochronic;
    if (!ctx) { setStatus('isochronic', 'Web Audio is unavailable in this browser'); return; }
    if (voice.playing) return;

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
    setStatus('isochronic', beatStatus('isochronic'));
  }

  function stopVoice(key, silent) {
    const voice = voices[key];
    if (!voice || !voice.playing) return;
    voice.playing = false;
    disposeVoice(voice);
    refreshPlayButton(key);
    refreshMaster();
    if (silent) return;
    if (key === 'tone') setStatus(key, 'Stopped · ' + voice.freq + ' Hz ' + waveName(voice.type));
    else if (key === 'noise') setStatus(key, 'Stopped · ' + voice.color + ' noise');
    else if (key === 'binaural') setStatus(key, 'Stopped · ' + voice.carrier + ' Hz base · ' + voice.beat + ' Hz difference');
    else setStatus(key, 'Stopped · ' + voice.carrier + ' Hz base · ' + voice.beat + ' pulses per second');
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
  const FREQ_MIN = 40;
  const FREQ_MAX = 4000;
  /* The slider runs on a pitch (logarithmic) scale: each octave takes the same distance. */
  const freqToSlider = (hz) => Math.log(hz / FREQ_MIN) / Math.log(FREQ_MAX / FREQ_MIN) * 1000;
  const sliderToFreq = (position) => FREQ_MIN * Math.pow(FREQ_MAX / FREQ_MIN, position / 1000);

  const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  function nearestNote(hz) {
    const midi = Math.round(69 + 12 * Math.log2(hz / 440));
    return NOTES[midi % 12] + (Math.floor(midi / 12) - 1);
  }
  const waveName = (type) => type === 'sawtooth' ? 'saw' : type;
  const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);

  function toneStatus() {
    const voice = voices.tone;
    return (voice.playing ? 'Playing · ' : 'Ready · ') + voice.freq + ' Hz ' + waveName(voice.type) + ' · near ' + nearestNote(voice.freq);
  }

  /* Everything else on the page that shows the test tone: hero card and band buttons. */
  function refreshToneViews() {
    const voice = voices.tone;
    const text = { '#hero-hz': voice.freq, '#hero-note': nearestNote(voice.freq), '#hero-wave': capital(waveName(voice.type)), '#hero-state': voice.playing ? 'playing' : 'ready' };
    Object.keys(text).forEach(function (id) { const node = $(id); if (node) node.textContent = text[id]; });
    const path = $('#hero-wave-path');
    if (path) {
      let d = '';
      for (let x = 0; x <= 520; x += 2) d += (x ? 'L' : 'M') + x + ' ' + (90 - waveAt(voice.type, x / 520 * scopeWindow(voice.freq) * voice.freq) * 58).toFixed(1);
      path.setAttribute('d', d);
    }
    let band = null;
    $$('[data-band-freq]').forEach(function (button) {
      const active = voice.playing && Number(button.dataset.bandFreq) === voice.freq;
      if (active) band = button;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (dom.statusBand) {
      dom.statusBand.textContent = band ? 'Playing ' + band.dataset.band + '. Press it again to stop.'
        : voice.playing ? 'Playing ' + voice.freq + ' Hz from the frequency generator.'
          : 'Press a band to hear it.';
    }
    requestDraw();
  }

  function setFrequency(hz) {
    const value = Math.max(FREQ_MIN, Math.min(FREQ_MAX, Math.round(hz)));
    voices.tone.freq = value;
    if (dom.frequency) {
      const position = freqToSlider(value);
      /* Leave the thumb alone while it is being dragged to this same value. */
      if (Math.round(sliderToFreq(Number(dom.frequency.value))) !== value) dom.frequency.value = String(position);
      dom.frequency.style.setProperty('--fill', (position / 10) + '%');
      dom.frequency.setAttribute('aria-valuetext', value + ' hertz');
    }
    if (dom.frequencyOut) dom.frequencyOut.textContent = value + ' Hz';
    $$('[data-freq]').forEach(function (button) {
      const active = Number(button.dataset.freq) === value;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (voices.tone.playing && voices.tone.osc && audioContext) {
      voices.tone.osc.frequency.setTargetAtTime(value, audioContext.currentTime, 0.04);
    }
    setStatus('tone', toneStatus());
    refreshToneViews();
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
      voices.tone.gain.gain.setTargetAtTime(toneLevel(), audioContext.currentTime, 0.02);
    }
    setStatus('tone', toneStatus());
    refreshToneViews();
  }

  if (dom.frequency) {
    dom.frequency.addEventListener('input', function () { setFrequency(sliderToFreq(Number(dom.frequency.value))); });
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
    if (dom.noiseCard) {
      dom.noiseCard.style.setProperty('--orb', preset.color);
      dom.noiseCard.dataset.color = color;
    }

    if (wasPlaying) {
      stopVoice('noise', true);
      startNoise();
    } else {
      setStatus('noise', 'Ready · ' + color + ' noise');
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
    return 'Playing · ' + voice.carrier + ' Hz base · ' + voice.beat + ' pulses per second · ' + BEAT_NAMES(voice.beat);
  }

  function readyStatus(key) {
    const voice = voices[key];
    if (key === 'binaural') return 'Ready · ' + voice.carrier + ' Hz base · ' + voice.beat + ' Hz difference';
    return 'Ready · ' + voice.carrier + ' Hz base · ' + voice.beat + ' pulses per second';
  }

  /* Beat graphs, drawn to scale. Binaural: 50 ms of the wave each ear gets.
     Isochronic: one second of volume, so the humps are the pulses you hear. */
  function drawBeatGraph(key) {
    const voice = voices[key];
    const trace = function (id, height) {
      const path = $(id);
      if (!path) return;
      let d = '';
      for (let i = 0; i <= 600; i += 1) d += (i ? 'L' : 'M') + (i / 2) + ' ' + height(i / 600).toFixed(1);
      path.setAttribute('d', d);
    };
    if (key === 'binaural') {
      trace('#binaural-left', function (t) { return 50 - 34 * Math.sin(2 * Math.PI * voice.carrier * 0.05 * t); });
      trace('#binaural-right', function (t) { return 50 - 34 * Math.sin(2 * Math.PI * (voice.carrier + voice.beat) * 0.05 * t); });
    } else {
      trace('#isochronic-pulses', function (t) { return 84 - 34 * (1 - Math.cos(2 * Math.PI * voice.beat * t)); });
    }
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
    drawBeatGraph(key);
    refreshFocusButtons();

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
    drawBeatGraph(key);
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

  /* ---- "Hear it" buttons in the focus section: the binaural generator at that rate ---- */
  function refreshFocusButtons() {
    $$('[data-focus-beat]').forEach(function (button) {
      const on = voices.binaural.playing && voices.binaural.beat === Number(button.dataset.focusBeat);
      button.setAttribute('aria-pressed', String(on));
      button.textContent = (on ? 'Stop ' : 'Hear ') + button.dataset.focusBeat + ' Hz';
    });
  }
  $$('[data-focus-beat]').forEach(function (button) {
    button.addEventListener('click', function () {
      const hz = Number(button.dataset.focusBeat);
      if (voices.binaural.playing && voices.binaural.beat === hz) { stopVoice('binaural'); return; }
      setBeat('binaural', hz);
      if (!voices.binaural.playing) safeToggle('binaural');
    });
  });
  /* A source number opens the source list before jumping to it. */
  $$('.ref').forEach(function (link) {
    link.addEventListener('click', function () { const list = $('.focus-sources'); if (list) list.open = true; });
  });

  /* ---- Spectrum band tuning ---- */
  $$('[data-band-freq]').forEach(function (button) {
    button.addEventListener('click', function () {
      const hz = Number(button.dataset.bandFreq);
      if (voices.tone.playing && voices.tone.freq === hz) { stopVoice('tone'); return; }
      setFrequency(hz);
      if (!voices.tone.playing) safeToggle('tone');
    });
  });

  /* ---- Volume sliders ---- */
  $$('input[type="range"]').forEach(function (slider) {
    if (slider === dom.frequency) return;   /* setFrequency paints this one */
    const isCarrier = slider.id === 'binaural-carrier' || slider.id === 'isochronic-carrier';
    function paint() {
      const hzSlider = isCarrier;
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
      if (isCarrier) return;
      const key = slider.id === 'volume-noise' ? 'noise'
        : slider.id === 'volume-binaural' ? 'binaural'
        : slider.id === 'volume-isochronic' ? 'isochronic' : 'tone';
      if (key === 'tone') requestDraw();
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
      setStatus('tone', toneStatus());
      setStatus('noise', 'Ready · ' + voices.noise.color + ' noise');
      setStatus('binaural', readyStatus('binaural'));
      setStatus('isochronic', readyStatus('isochronic'));
    });
  }

  if (dom.heroPreview) {
    dom.heroPreview.addEventListener('click', function () {
      if (voices.tone.playing) {
        stopVoice('tone');
        return;
      }
      setFrequency(440);
      setWave('sine');
      safeToggle('tone');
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
    requestDraw();
  }

  /* One point of an ideal wave, -1 to 1, at `cycles` cycles from the start. */
  function waveAt(type, cycles) {
    const phase = cycles - Math.floor(cycles);
    if (type === 'square') return phase < 0.5 ? 1 : -1;
    if (type === 'triangle') return phase < 0.25 ? phase * 4 : phase < 0.75 ? 2 - phase * 4 : phase * 4 - 4;
    if (type === 'sawtooth') return phase < 0.5 ? phase * 2 : phase * 2 - 2;
    return Math.sin(phase * 2 * Math.PI);
  }

  /* Seconds shown across the scope. It steps with pitch so a few cycles always fit. */
  function scopeWindow(hz) {
    return hz < 100 ? 0.05 : hz < 400 ? 0.02 : hz < 1500 ? 0.01 : 0.004;
  }

  function drawScope() {
    if (!canvas || !ctx2d) return;
    const width = canvas.clientWidth || 520;
    const height = canvas.clientHeight || 150;
    const voice = voices.tone;
    const seconds = scopeWindow(voice.freq);
    ctx2d.clearRect(0, 0, width, height);

    ctx2d.strokeStyle = cssVar('--border', 'rgba(0,0,0,.12)');
    ctx2d.lineWidth = 1;
    ctx2d.setLineDash([3, 8]);
    for (let y = 1; y < 4; y += 1) {
      const line = height * y / 4;
      ctx2d.beginPath(); ctx2d.moveTo(0, line); ctx2d.lineTo(width, line); ctx2d.stroke();
    }
    ctx2d.setLineDash([]);

    /* Playing: the measured signal. Idle: a faint preview of the chosen wave. */
    const live = voice.playing && toneAnalyser;
    let sampleAt;
    if (live) {
      toneAnalyser.getFloatTimeDomainData(timeData);
      const span = seconds * audioContext.sampleRate;
      /* Start on a rising zero crossing so the trace holds still. */
      let start = 0;
      for (let i = 1; i < timeData.length - span - 1; i += 1) {
        if (timeData[i - 1] < 0 && timeData[i] >= 0) {
          start = i - 1 + timeData[i - 1] / (timeData[i - 1] - timeData[i]);
          break;
        }
      }
      sampleAt = function (t) {
        const at = start + t * span;
        const i = Math.min(timeData.length - 2, Math.floor(at));
        return timeData[i] + (timeData[i + 1] - timeData[i]) * (at - i);
      };
    } else {
      sampleAt = function (t) { return waveAt(voice.type, t * seconds * voice.freq); };
    }
    /* Height follows the volume slider, on a curve that keeps quiet tones readable. */
    const volume = Math.pow(Number($('#volume-tone').value) / 100, 0.35);
    ctx2d.globalAlpha = live ? 1 : 0.4;
    ctx2d.strokeStyle = cssVar('--accent', '#4c46e8');
    ctx2d.lineWidth = 2;
    ctx2d.lineJoin = 'round';
    ctx2d.beginPath();
    for (let x = 0; x <= width; x += 0.5) {
      const y = height / 2 - sampleAt(x / width) * height * 0.34 * volume;
      if (x === 0) ctx2d.moveTo(x, y); else ctx2d.lineTo(x, y);
    }
    ctx2d.stroke();
    ctx2d.globalAlpha = 1;

    ctx2d.fillStyle = cssVar('--muted', '#5e6380');
    ctx2d.font = '10px Inter, sans-serif';
    ctx2d.textAlign = 'left';
    ctx2d.fillText(live ? 'LIVE' : 'PREVIEW · press play to hear it', 12, 16);
    ctx2d.textAlign = 'right';
    ctx2d.fillText(seconds * 1000 + ' ms across', width - 12, 16);
  }

  /* Ten one-octave bands, 20 Hz to 20 kHz. Each bar is the total energy in its octave. */
  const METER_FLOOR = -90;
  const METER_TOP = -25;
  function drawBars() {
    const active = anyPlaying();
    if (active) analyser.getFloatFrequencyData(freqData);
    let moving = false;
    for (let b = 0; b < bars.length; b += 1) {
      let value = 0;
      if (active) {
        const binWidth = audioContext.sampleRate / analyser.fftSize;
        const from = Math.round(BAND_EDGE * Math.pow(2, b) / binWidth);
        const to = Math.min(freqData.length, Math.round(BAND_EDGE * Math.pow(2, b + 1) / binWidth));
        let power = 0;
        for (let i = from; i < to; i += 1) power += Math.pow(10, freqData[i] / 10);
        value = (10 * Math.log10(power + 1e-20) - METER_FLOOR) / (METER_TOP - METER_FLOOR);
        value = Math.max(0, Math.min(1, value));
      }
      barLevels[b] += (value - barLevels[b]) * (reduceMotion && !active ? 1 : 0.3);
      if (barLevels[b] > 0.002) moving = true;
      bars[b].style.height = Math.max(3, barLevels[b] * 100).toFixed(1) + '%';
    }
    return moving;
  }

  /* Draws while something plays and until the bars settle, then rests. */
  let frameId = 0;
  function requestDraw() {
    if (!frameId) frameId = window.requestAnimationFrame(frame);
  }
  function frame() {
    frameId = 0;
    drawScope();
    const moving = drawBars();
    if (anyPlaying() || moving) requestDraw();
  }

  sizeCanvas();
  if (window.ResizeObserver && canvas) {
    new ResizeObserver(sizeCanvas).observe(canvas);
  } else {
    window.addEventListener('resize', sizeCanvas);
  }
  /* The canvas reads its colors from the theme, so redraw when that changes. */
  if (window.matchMedia) {
    const theme = window.matchMedia('(prefers-color-scheme: dark)');
    if (theme.addEventListener) theme.addEventListener('change', requestDraw);
  }

  /* ---- Initial paint ---- */
  setFrequency(voices.tone.freq);
  setWave(voices.tone.type);
  setCarrier('binaural', voices.binaural.carrier);
  setCarrier('isochronic', voices.isochronic.carrier);
  setBeat('binaural', voices.binaural.beat);
  setBeat('isochronic', voices.isochronic.beat);
  if (dom.noiseExplain) dom.noiseExplain.textContent = NOISES[voices.noise.color].text;
  refreshMaster();

  window.addEventListener('pagehide', function () {
    Object.keys(voices).forEach(function (key) { stopVoice(key, true); });
  });
})();
