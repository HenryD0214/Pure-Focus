/* ═══════════════════════════════════════════════════════════════════════
   sound-fx.js — the presets of a soundscape: "Behind the glass", "Reading nook"…

   A preset is a short recipe in assets/music/music.json (a tune's `presets`), made and
   loudness-matched by scripts/soundscape_presets.py. This file turns one into Web Audio
   nodes; js/audio.js puts them straight after the recording, before anything else.

     hp, lp    cut below / above this many Hz (24 dB per octave)
     eq        [[type, Hz, dB, Q], …] with a BiquadFilterNode type
     room, wet the space it is heard in, and how much of it (0…1)
     width     stereo width: 0 is mono, 1 leaves it alone
     amount    how much of hp and eq to apply, 0…1 (1 when left out)
     trim      dB, so that every preset is as loud as the recording itself
   ═══════════════════════════════════════════════════════════════════════ */
const SoundFx = (() => {
  'use strict';

  // seconds of tail, how dark it is (Hz), seconds it takes to build up
  const ROOMS = {
    room: [0.5, 2600, 0.008],
    wood: [0.8, 2000, 0.012],
    hall: [1.9, 2200, 0.025],
    cave: [2.6, 1500, 0.035],
  };
  const impulses = new WeakMap();     // ctx → {room: AudioBuffer}

  /* A smooth, dark tail from a fixed seed, so that a room always sounds the same. It swells in and has no
     deep bass: a tail that starts at once sounds like a splash behind every click, and bass makes it boom. */
  function impulse(ctx, name) {
    let made = impulses.get(ctx);
    if (!made) impulses.set(ctx, (made = {}));
    if (made[name]) return made[name];
    const [sec, damp, rise] = ROOMS[name];
    const rate = ctx.sampleRate, n = Math.ceil(sec * rate);
    const buf = ctx.createBuffer(2, n, rate);
    let seed = 20261231;
    const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 2147483648 - 1; };
    const low = 1 - Math.exp((-2 * Math.PI * 180) / rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let y = 0, z = 0, bass = 0, sum = 0;
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        const a = 1 - Math.exp(-2 * Math.PI * damp * Math.exp((-1.2 * t) / sec) / rate);
        y += a * (rnd() - y);
        z += a * (y - z);
        bass += low * (z - bass);
        d[i] = (z - bass) * (1 - Math.exp(-t / rise)) * Math.exp((-6.9 * t) / sec);
        sum += d[i] * d[i];
      }
      const k = 1 / Math.sqrt(sum || 1);
      for (let i = 0; i < n; i++) d[i] *= k;
    }
    return (made[name] = buf);
  }

  const lin = (db) => Math.pow(10, db / 20);

  /* The nodes of a recipe: feed `input`, listen to `output`. No recipe, no change.
     stop() is there for recipes that run by themselves; none does now. */
  function build(ctx, fx) {
    const f = fx || {};
    const k = Number.isFinite(f.amount) ? f.amount : 1;
    const input = ctx.createGain();
    const output = ctx.createGain();
    let at = input;
    const add = (node) => { at.connect(node); at = node; return node; };
    const filter = (type, hz, db, q) => {
      const n = ctx.createBiquadFilter();
      n.type = type; n.frequency.value = Math.min(hz, ctx.sampleRate * 0.45); n.gain.value = db || 0; n.Q.value = q;
      return add(n);
    };
    // Two of these make a Butterworth slope. The Q of a pass filter is in dB.
    if (f.hp) { filter('highpass', f.hp * k, 0, -5.3); filter('highpass', f.hp * k, 0, 2.3); }
    if (f.lp) { filter('lowpass', f.lp, 0, -5.3); filter('lowpass', f.lp, 0, 2.3); }
    for (const [type, hz, db, q] of f.eq || []) filter(type, hz, db * k, q || 0.7);

    if (Number.isFinite(f.width) && f.width !== 1) {
      const split = add(ctx.createChannelSplitter(2)), merge = ctx.createChannelMerger(2);
      for (const from of [0, 1]) for (const to of [0, 1]) {
        const g = ctx.createGain();
        g.gain.value = from === to ? (1 + f.width) / 2 : (1 - f.width) / 2;
        split.connect(g, from); g.connect(merge, 0, to);
      }
      at = merge;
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

    return { input, output, stop() {} };
  }

  return { build, ROOMS: Object.keys(ROOMS) };
})();
if (typeof window !== 'undefined') window.SoundFx = SoundFx;
