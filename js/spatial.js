/* ═══════════════════════════════════════════════════════════════════════
   spatial.js — where a sound sits around the listener

   A place is [x, y, turning]: the listener is at [0, 0], x runs to the right, y to the front,
   and the edge of the stage is 1 away. `turning` is 1 when the sound slowly circles you.
   Inside ZONE a sound is "at You": it plays exactly as it was recorded, untouched.
   Outside it, its left and right channels become two points in the room, close together when
   far away and wide when near, heard through the browser's head model (an HRTF PannerNode).
   What is behind you also loses some brightness, as real sounds do, and distance softens.
   A binaural beat only exists while each ear keeps its own tone, so it never goes through the
   head model: its place changes how loud each ear and the whole is.

   js/audio.js puts one node({ctx, beat, mono}) after each layer of a custom tune.
   ═══════════════════════════════════════════════════════════════════════ */
const Spatial = (() => {
  'use strict';

  const ZONE = 0.3;                // this close to the middle is "at You"
  const TURN_SEC = 90;             // one slow circle
  const FAR_DB = -13;              // at the edge, against right beside you
  const WET_DB = -2.5;               // levels the head model with the untouched sound (measured)
  const GLIDE = 0.035;             // time constant of every change: no clicks while dragging
  const CENTRE = [0, 0, 0];

  const num = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0);
  const db = (v) => Math.pow(10, v / 20);

  // Any stored or dragged value as a clean place: inside the stage, and exactly the centre when at You.
  function clean(p) {
    if (!Array.isArray(p)) return CENTRE.slice();
    let x = num(p[0]), y = num(p[1]);
    const r = Math.hypot(x, y);
    if (r < ZONE - 0.005) return CENTRE.slice();
    if (r > 1) { x /= r; y /= r; }
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000, p[2] ? 1 : 0];
  }
  const isCentre = (p) => !p || Math.hypot(p[0], p[1]) < ZONE - 0.005;   // the slack is for rounding
  // 0 right beside you … 1 at the edge.
  const distance = (p) => Math.min(1, Math.max(0, (Math.hypot(p[0], p[1]) - ZONE) / (1 - ZONE)));
  const loudness = (p) => (isCentre(p) ? 1 : db(FAR_DB * distance(p)));
  // Where a circling sound is `sec` seconds after it was at `p` (clockwise, seen from above).
  function turned(p, sec) {
    const a = (sec / TURN_SEC) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return [p[0] * c + p[1] * s, p[1] * c - p[0] * s, p[2]];
  }

  function node({ ctx, beat, mono }) {
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const input = gain(1), output = gain(1);
    output.channelCount = 2; output.channelCountMode = 'explicit';   // always stereo: a switch from mono would click in the equaliser
    const to = (param, v, now) => {
      if (now) { param.value = v; return; }
      const t = ctx.currentTime;
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
      else { const cur = param.value; param.cancelScheduledValues(t); param.setValueAtTime(cur, t); }
      param.setTargetAtTime(v, t, GLIDE);
    };

    if (beat) {
      const split = ctx.createChannelSplitter(2), join = ctx.createChannelMerger(2);
      const left = gain(1), right = gain(1);
      input.connect(split);
      split.connect(left, 0); split.connect(right, 1);
      left.connect(join, 0, 0); right.connect(join, 0, 1);
      join.connect(output);
      return {
        input, output,
        set(p, now) {
          const at = isCentre(p) ? CENTRE : p;
          const side = at === CENTRE ? 0 : at[0] / Math.hypot(at[0], at[1]);
          // The far ear is at most 9 dB down, so both tones stay clearly there.
          to(left.gain, loudness(at) * db(side > 0 ? -9 * side : 0), now);
          to(right.gain, loudness(at) * db(side < 0 ? 9 * side : 0), now);
        },
        dispose() { try { input.disconnect(); output.disconnect(); } catch (_) {} },
      };
    }

    const dry = gain(1);
    input.connect(dry);
    dry.connect(output);
    let room = null;               // the head model, built the first time the sound leaves the middle
    let off = 0;

    function point() {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'linear';
      p.rolloffFactor = 0;         // distance is ours to set
      return p;
    }
    // Set at once: the head model blends from one direction to the next by itself.
    function aim(p, x, y) {
      if (p.positionX) { p.positionX.value = x; p.positionZ.value = -y; } else p.setPosition(x, 0, -y);
    }
    function build() {
      const wet = gain(0), back = ctx.createBiquadFilter(), air = ctx.createBiquadFilter();
      back.type = 'highshelf'; back.frequency.value = 3500; back.gain.value = 0;
      air.type = 'lowpass'; air.frequency.value = 18000; air.Q.value = 0;
      back.connect(air);
      const points = [];
      if (mono) {
        const sum = gain(1);
        sum.channelCount = 1; sum.channelCountMode = 'explicit';
        air.connect(sum);
        points.push(point());
        sum.connect(points[0]);
      } else {
        const two = gain(1);
        two.channelCount = 2; two.channelCountMode = 'explicit';
        const split = ctx.createChannelSplitter(2);
        air.connect(two); two.connect(split);
        points.push(point(), point());
        split.connect(points[0], 0); split.connect(points[1], 1);
      }
      for (const p of points) p.connect(wet);
      wet.connect(output);
      return { in: back, wet, back, air, points, on: false };
    }

    return {
      input, output,
      set(p, now) {
        const mid = isCentre(p);
        if (mid && !room) return;
        const fresh = !room;
        if (fresh) room = build();
        clearTimeout(off); off = 0;
        if (mid) {
          to(dry.gain, 1, now); to(room.wet.gain, 0, now);
          // The head model costs work even when silent: unplug it once it has faded.
          off = setTimeout(() => { off = 0; try { input.disconnect(room.in); } catch (_) {} room.on = false; }, 400);
          return;
        }
        const jump = now || !room.on;           // it was silent until now, so it can start in the right place
        if (!room.on) { input.connect(room.in); room.on = true; }
        const d = distance(p), angle = Math.atan2(p[0], p[1]);
        const behind = Math.max(0, -Math.cos(angle));
        const spread = room.points.length > 1 ? (55 - 40 * d) * Math.PI / 180 : 0;
        room.points.forEach((n, i) => {
          const a = room.points.length > 1 ? angle + (i ? spread : -spread) : angle;
          aim(n, Math.sin(a), Math.cos(a));
        });
        to(room.back.gain, -7 * behind, jump);
        to(room.air.frequency, 18000 * Math.pow(5500 / 18000, d), jump);
        to(dry.gain, 0, now);
        to(room.wet.gain, loudness(p) * db(WET_DB), now);
      },
      dispose() { clearTimeout(off); try { input.disconnect(); output.disconnect(); } catch (_) {} },
    };
  }

  return { ZONE, TURN_SEC, CENTRE, clean, isCentre, distance, loudness, turned, node };
})();
if (typeof window !== 'undefined') window.Spatial = Spatial;
