#!/usr/bin/env node
/* Match the loudness of the soundscape presets.

     node scripts/level_presets.js [id ...]

   Plays every preset of assets/music/music.json through js/sound-fx.js in a headless browser, compares it
   with the recording itself (K-weighted, as in ITU-R BS.1770) and writes the difference to its `trim`.
   Needs Playwright with Chromium. Without ids it does only presets that have no trim yet. */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'assets/music/music.json');
const ids = process.argv.slice(2);
const doc = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const todo = doc.tunes.filter((t) => t.presets && (ids.length ? ids.includes(t.id) : t.presets.some((p) => !('trim' in p.fx))));

async function measure({ src, presets }) {
  const SEC = 20, RATE = 48000;
  const data = await (await fetch(src)).arrayBuffer();
  const buf = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(data);
  const run = async (fx) => {
    const ctx = new OfflineAudioContext(2, SEC * RATE, RATE);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const f = SoundFx.build(ctx, fx);
    const k = ctx.createBiquadFilter(), h = ctx.createBiquadFilter();
    k.type = 'highshelf'; k.frequency.value = 1500; k.gain.value = 4;
    h.type = 'highpass'; h.frequency.value = 38; h.Q.value = -6;
    s.connect(f.input);
    f.output.connect(k); k.connect(h); h.connect(ctx.destination);
    s.start(0, 5);
    const out = await ctx.startRendering();
    let sum = 0, peak = 0;
    for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = RATE; i < d.length; i++) { sum += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); } }
    return { db: 10 * Math.log10(sum / (SEC - 1) / RATE), peak: 20 * Math.log10(peak) };
  };
  const plain = await run(null);
  const out = [];
  for (const p of presets) {
    const { trim, ...fx } = p.fx;
    const m = await run(fx);
    out.push({ id: p.id, off: plain.db - m.db, peak: m.peak });
  }
  return out;
}

(async () => {
  const server = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end('<script src="/js/sound-fx.js"></script>'); return; }
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; }
    fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const browser = await chromium.launch();
  const queue = todo.slice();
  await Promise.all([0, 1, 2, 3].map(async () => {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    for (let t = queue.shift(); t; t = queue.shift()) {
      const res = await page.evaluate(measure, { src: `/assets/music/${t.file}`, presets: t.presets });
      for (const r of res) {
        // Rare peaks may pass full scale by 6 dB: the player's default volume takes that off, and its limiter the rest.
        const trim = Math.min(r.off, 18, 6 - r.peak - t.gainDb);
        t.presets.find((p) => p.id === r.id).fx.trim = Math.round(trim * 10) / 10;
        if (Math.abs(trim - r.off) > 0.1 || trim > 14) console.log(t.id, r.id, `needs ${r.off.toFixed(1)} dB, gets ${trim.toFixed(1)}`);
      }
    }
  }));
  await browser.close();
  server.close();
  fs.writeFileSync(FILE, `${JSON.stringify(doc, null, 1)}\n`);
  console.log(todo.length, 'soundscapes levelled');
})();
