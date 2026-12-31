/* ═══════════════════════════════════════════════════════════════════════
   sound-fx.js — the presets of a soundscape: "Behind the window", "Under the covers"…

   A preset is a short recipe in assets/music/music.json (a tune's `presets`), made and
   loudness-matched by scripts/soundscape_presets.py. This file turns one into Web Audio
   nodes; js/audio.js puts them straight after the recording, before anything else.

     hp, lp    cut below / above this many Hz (24 dB per octave)
     eq        [[type, Hz, dB, Q], …] with a BiquadFilterNode type
     room, wet the space it is heard in, and how much of it (0…1)
     width     stereo width: 0 is mono, 1 leaves it alone
     sway      [dB, seconds]: the level drifts slowly up and down
     trim      dB, so that every preset is as loud as the recording itself
   ═══════════════════════════════════════════════════════════════════════ */
const SoundFx = (() => {
  'use strict';

  // seconds of tail, how fast its treble dies (Hz), seconds before the first echo
  const ROOMS = {
    nook: [0.25, 2600, 0.002],
    room: [0.55, 3800, 0.006],
    wood: [0.9, 2800, 0.01],
    hall: [2.2, 3200, 0.02],
    cave: [3.2, 1800, 0.035],
  };
  const impulses = new WeakMap();     // ctx → {room: AudioBuffer}

  // Decaying noise from a fixed seed, so that a room always sounds the same.
  function impulse(ctx, name) {
    let made = impulses.get(ctx);
    if (!made) impulses.set(ctx, (made = {}));
    if (made[name]) return made[name];
    const [sec, damp, gap] = ROOMS[name];
    const rate = ctx.sampleRate, n = Math.ceil((sec + gap) * rate), from = Math.floor(gap * rate);
    const buf = ctx.createBuffer(2, n, rate);
    let seed = 20261231;
    const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 2147483648 - 1; };
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let y = 0, sum = 0;
      for (let i = from; i < n; i++) {
        const t = (i - from) / rate;
        const a = 1 - Math.exp(-2 * Math.PI * damp * Math.exp((-1.2 * t) / sec) / rate);
        y += a * (rnd() - y);
        d[i] = y * Math.exp((-6.9 * t) / sec);
        sum += d[i] * d[i];
      }
      const k = 1 / Math.sqrt(sum || 1);
      for (let i = from; i < n; i++) d[i] *= k;
    }
    return (made[name] = buf);
  }

  const lin = (db) => Math.pow(10, db / 20);

  /* The nodes of a recipe: feed `input`, listen to `output`. No recipe, no change.
     stop() ends what runs by itself. */
  function build(ctx, fx) {
    const f = fx || {};
    const input = ctx.createGain();
    const output = ctx.createGain();
    const running = [];
    let at = input;
    const add = (node) => { at.connect(node); at = node; return node; };
    const filter = (type, hz, db, q) => {
      const n = ctx.createBiquadFilter();
      n.type = type; n.frequency.value = Math.min(hz, ctx.sampleRate * 0.45); n.gain.value = db || 0; n.Q.value = q;
      return add(n);
    };
    // Two of these make a Butterworth slope. The Q of a pass filter is in dB.
    if (f.hp) { filter('highpass', f.hp, 0, -5.3); filter('highpass', f.hp, 0, 2.3); }
    if (f.lp) { filter('lowpass', f.lp, 0, -5.3); filter('lowpass', f.lp, 0, 2.3); }
    for (const [type, hz, db, q] of f.eq || []) filter(type, hz, db, q || 0.7);

    if (Number.isFinite(f.width) && f.width !== 1) {
      const split = add(ctx.createChannelSplitter(2)), merge = ctx.createChannelMerger(2);
      for (const from of [0, 1]) for (const to of [0, 1]) {
        const g = ctx.createGain();
        g.gain.value = from === to ? (1 + f.width) / 2 : (1 - f.width) / 2;
        split.connect(g, from); g.connect(merge, 0, to);
      }
      at = merge;
    }

    if (f.sway) {
      const g = add(ctx.createGain());
      const depth = 1 - lin(-Math.abs(f.sway[0]));
      g.gain.value = 1 - depth / 2;
      // two slow waves that never line up, so that it doesn't feel like a cycle
      for (const [k, part] of [[1, 0.3], [1.618, 0.2]]) {
        const o = ctx.createOscillator(), a = ctx.createGain();
        o.frequency.value = k / f.sway[1]; a.gain.value = depth * part;
        o.connect(a); a.connect(g.gain); o.start(); running.push(o);
      }
    }

    output.gain.value = lin(f.trim || 0);
    const wet = ROOMS[f.room] ? Math.min(1, Math.max(0, f.wet)) : 0;
    if (wet) {
      const room = ctx.createConvolver(), a = ctx.createGain(), b = ctx.createGain();
      room.normalize = false;
      room.buffer = impulse(ctx, f.room);
      a.gain.value = Math.cos((wet * Math.PI) / 2); b.gain.value = Math.sin((wet * Math.PI) / 2);
      at.connect(a); a.connect(output);
      at.connect(room); room.connect(b); b.connect(output);
    } else at.connect(output);

    return { input, output, stop: () => { for (const o of running) try { o.stop(); } catch (_) {} } };
  }

  return { build, ROOMS: Object.keys(ROOMS) };
})();
if (typeof window !== 'undefined') window.SoundFx = SoundFx;
