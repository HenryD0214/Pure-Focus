/* ═══════════════════════════════════════════════════════════════════════
   tune-art.js — little pictures for the Soundscapes

   One flat scene per soundscape, drawn to fill its tile. The name is the tune's `icon`
   in assets/music/music.json and the sky behind it is the tune's `bg`. The Tune Library
   (js/tunes.js) and every player tile (js/player.js) draw from here; a name that isn't
   here is a plain line icon, which those files draw themselves.
   ═══════════════════════════════════════════════════════════════════════ */
const TuneArt = (() => {
  'use strict';

  const fill = (d, color, extra) => ({ d, fill: color, ...extra });
  const line = (d, color, width, extra) => ({ d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra });
  const dot = (cx, cy, r, color, extra) => ({ tag: 'circle', cx, cy, r, fill: color, ...extra });

  // 48 × 48, no gradients or ids, so a scene can appear any number of times on a page.
  const SCENES = {
    // Clear Air: a paper plane riding the breeze
    breeze: [
      line('M4 16h11c4 0 4-6 .5-6-2 0-2.8 1.4-2.6 2.8M3 35h16c4.4 0 4.4 6.4.4 6.4-2 0-3-1.4-2.8-3M31 41h12', '#ffffff', 2.4),
      fill('M43 9 14 23.5l9 3.6z', '#5b74a8'),
      fill('M43 9 23 27.1l1.6 9.4 4.4-6.9z', '#34496f'),
      fill('M43 9 29 29.6l7.4 3.2z', '#7d95c6'),
    ],
    // Soft Rain: an umbrella in a shower
    rain: [
      line('M8 7l-2 5M17 4l-2 5M30 4l-2 5M41 7l-2 5M5 20l-2 5M45 21l-2 5M7 34l-2 5M43 35l-2 5', '#ffffff', 2.2),
      line('M24 12v25.5c0 5-7 5-7 .4', '#7a2f55', 2.6),
      fill('M8 27C8 17 15 11.5 24 11.5S40 17 40 27c-1.8-2.4-6.6-2.4-8 0-1.8-2.6-6-3-8-3s-6.2.4-8 3c-1.4-2.4-6.2-2.4-8 0z', '#d9548f'),
      fill('M24 11.5c-5 3-8 8.5-8 15.5 1.8-2.6 6-3 8-3s6.2.4 8 3c0-7-3-12.5-8-15.5z', '#f08bb6'),
    ],
    // Bright Mist: the sun coming up through bands of mist
    mist: [
      line('M24 5v4M10.5 10.5l2.8 2.8M37.5 10.5l-2.8 2.8M5 24h4M39 24h4', '#ffb938', 2.6),
      dot(24, 24, 10, '#ffd15c'),
      fill('M0 48V36L11 25l8 8 7-6 22 14v7z', '#5f9fdc'),
      line('M4 28h22M31 28h9M9 34h32M3 40h20M29 40h15', '#ffffff', 3, { opacity: '.92' }),
    ],
    // Cozy Cabin: a lit window and chimney smoke
    cabin: [
      line('M34 13c-3-3 3-5 0-9', '#ffffff', 2.6),
      fill('M31 14h6v10h-6z', '#7a4326'),
      fill('M0 41c12-4 36-4 48 0v7H0z', '#8f5a35'),
      fill('M10 24h28v18H10z', '#a8623a'),
      line('M10 30h28M10 36h28', '#8a4c2a', 1.4),
      fill('M24 10 5 26.5h38z', '#5c3019'),
      fill('M14 28h9v8h-9z', '#ffd564'),
      line('M18.5 28v8M14 32h9', '#8a4c2a', 1.3),
      fill('M28 29h7v13h-7z', '#5c3019'),
      dot(33.2, 36, 0.9, '#ffd564'),
    ],
    // Ocean Tide: one curling wave at sunset
    tide: [
      dot(35, 13, 6.5, '#fff3d6'),
      fill('M0 34C5 17 17 8.5 27 13c7 3.2 7.5 11 2 12.5 1.5-4.5-3-7-6.5-4.5C17 25 19 33 28 35c8 1.6 14-1 20-4v17H0z', '#1669a3'),
      line('M3 30C8 17.5 18 11 26 14.5c5 2.2 6 6.5 4 9', '#ffffff', 2.4),
      fill('M0 41c5-3.5 9-3.5 14 0s9 3.5 14 0 9-3.5 20-1v8H0z', '#0f4f80'),
      line('M3 40.5c4-2.5 7-2 11 .5s9 3 14 0 9-3 17-1.5', '#a9e0f5', 1.8),
    ],
    // Campfire Glow: flames, logs and rising sparks
    campfire: [
      dot(24, 29, 17, '#ff9a4a', { opacity: '.22' }),
      dot(11, 14, 1.2, '#ffd27a'), dot(36, 9, 1.3, '#ffd27a'), dot(39, 19, 1, '#ffb45c'), dot(15, 6, 0.9, '#ffb45c'),
      fill('M24 6c2 7 11 11 11 21.5C35 34 30 38 24 38s-11-4-11-10.5c0-5 3-7.5 4-11.5 2 1 3 3 3.2 5C23 17.5 25 12 24 6z', '#ff7a33'),
      fill('M24.5 18c1 5 6 6.5 6 12 0 4.5-3 7.5-6.5 7.5S17.5 34.5 17.5 31c0-3 2-4.5 2.6-7 1.3.8 2 2 2.2 3 1.7-2 2.5-5 2.2-9z', '#ffc24d'),
      fill('M24 28c.6 2.5 3 3.5 3 6 0 2-1.3 3.5-3 3.5s-3-1.5-3-3.5c0-2.5 2.4-3.5 3-6z', '#fff2c2'),
      line('M11 43l26-6.5', '#6b3a22', 4.6),
      line('M37 43l-26-6.5', '#8c5030', 4.6),
    ],
    // Mountain Stream: water winding down from the peaks
    stream: [
      fill('M-2 28 13 8l9 12 7-9 21 18v4H-2z', '#5b8f96'),
      fill('M13 8l-6 8 3.5 1.5L13 15l2.5 3 3.4-2.2zM29 11l-4.3 5.5 3.3 1 1.5-1.5 2.5 2 3-1z', '#ffffff'),
      fill('M0 27c14-3 34-3 48 0v21H0z', '#4fa36c'),
      fill('M23 26c6 2-6 4-4 7.5C21 37 32 38 28 48H9c1-7 8-8.5 6-12.5S15 28 23 26z', '#39a7e0'),
      line('M19 32.5c.5 3.5 6 4.5 5.5 9M15.5 44c.5-2 2.5-3 3-4.5', '#ffffff', 1.7, { opacity: '.9' }),
      fill('M37 25l4.5 9h-9zM37 30l5.5 9h-11zM7 27l3.5 8H3.5z', '#1f6b4a'),
    ],
    // Distant Thunder: a bolt far behind the rain
    thunder: [
      line('M9 33l-3 8M17 35l-3 8M35 35l-3 8M43 33l-3 8', '#a9c4ff', 2.3),
      fill('M27 24h-7l-4.5 11h6L18 45l13-14h-7z', '#ffd84d'),
      fill('M12 29a8.5 8.5 0 0 1-1-16.9A11.5 11.5 0 0 1 32.5 9 9.5 9.5 0 0 1 38 28.9z', '#cfd7f2'),
      fill('M12 29a8.5 8.5 0 0 1-8.3-6.5c9 3.5 28 1.8 43.2-6.5A9.5 9.5 0 0 1 38 28.9z', '#9fabd8'),
    ],
    // Cricket Night: a cricket singing under the moon
    crickets: [
      fill('M38 5a8 8 0 1 0 6 12.5A9 9 0 0 1 38 5z', '#fff0b8'),
      dot(8, 9, 1.1, '#ffffff'), dot(19, 5, 0.9, '#ffffff'), dot(24, 13, 0.8, '#ffffff'),
      fill('M0 41c12-4 36-4 48 0v7H0z', '#1d4536'),
      line('M4 43c0-6-1-9-3-12M8 43c0-8 1-12 4-16M44 43c0-6 1-8 3-11', '#6fbf5a', 2),
      line('M20 33l-7-9-3 15M27 35l-2 6M33 35l2 6', '#b9e36c', 2.2),
      fill('M12 33.5C16 28 27 27 34 29c4 1.2 5 6 1 7.5-7 2-18 1.5-23-3z', '#9bd353'),
      fill('M13 33C18 28.5 25 28 30 29c-3 4-10 5.5-17 4z', '#d8f59a'),
      dot(36, 32, 1.3, '#17342a'),
      line('M37 29c1-5 4-7 8-7M36 28.5c0-5 1-8 4-10', '#b9e36c', 1.5),
    ],
    // Night Train: a sleeper train with its lights on
    train: [
      dot(39, 9, 4.5, '#fff0c4'),
      dot(8, 8, 1, '#ffffff'), dot(20, 5, 0.9, '#ffffff'), dot(28, 11, 0.8, '#ffffff'),
      fill('M0 30 10 18l9 9 8-7 21 13v6H0z', '#3a2f63'),
      fill('M0 22h29c8 0 14 6 15 13 .2 1.7-1 3-2.7 3H0z', '#e8674f'),
      fill('M0 33h43.6l.4 2c.2 1.7-1 3-2.7 3H0z', '#b8433b'),
      fill('M3 25.5h6.5v5H3zM13 25.5h6.5v5H13zM23 25.5h5.5c4 0 7 2 9 5H23z', '#ffe08a'),
      fill('M41 34.5l7-2v6z', '#ffe9a8', { opacity: '.85' }),
      dot(9, 39.5, 2.8, '#1b1838'), dot(18, 39.5, 2.8, '#1b1838'), dot(33, 39.5, 2.8, '#1b1838'),
      line('M0 44h48', '#c9b8f0', 2),
    ],
    // Whispering Pines: trees leaning into the wind
    pines: [
      dot(10, 11, 4.5, '#fff6dc'),
      fill('M0 40c14-5 34-5 48-1v9H0z', '#6fa57c'),
      fill('M36 14l7 11h-3.5l6 9h-19l6-9H29z', '#4f9170'),
      line('M36 33v8', '#5a3f2a', 2.6),
      fill('M20 8l8 12h-4l7 10h-4.5l6.5 10H7l6.5-10H9l7-10h-4z', '#1f6b4a'),
      fill('M20 8l8 12h-4l7 10h-4.5l6.5 10H20z', '#2d8259'),
      line('M20 40v5', '#5a3f2a', 3),
      line('M25 9h11c3.5 0 3.5-4.8.5-4.8M2 24h8M30 45h12', '#ffffff', 2.2),
    ],
    // Starship Hum: a small ship cruising past a ringed planet
    starship: [
      dot(6, 22, 1, '#ffffff'), dot(28, 6, 1.1, '#ffffff'), dot(42, 32, 1, '#ffffff'), dot(27, 43, 0.9, '#ffffff'), dot(43, 21, 0.8, '#ffffff'),
      dot(11, 11, 5.5, '#ff9f7a'),
      line('M2.5 15c3 1.5 15.5-3.5 17-8', '#ffd9a8', 1.9),
      fill('M14 31 3 45l15-9z', '#ffb03a'),
      fill('M15.5 32.5 9 41l9-5z', '#fff0b0'),
      fill('M17 22l-10 3 6 5zM26 31l-3 10-5-6z', '#6f5be0'),
      fill('M36 12.5c.5 9-6 18-15.5 23L12.5 27.5C17.5 18 27 12 36 12.5z', '#eef0ff'),
      fill('M36 12.5c.5 9-6 18-15.5 23l-4-4z', '#b9b8ea'),
      dot(26.5, 22, 3.6, '#5a48c8'), dot(26.5, 22, 2.1, '#7fe3ff'),
    ],
  };

  function draw(name) {
    const shapes = Object.prototype.hasOwnProperty.call(SCENES, name) ? SCENES[name] : null;
    if (!shapes) return null;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 48 48');
    svg.setAttribute('class', 'pf-tune-scene');
    svg.setAttribute('aria-hidden', 'true');
    for (const { tag, ...attrs } of shapes) {
      const n = document.createElementNS(NS, tag || 'path');
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      svg.appendChild(n);
    }
    return svg;
  }

  return { draw };
})();
window.TuneArt = TuneArt;
