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
    // Steady Rain: drops running down a window
    drops: [
      line('M11 5v7M37 4v9M24 27v8', '#ffffff', 1.8, { opacity: '.75' }),
      fill('M11 11c3 4 4.6 6.4 4.6 8.7a4.6 4.6 0 0 1-9.2 0c0-2.3 1.6-4.7 4.6-8.7zM37 12c3.3 4.4 5 7 5 9.5a5 5 0 0 1-10 0c0-2.5 1.7-5.1 5-9.5zM24 32c2.7 3.6 4 5.6 4 7.7a4 4 0 0 1-8 0c0-2.1 1.3-4.1 4-7.7z', '#2f6fa8'),
      line('M8.6 19.5c0 1.5.8 2.4 2 2.7M34.2 21c0 1.7.9 2.7 2.3 3M22 39.3c0 1.2.7 2 1.7 2.2', '#ffffff', 1.5),
      dot(22, 10, 1.9, '#2f6fa8'), dot(27, 19, 1.5, '#2f6fa8'), dot(9, 35, 2, '#2f6fa8'), dot(38, 36, 2.3, '#2f6fa8'), dot(16, 28, 1.3, '#2f6fa8'), dot(43, 29, 1.2, '#2f6fa8'),
    ],
    // Forest Morning: a bird singing on a branch at sunrise
    songbird: [
      dot(37, 13, 6, '#ffd15c'),
      fill('M0 42c12-5 36-5 48 0v6H0z', '#5fa865'),
      line('M0 36c14 1 28 0 48-5', '#7a4f30', 3.2),
      fill('M41 31c-1-5 2-8 6-8 .5 4.5-1.5 7.5-6 8zM5 36.5c4 .5 6 3.5 5.5 7C6.5 43 4.5 40.5 5 36.5z', '#2f8a52'),
      fill('M22 31 5 37l3.5-9z', '#a83f35'),
      fill('M8 28c4-1 8-4 11-9 2-4 5-6 8.5-6 4 0 6.5 3 6.5 7 0 8-5 13.5-13 13.5C15 33.5 10.5 32 8 28z', '#d95b45'),
      fill('M33.5 22.5C32 29 28 33 21.5 33.5c-1-5 4-11.5 12-11z', '#ffd9b0'),
      fill('M12 28c5-.5 9-3 11.5-7.5 2.5 6-3 11.5-11.5 7.5z', '#8f3029'),
      fill('M33.5 16l6-2-5 5zM33.8 19.5l5.2 1.5-5.5.5z', '#f2a52e'),
      dot(29, 17.5, 1.3, '#2a1a18'),
      line('M20 33.5v2.5M24.5 33v2.5', '#7a4f30', 1.6),
    ],
    // Attic Window: rain on a roof window
    attic: [
      fill('M0 48 24 6l24 42z', '#7a4a35'), line('M0 47 24 6l24 41', '#5a3325', 3.4),
      fill('M15 23h18v18H15z', '#bfe0f2'), line('M15 23h18v18H15zM24 23v18M15 32h18', '#fff6e6', 2.2),
      line('M19 26l-1 3M29 26l-1 3M20 35l-1 3M30 35l-1 3', '#3f7fb0', 1.7), line('M6 6l-2 5M14 3l-2 5M37 5l-2 5M44 12l-2 5', '#ffffff', 2),
    ],
    // Tent in the Rain
    tent: [
      line('M7 5l-2 5M18 3l-2 5M32 3l-2 5M43 6l-2 5M4 18l-2 5M45 19l-2 5', '#ffffff', 2.1),
      fill('M0 40c14-3 34-3 48 0v8H0z', '#3d7a55'), fill('M24 11 4 42h40z', '#f08a3c'), fill('M24 11 14 42h20z', '#ffd27a'), fill('M24 20l-6 22h12z', '#7a3b1c'),
      line('M24 11l-3-4M24 11l3-4', '#7a3b1c', 1.8),
    ],
    // Rainy Drive: a car with its lights on
    raindrive: [
      line('M8 4l-2 5M20 3l-2 5M33 4l-2 5M44 7l-2 5', '#ffffff', 2.1), fill('M0 38h48v10H0z', '#2c3550'), line('M4 43h8M20 43h8M36 43h8', '#f6e7a8', 1.8),
      fill('M5 28c0-3 2-4 5-4l5-8h14l7 8c5 0 8 2 8 6v6H5z', '#e2574c'), fill('M13 24l4-6h5v6zM24 18h4l5 6h-9z', '#cfeaf8'),
      dot(14, 36, 4.2, '#1b2136'), dot(35, 36, 4.2, '#1b2136'), dot(14, 36, 1.6, '#c9d2e6'), dot(35, 36, 1.6, '#c9d2e6'), fill('M43 28l5-2v7l-5-2z', '#ffe58a'),
    ],
    // Porch Downpour: a rocking chair out of the rain
    porch: [
      line('M4 12l-2 6M4 26l-2 6M44 12l-2 6M45 26l-2 6M40 20l-2 6', '#ffffff', 2.1), fill('M0 0h48v7L0 11z', '#7d4b2f'), fill('M8 8h3v32H8zM35 7h3v33h-3z', '#f3e3cd'),
      fill('M0 40h48v8H0z', '#a86b42'), line('M0 44h48', '#7d4b2f', 1.3), line('M18 16l2 14h9M20 30l-3 7M29 30l2 7M18.8 22h8', '#5b2f6b', 2.4), line('M13 37c6 4 15 4 21 0', '#5b2f6b', 2.4),
    ],
    // Under the Umbrella: puddles and boots
    boots: [
      line('M8 3l-2 5M21 2l-2 5M34 3l-2 5M44 8l-2 5M4 16l-2 5', '#ffffff', 2.1), fill('M0 40h48v8H0z', '#6b8fb5'),
      fill('M14 12h8v18c5 0 8 2 8 7v3H14z', '#ffc93c'), fill('M27 9h8v18c5 0 8 2 8 7v3H29c0-4 0-7-2-8z', '#f0a81e'), line('M14 17h8M27 14h8', '#ffffff', 2),
      line('M8 44c4-2 10-2 14 0M27 44c4-2 10-2 14 0', '#ffffff', 1.7),
    ],
    // Summer Storm: heavy cloud over a field
    downpour: [
      fill('M0 39c12-4 36-4 48 0v9H0z', '#c9a63c'), line('M6 45c0-3 1-5 2-7M20 45c0-3 1-5 2-7M34 45c0-3 1-5 2-7M42 45c0-3 1-4 2-6', '#8f6f1d', 1.7),
      fill('M11 22a8 8 0 0 1 0-15.500A11 11 0 0 1 31 4a9.5 9.5 0 0 1 7 18z', '#3e4668'), fill('M11 22a8 8 0 0 1-7-5c9 3 27 2 41-5a9.5 9.5 0 0 1-7 10z', '#2b3150'),
      line('M10 26l-3 9M18 26l-3 9M26 26l-3 9M34 26l-3 9M42 26l-3 8', '#bcd4ff', 2.3),
    ],
    // Snowstorm: flakes blown across a fir
    snowstorm: [
      fill('M0 38c14-5 34-5 48 0v10H0z', '#ffffff'), fill('M24 7l8 11h-4l7 9h-5l8 11H10l8-11h-5l7-9h-4z', '#2c6e66'), fill('M24 7l4 5.5-4-1-4 1zM28 18l3.5 4.5-7.5-2-7.5 2L20 18z', '#ffffff'),
      dot(7, 10, 1.8, '#ffffff'), dot(40, 8, 2, '#ffffff'), dot(5, 25, 1.5, '#ffffff'), dot(43, 24, 1.7, '#ffffff'), dot(14, 17, 1.3, '#ffffff'),
      line('M33 14h11M2 18h9M36 31h9', '#ffffff', 1.9, { opacity: '.8' }),
    ],
    // Winter Window: frost on the glass and a warm mug
    frost: [
      fill('M6 4h36v34H6z', '#a9d4ee'), line('M6 4h36v34H6zM24 4v34M6 21h36', '#ffffff', 2.8), line('M15 8v9M11 10l8 5M19 10l-8 5M34 25v9M30 27l8 5M38 27l-8 5', '#ffffff', 1.6),
      fill('M2 38h44v5H2z', '#8a5a3c'), fill('M12 27h13v11H15c-2 0-3-1-3-3z', '#d9484f'), line('M25 30c5-1 5 6 0 5.500M16 23c-2-2 2-3 0-5M21 23c-2-2 2-3 0-5', '#d9484f', 1.8),
    ],
    // Night Shore: the moon's path on the water
    nightshore: [
      dot(24, 14, 8, '#fff2c4'), dot(27, 12, 1.5, '#ead9a0'), dot(21, 16, 1.1, '#ead9a0'), fill('M0 25h48v23H0z', '#1c3f73'),
      line('M17 28h14M19 32h10M15 36h18M20 40h8', '#fff2c4', 2), line('M2 31c4-2 7-2 10 0M36 34c4-2 7-2 10 0M2 42c4-2 8-2 12 0M34 43c4-2 7-2 10 0', '#6fa4dc', 1.8),
      dot(7, 8, 1, '#ffffff'), dot(41, 7, 1.1, '#ffffff'), dot(38, 18, 0.9, '#ffffff'),
    ],
    // Pebble Cove
    pebbles: [
      fill('M0 0h48v18c-8 5-14-1-22 2S10 24 0 19z', '#4fb3d0'), line('M0 20c9 5 17 1 25-1s15 3 23-1', '#ffffff', 2.6),
      fill('M3 35c0-5 4-8 9-8s9 3 9 7-4 7-9 7-9-2-9-6z', '#7d8597'), fill('M19 42c0-5 5-8 10-8s10 3 10 7-4 6-10 6-10-1-10-5z', '#b9776a'), fill('M27 30c0-4 4-6 8-6s8 2 8 6-3 5-8 5-8-1-8-5z', '#e8dcc6'),
      line('M7 32c2-2 5-2.5 8-1.500M23 39c3-2 6-2 9-1', '#ffffff', 1.4, { opacity: '.7' }), dot(43, 41, 3, '#5f6779'), dot(6, 45, 2.4, '#e8dcc6'),
    ],
    // Gull Bay
    gull: [
      dot(37, 11, 5.5, '#ffd45e'), fill('M0 33c8-4 14-4 20 0s16 4 28-1v16H0z', '#3f9dc4'), line('M2 40c5-3 9-3 14 0s10 3 15 0 9-3 15-1', '#ffffff', 2),
      fill('M24 24C19 14 12 11 3 13c8 2 11 6 13 12 3 6 12 7 17 2l6-2-5-3c-3-2-7-1-10 2z', '#ffffff'), fill('M24 24c0-9 6-15 15-17-4 5-5 10-8 15z', '#c8d6e2'), fill('M38 23.500l5 1.5-5 1z', '#f2952e'), dot(35, 23.6, 0.9, '#22303c'),
    ],
    // Quiet Harbor: a small boat at its mooring
    harbor: [
      fill('M0 33h48v15H0z', '#2f7fa6'), fill('M8 31h32l-5 9H13z', '#e2574c'), fill('M8 31h32l-1 2.500H9.300z', '#ffffff'), fill('M16 20h14v11H16z', '#fff3dc'), fill('M19 23h4v4h-4zM25 23h3v4h-3z', '#3a6a8a'),
      fill('M14 17h18v3.500H14z', '#2c4a63'), line('M35 31V9M35 11l-9 6', '#6a4630', 1.9), fill('M35 9l7 2.5-7 2.500z', '#ffc93c'), line('M2 43c4-2 7-2 10 0M20 45c4-2 7-2 10 0M36 42c4-2 7-2 10 0', '#a9ddf0', 1.8),
    ],
    // Below Deck: a porthole
    porthole: [
      dot(24, 24, 20, '#b98a4a'), dot(24, 24, 15, '#8fd0ea'), fill('M9.5 27c5-3 9-3 14 0s10 3 15 0A15 15 0 0 1 9.5 27z', '#2272a0'), line('M11 32c4-2 8-2 12 0s8 2 13 0', '#c9ecf8', 1.7),
      line('M15 17c2-3 5-5 9-5', '#ffffff', 2), dot(24, 6.5, 1.5, '#6d4d22'), dot(24, 41.5, 1.5, '#6d4d22'), dot(6.5, 24, 1.5, '#6d4d22'), dot(41.5, 24, 1.5, '#6d4d22'),
    ],
    // Underwater: a fish and its bubbles
    underwater: [
      line('M8 48c-3-6 3-9 0-15M15 48c-2-5 2-7 0-11M42 48c3-6-3-9 0-15', '#2f9e7a', 2.8),
      fill('M12 24c5-8 17-9 24 0-7 9-19 8-24 0z', '#ff9b45'), fill('M35 24l9-7v14z', '#f0772b'), line('M22 18.500c2 4 2 7 0 11', '#ffffff', 2.2), dot(17, 22.5, 1.6, '#22303c'),
      dot(9, 15, 2.4, '#ffffff', { opacity: '.85' }), dot(6, 8, 1.6, '#ffffff', { opacity: '.85' }), dot(12, 4, 1.2, '#ffffff', { opacity: '.85' }),
    ],
    // Forest Brook: stepping stones
    brook: [
      fill('M0 0h48v48H0z', '#6fb36a'), fill('M14 0h16c-6 9 8 14 4 24s-10 13-4 24H8c-5-11 5-14 7-24S9 9 14 0z', '#49a9d8'),
      dot(21, 9, 4, '#e6ddcc'), dot(26, 21, 4.5, '#d2c6b2'), dot(19, 32, 4.5, '#e6ddcc'), dot(20, 43, 4, '#d2c6b2'), line('M27 5c1 3 2 5 4 7M14 40c0-3 1-5 2-7', '#ffffff', 1.6),
      dot(41, 12, 4.5, '#2f7d46'), dot(6, 26, 5, '#2f7d46'), dot(41, 37, 5.5, '#2f7d46'), dot(4, 9, 3, '#f7d154'),
    ],
    // Thawing Creek: ice over moving water
    ice: [
      fill('M0 20h48v28H0z', '#2f86b8'), fill('M0 20h17l5 7-9 5H0zM48 18H29l-3 8 11 6 11-2zM4 48l5-9 12-2 6 11zM34 48l3-8 11-2v10z', '#eaf7fd'), line('M20 32c4 3 8 3 13 5M15 35c-3 1-5 1-8 0', '#bfe6f7', 1.8),
      fill('M9 0h4l-2 13zM19 0h5l-2.5 17zM31 0h4l-2 11zM40 0h4l-2 14z', '#ffffff'), dot(21.5, 21, 1.3, '#ffffff'),
    ],
    // Waterfall
    waterfall: [
      fill('M0 8c6-3 11-2 15 0v34H0zM48 8c-6-3-11-2-15 0v34h15z', '#5d6b6a'), fill('M0 8c6-3 11-2 15 0v4c-5-2-10-2-15 1zM48 8c-6-3-11-2-15 0v4c5-2 10-2 15 1z', '#5fae5c'),
      fill('M15 8h18v32H15z', '#56b6e0'), line('M19 10v22M24 9v26M29 10v20', '#ffffff', 2), fill('M0 40h48v8H0z', '#2b86b5'), dot(15, 40, 4, '#ffffff'), dot(22, 41.5, 4.5, '#ffffff'), dot(30, 41, 4.5, '#ffffff'), dot(35, 40, 3.2, '#ffffff'),
    ],
    // Garden Fountain
    fountain: [
      line('M24 22V9M24 10c-3-5-9-3-10 5M24 10c3-5 9-3 10 5M24 13c-2-2-5-1-5 4M24 13c2-2 5-1 5 4', '#ffffff', 2), fill('M13 21h22c-1 5-5 7-11 7s-10-2-11-7z', '#d9d2c4'), fill('M22 27h4v9h-4z', '#b8ae9c'),
      fill('M4 35h40c-1 7-9 10-20 10S5 42 4 35z', '#e9e3d7'), fill('M7 35h34c-3 3-9 4-17 4S10 38 7 35z', '#49a9d8'), dot(5, 29, 3, '#f08bb6'), dot(43, 29, 3, '#f08bb6'), line('M5 32v4M43 32v4', '#2f7d46', 1.7),
    ],
    // Lake Kayak
    kayak: [
      fill('M0 0h48v22H0z', '#ffe0b0', { opacity: '.55' }), fill('M0 22 12 11l9 8 9-10 18 13z', '#5f8f7a'), fill('M0 22h48v26H0z', '#4aa3c7'), fill('M3 32c10 5 32 5 42 0-5 8-13 9-21 9S8 40 3 32z', '#f05a3c'),
      dot(24, 21, 3.2, '#8a5a3c'), fill('M19.5 34c0-6 2-9 4.5-9s4.5 3 4.5 9z', '#ffc93c'), line('M9 20l30 14', '#5a3a26', 2), fill('M5 18l6 .5-3 4zM43 36l-6-.5 3-4z', '#ffffff'),
    ],
    // Dawn Chorus: three birds on a wire
    chorus: [
      dot(24, 27, 11, '#ffcf66'), fill('M0 37c12-6 36-6 48 0v11H0z', '#6aa86b'), line('M0 25c16 5 32 5 48 0', '#4a4258', 1.7),
      fill('M6 25c0-6 3-9 7-9 3 0 5 2 5 5 0 4-3 6-7 6z', '#4f7fc4'), fill('M20 27c0-6 3-9 7-9 3 0 5 2 5 5 0 4-3 6-7 6z', '#e2665a'), fill('M34 25c0-6 3-9 6-9 3 0 5 2 5 5 0 4-3 6-6 6z', '#7a5ab8'),
      fill('M17.5 19l4 1-4 1.500zM31.5 21l4 1-4 1.500zM44.5 19l3.5 1-3.5 1.500z', '#f2952e'), dot(14.5, 19, 0.9, '#ffffff'), dot(28.5, 21, 0.9, '#ffffff'), dot(41.5, 19, 0.9, '#ffffff'), line('M24 10V6M12 13 9 9M36 13l3-4', '#fff3d6', 2),
    ],
    // Old Trees: a wide oak with a swing
    oak: [
      fill('M0 39c14-4 34-4 48 0v9H0z', '#6fb56a'), fill('M20 24h7l2 18H18z', '#7a4a2e'), line('M23 27 12 20M25 27l12-7', '#7a4a2e', 2.8),
      dot(12, 16, 9, '#3f9e5a'), dot(36, 16, 9, '#3f9e5a'), dot(24, 11, 10, '#55b56a'), dot(18, 20, 6, '#55b56a'), dot(31, 20, 6, '#3f9e5a'),
      line('M36 23v13M42 22v14', '#5a3a26', 1.3), fill('M34 35.5h10V38H34z', '#d9534a'), dot(15, 12, 1.7, '#ffd15c'), dot(29, 9, 1.7, '#ffd15c'), dot(36, 14, 1.7, '#ffd15c'),
    ],
    // Rainforest: a toucan among leaves
    toucan: [
      fill('M0 0c12 0 18 6 19 14C9 16 1 11 0 0zM48 0c-12 0-17 5-18 12 9 2 17-2 18-12z', '#2f9e5a'), fill('M0 48c0-10 6-16 14-17 2 9-4 17-14 17zM48 48c0-8-5-13-12-14-2 8 3 14 12 14z', '#1f7a45'),
      line('M4 38c14 3 28 2 42-3', '#6b4326', 2.8), fill('M17 37c-3-9 0-19 8-19 6 0 9 4 8 9-1 7-7 11-16 10z', '#22262f'), fill('M23 21c4-2 8 0 8 4 0 3-3 5-6 4-3 0-4-6-2-8z', '#ffffff'), fill('M30 19c7-3 14 0 14 7-4-3-8-2-13-1z', '#ff9a2e'), fill('M40 21c3 1 4 3 4 5l-3-1.500z', '#22262f'), dot(28, 22.5, 1.3, '#2a78c4'), line('M17 36l-3 9', '#22262f', 3),
    ],
    // Mountain Pines
    pines: [
      fill('M0 30 15 12l9 10 8-8 16 16z', '#8fb2c9'), fill('M15 12l-4 5 4 1 3-2zM32 14l-3 3 3 2 3-2z', '#ffffff'), fill('M0 38c14-4 34-4 48 0v10H0z', '#4d8f63'),
      fill('M11 14l6 9h-3l5 8h-4l5 9H2l5-9H3l5-8H5zM36 11l7 10h-3l6 9h-4l6 10H24l6-10h-4l6-9h-3z', '#1f5f4d'), line('M20 8h9c3 0 3-4 0-4M17 27h8', '#ffffff', 2),
    ],
    // Tall Grass
    grass: [
      dot(12, 12, 6, '#fff0b0'), fill('M0 38c14-4 34-4 48 0v10H0z', '#a88b2e'), line('M6 46C6 32 10 22 20 15M14 46c0-12 4-20 13-27M23 46c0-12 5-22 15-28M31 46c0-10 4-16 12-21M39 46c0-7 3-11 8-14', '#7f9a34', 2.2),
      fill('M18 17c1-5 5-7 9-7-1 5-4 7-9 7zM26 21c1-5 5-7 9-7-1 5-4 7-9 7zM36 20c1-5 5-7 9-7-1 5-4 7-9 7z', '#e8c65a'),
    ],
    // Old House Wind: a weathervane
    vane: [
      fill('M6 48V34l18-13 18 13v14z', '#5a5278'), fill('M2 36 24 19l22 17-3 3-19-14.500L5 39z', '#8c4a4a'), fill('M20 34h8v8h-8z', '#ffd564'), line('M24 34v8M20 38h8', '#5a5278', 1.3),
      line('M24 21V7M14 12h20', '#2e2a40', 2), fill('M34 8l7 4-7 4zM14 9l-6-1 2 4-2 4 6-1z', '#2e2a40'), line('M2 25h8c3 0 3-4 0-4M38 25h7M36 4h8', '#ffffff', 2),
    ],
    // Wind Chimes
    chimes: [
      line('M24 2v6M10 11v5M17 11v5M24 11v5M31 11v5M38 11v5', '#6a4630', 1.5), fill('M6 8h36v4H6z', '#a86b42'), line('M10 17v15M17 17v19M31 17v17M38 17v13', '#f4c95a', 3.6), line('M24 16v20', '#6a4630', 1.5), dot(24, 24, 3.2, '#d9548f'), fill('M20 36h8l-4 9z', '#5fa8d3'), line('M2 22h4M42 38h4M3 40h9', '#ffffff', 2),
    ],
    // Frog Pond
    frog: [
      fill('M0 32h48v16H0z', '#2f6f7a'), fill('M6 38a18 6 0 0 1 36 0 18 6 0 0 1-36 0z', '#58a84f'), fill('M11 33c0-9 5-14 13-14s13 5 13 14c-2 4-24 4-26 0z', '#8fd14f'), dot(17, 18, 4.5, '#8fd14f'), dot(31, 18, 4.5, '#8fd14f'), dot(17, 17.5, 2.6, '#ffffff'), dot(31, 17.5, 2.6, '#ffffff'), dot(17, 17.5, 1.3, '#1b2c1b'), dot(31, 17.5, 1.3, '#1b2c1b'),
      line('M16 27c4 3.5 12 3.5 16 0', '#2f5f24', 1.9), fill('M8 35c2-5 6-6 9-2zM40 35c-2-5-6-6-9-2z', '#6fb53c'), dot(41, 7, 3.5, '#fff0b8'), dot(7, 9, 1, '#ffffff'),
    ],
    // Owl Woods
    owl: [
      dot(38, 9, 5, '#fff0b8'), dot(7, 8, 1, '#ffffff'), dot(13, 15, 0.9, '#ffffff'), line('M0 40c14 2 32 0 48-4', '#4d3020', 3.4), fill('M13 38c-2-16 0-26 11-26s13 10 11 25c-6 3-16 3-22 1z', '#9a6a45'), fill('M13 15l-1-6 7 4zM35 15l1-6-7 4z', '#7a4f30'),
      fill('M18 36c-1-8 1-12 6-12s7 4 6 12z', '#e8cfa8'), dot(19, 20, 4.6, '#ffffff'), dot(29, 20, 4.6, '#ffffff'), dot(19, 20, 2.2, '#2a1c14'), dot(29, 20, 2.2, '#2a1c14'), fill('M22.5 23h3l-1.5 3.500z', '#f2a52e'),
    ],
    // Jungle Night: fireflies and palms
    fireflies: [
      dot(35, 11, 6, '#fff0b8'), fill('M0 40c14-4 34-4 48 0v8H0z', '#123c33'), line('M12 44c0-10 1-16 4-22', '#0f3a30', 3), fill('M16 22C9 17 4 19 1 24c6-1 10-1 15-2zM16 22c0-7-4-11-10-11 2 5 5 8 10 11zM16 22c4-6 10-7 15-3-6 0-10 1-15 3zM16 22c6 0 10 4 11 9-4-4-7-6-11-9z', '#1f7a5a'),
      dot(33, 30, 1.8, '#eaff8a'), dot(41, 26, 1.4, '#eaff8a'), dot(26, 37, 1.5, '#eaff8a'), dot(38, 38, 1.7, '#eaff8a'), dot(6, 34, 1.5, '#eaff8a'), dot(33, 30, 4, '#eaff8a', { opacity: '.25' }), dot(38, 38, 4, '#eaff8a', { opacity: '.25' }),
    ],
    // Wood Stove
    stove: [
      fill('M20 0h7v13h-7z', '#4a4a58'), fill('M7 12h34v28H7z', '#33333f'), fill('M5 10h38v4H5z', '#5a5a6a'), line('M11 40v5M37 40v5', '#33333f', 3.2), fill('M12 18h24v16H12z', '#ff8a3c'),
      fill('M24 19c1 4 5 5 5 10 0 3-2 5-5 5s-5-2-5-5c0-3 2-4 2-6 1 .5 1.5 1 2 2 .8-2 1.2-3.5 1-6z', '#ffe08a'), line('M12 18h24v16H12zM20 18v16M28 18v16', '#1f1f28', 1.7), dot(38.5, 26, 1.4, '#d8a24a'),
    ],
    // Hearth: a brick fireplace
    hearth: [
      fill('M4 8h40v40H4z', '#b5573f'), line('M4 16h40M4 24h7M37 24h7M4 32h7M37 32h7M4 40h7M37 40h7M14 8v8M26 8v8M38 8v8M8 16v8M40 16v8', '#8f3f2c', 1.5), fill('M1 5h46v5H1z', '#6b3a22'), fill('M12 48V28c0-8 24-8 24 0v20z', '#2a1512'),
      fill('M24 26c1.5 5 7 7 7 13 0 4-3 6.5-7 6.500s-7-2.5-7-6.500c0-4 2.5-5 3-8 1.5 1 2 2 2.2 3 1.3-2 2-5 1.8-8z', '#ff8a3c'), fill('M24 36c.8 2 3 3 3 5.500S25.5 45 24 45s-3-1-3-3.5 2.2-3.5 3-5.500z', '#ffe08a'), line('M15 46h18', '#8c5030', 2.8),
    ],
    // Corner Cafe: a cup with latte art
    latte: [
      line('M17 11c-3-3 3-5 0-9M25 11c-3-3 3-5 0-9', '#ffffff', 2.2), fill('M3 39c8 5 32 5 40 0-4 6-10 7-20 7S7 45 3 39z', '#ffffff'), fill('M7 16h32v11c0 9-6 14-16 14S7 36 7 27z', '#3fa08c'), line('M39 19c8-1 8 12-1 12', '#3fa08c', 3.2), fill('M7 16a16 4.5 0 0 1 32 0 16 4.5 0 0 1-32 0z', '#8a5330'), fill('M23 19c-5-1-6-4-3-4 1.5 0 2.5.7 3 1.2.5-.5 1.5-1.2 3-1.2 3 0 2 3-3 4z', '#fff3dc'),
    ],
    // Busy Bistro: a table set for lunch
    bistro: [
      fill('M0 0h48v48H0z', '#d9534a'), fill('M0 0h12v12H0zM24 0h12v12H24zM12 12h12v12H12zM36 12h12v12H36zM0 24h12v12H0zM24 24h12v12H24zM12 36h12v12H12zM36 36h12v12H36z', '#f7ece0'),
      dot(24, 24, 13, '#ffffff'), dot(24, 24, 9, '#e6e9ee'), fill('M17 25c2-6 12-6 14 0-3 4-11 4-14 0z', '#f0b43c'), dot(21, 24, 1.5, '#4d9b4a'), dot(27, 25, 1.5, '#4d9b4a'), line('M5 12v8c0 3 4 3 4 0v-8M7 12v25M42 12c-3 4-3 9 0 12v13', '#5a6472', 1.9),
    ],
    // Village Pub: a hanging sign
    pub: [
      line('M6 4v42M6 8h34', '#3a2a22', 3), line('M15 8v5M35 8v5', '#3a2a22', 1.7), fill('M10 13h30v24c-9 5-21 5-30 0z', '#1f5f4d'), line('M10 13h30v24c-9 5-21 5-30 0z', '#e8c65a', 2), fill('M19 20h10v14H19z', '#f4b43c'), line('M29 23c5-1 5 8 0 7', '#f4b43c', 2.2), dot(21, 19, 2.6, '#ffffff'), dot(24.5, 18, 2.8, '#ffffff'), dot(27.5, 19.5, 2.3, '#ffffff'),
    ],
    // Reading Room: shelves of books
    library: [
      fill('M2 3h44v42H2z', '#7a4a2e'), fill('M5 6h38v16H5zM5 25h38v17H5z', '#4d2d1b'), fill('M7 9h4v13H7zM17 8h4v14h-4zM33 10h4v12h-4zM12 28h4v14h-4zM30 27h5v15h-5z', '#d9534a'), fill('M12 11h4v11h-4zM28 8h4v14h-4zM7 30h4v12H7zM36 29h4v13h-4z', '#4fa3a0'), fill('M22 10h5v12h-5zM38 8h4v14h-4zM17 29h5v13h-5z', '#f0b43c'), fill('M24 42l3-14 3 .7L27 42z', '#e9e3d7'), line('M7 13h4M17 12h4M30 32h5M17 34h5', '#ffffff', 1.3, { opacity: '.75' }),
    ],
    // Old Bookshop: an open book and glasses
    book: [
      fill('M3 14c8-4 15-3 21 2 6-5 13-6 21-2v26c-8-4-15-3-21 2-6-5-13-6-21-2z', '#a8483c'), fill('M6 12c7-3 13-2 18 3v24c-5-5-11-6-18-3zM42 12c-7-3-13-2-18 3v24c5-5 11-6 18-3z', '#fff6e4'), line('M10 17c4-1 7 0 10 2M10 22c4-1 7 0 10 2M10 27c4-1 7 0 10 2M38 17c-4-1-7 0-10 2M38 22c-4-1-7 0-10 2', '#b8a78c', 1.5), fill('M33 10h5v15l-2.5-2.500L33 25z', '#3f7fb0'),
    ],
    // Late Typing: a keyboard under a lamp
    keyboard: [
      fill('M3 24h42l3 20H0z', '#454b66'), fill('M7 27h5v4H6.500zM14 27h5v4h-5zM21 27h6v4h-6zM29 27h5v4h-5zM36 27h5l.5 4H36zM6 33h6v4H5.500zM14 33h5v4h-5zM29 33h5v4h-5zM36 33h6l.5 4H36z', '#eef1fa'), fill('M21 33h6v4h-6z', '#ff9b6a'), fill('M12 39h24v3H12z', '#eef1fa'),
      fill('M14 4h20l5 12H9z', '#ffc93c'), fill('M9 16h30l4 8H5z', '#fff3c4', { opacity: '.55' }), line('M24 0v4', '#454b66', 2.2),
    ],
    // Pencil on Paper
    pencil: [
      fill('M7 6h29v38H7z', '#ffffff'), line('M12 14h18M12 20h14M12 26h9', '#9fb4cc', 1.9), line('M12 34c3-4 5 4 8 0s4 2 6 0', '#454b66', 2), fill('M24 32l2-6L41 9l5 4-15 17z', '#f4b43c'), fill('M41 9l2.5-3 5 4L46 13z', '#f08bb6'), fill('M24 32l2-6 5 4z', '#e8cfa8'), fill('M24 32l.8-2.4 1.8 1.500z', '#2a2a33'),
    ],
    // Grandfather Clock
    clock: [
      fill('M13 1h22l3 6v41H10V7z', '#7a4326'), dot(24, 14, 8.5, '#fff6e4'), line('M24 14V8.500M24 14l4 2.5', '#3a2418', 1.9), dot(24, 14, 1.2, '#3a2418'), fill('M16 26h16v19H16z', '#3a2418'), line('M24 26l4 12', '#e8c65a', 1.8), dot(28.5, 39.5, 3.5, '#f4c95a'), line('M13 1h22', '#a86b42', 2.6),
    ],
    // Open Office: a plant and a desk
    desk: [
      fill('M2 32h44v4H2z', '#a86b42'), line('M7 36v11M41 36v11', '#7d4b2f', 3), fill('M12 12h21v15H12z', '#2f3a55'), fill('M14 14h17v11H14z', '#8fd0ea'), line('M17 18h8M17 21h5', '#ffffff', 1.5), fill('M20 27h5v3h3v2H17v-2h3z', '#5a6780'),
      fill('M36 25h8l-1 7h-6z', '#e2665a'), fill('M40 25c-5-3-6-8-4-12 4 3 5 7 4 12zM40 25c0-6 2-9 6-11 1 5-1 9-6 11z', '#3f9e5a'), fill('M4 26h5v6H4z', '#ffc93c'),
    ],
    // Museum Hall: columns
    museum: [
      fill('M24 3 3 15h42z', '#f3e9d6'), fill('M24 7l-9 5.500h18z', '#c9b48e'), fill('M4 16h40v4H4zM2 40h44v5H2z', '#e2d3b5'), fill('M8 21h6v19H8zM21 21h6v19h-6zM34 21h6v19h-6z', '#fffaf0'), line('M11 22v17M24 22v17M37 22v17', '#d3bf98', 1.5), fill('M0 45h48v3H0z', '#a88f63'),
    ],
    // Night Train
    train: [
      dot(39, 8, 4, '#fff0b8'), fill('M0 38h48v10H0z', '#33405f'), line('M0 41h48M6 41v5M16 41v5M26 41v5M36 41v5M45 41v5', '#a9b4cf', 1.7), fill('M0 15h34c8 0 13 10 13 19 0 3-2 4-4 4H0z', '#3f7fc4'), fill('M0 29h46.500c.3 2 .5 3 .5 5 0 3-2 4-4 4H0z', '#ffffff'), fill('M3 19h7v7H3zM13 19h7v7h-7zM23 19h7v7h-7z', '#ffe08a'), fill('M33 19h3c3 1 5 4 6 7h-9z', '#cfeaf8'), line('M0 33h43', '#e2574c', 2),
    ],
    // Steam Railway
    steamtrain: [
      dot(14, 7, 4, '#ffffff', { opacity: '.9' }), dot(22, 5, 3.2, '#ffffff', { opacity: '.8' }), dot(29, 3.5, 2.3, '#ffffff', { opacity: '.7' }), fill('M9 11h6v9H9z', '#2a2a33'), fill('M6 19h24v13H6z', '#c0392f'), fill('M28 10h15v22H28z', '#8f2a24'), fill('M31 14h9v7h-9z', '#ffe08a'), fill('M26 7h19v4H26z', '#2a2a33'), line('M12 19v13M19 19v13', '#f4c95a', 1.8), fill('M6 32H0l6-6z', '#f4c95a'),
      dot(13, 37, 5.5, '#2a2a33'), dot(25, 37, 5.5, '#2a2a33'), dot(38, 37, 5.5, '#2a2a33'), line('M13 37h25', '#f4c95a', 2), line('M0 44h48', '#6a5a4a', 2.5),
    ],
    // Window Seat: a plane window over clouds
    planewindow: [
      fill('M0 0h48v48H0z', '#e6ebf2'), { tag: 'rect', x: 9, y: 4, width: 30, height: 40, rx: 14, fill: '#b9c4d4' }, { tag: 'rect', x: 12, y: 7, width: 24, height: 34, rx: 11.5, fill: '#5aa9e6' }, dot(29, 15, 3.5, '#fff0b0'), fill('M12 30c3-4 7-4 9-1 3-4 9-4 11 0 2-1 3 0 4 1-1 7-5 11-12 11s-12-4-12-11z', '#ffffff'), fill('M12 25l19-3 3 2-22 5z', '#8fa3bd'),
    ],
    // Night Drive: the road ahead
    road: [
      dot(36, 9, 4, '#fff0b8'), dot(8, 7, 1, '#ffffff'), dot(20, 11, 0.9, '#ffffff'), fill('M0 22 13 13l10 7 9-6 16 8v3H0z', '#3a3f6b'), fill('M0 24h48v24H0z', '#28503f'), fill('M20 24h8l16 24H4z', '#3a3d4d'), line('M24 26v3M24 33v4M24 42v6', '#ffe08a', 2.3), line('M20 24 4 48M28 24l16 24', '#ffffff', 1.5), dot(20.5, 21.5, 1.2, '#ff6b5a'), dot(27.5, 21.5, 1.2, '#ff6b5a'),
    ],
    // Ferry Crossing
    ferry: [
      fill('M0 34h48v14H0z', '#2a7da8'), fill('M3 28h42l-6 11H9z', '#24405f'), fill('M9 20h30v8H9z', '#ffffff'), fill('M14 13h19v7H14z', '#ffffff'), fill('M24 5h7v8h-7z', '#e2574c'), line('M24 8h7', '#ffffff', 2), dot(14, 24, 1.5, '#3f7fb0'), dot(20, 24, 1.5, '#3f7fb0'), dot(26, 24, 1.5, '#3f7fb0'), dot(32, 24, 1.5, '#3f7fb0'), line('M17 16.500h13', '#3f7fb0', 2.2), line('M1 42c4-2 8-2 12 0s8 2 12 0 8-2 12 0 7 1 10 0', '#bfe6f7', 2), dot(36, 5, 2.5, '#ffffff', { opacity: '.8' }),
    ],
    // City Metro: a train coming through the tunnel
    metro: [
      fill('M0 0h48v48H0z', '#4a4f63'), fill('M5 48V20C5 8 14 3 24 3s19 5 19 17v28z', '#1f2230'), fill('M12 40V18c0-6 5-9 12-9s12 3 12 9v22z', '#e8ecf4'), fill('M15 18h18v10H15z', '#5aa9e6'), fill('M19 11.500h10v3.500H19z', '#ffc93c'), line('M12 32h24', '#e2574c', 2.6), dot(17, 36.5, 1.7, '#ffe58a'), dot(31, 36.5, 1.7, '#ffe58a'), line('M16 41 9 48M32 41l7 7', '#a9b4cf', 2.2),
    ],
    // Sunday Park: a bench under a tree
    bench: [
      fill('M0 38c14-4 34-4 48 0v10H0z', '#7cc06a'), fill('M31 22h4v18h-4z', '#7a4a2e'), dot(33, 14, 10, '#3f9e5a'), dot(25, 18, 6, '#4fb069'), dot(41, 19, 5.5, '#4fb069'), line('M5 29h20M5 33h20', '#a8623a', 2.6), line('M8 27v14M22 27v14M4 36.500h22', '#6a3b22', 2.2), dot(9, 9, 4.5, '#ffd15c'),
    ],
    // City Rooftop: a skyline at night
    skyline: [
      dot(38, 9, 4.5, '#fff0b8'), dot(9, 6, 1, '#ffffff'), dot(20, 9, 0.9, '#ffffff'), fill('M1 22h10v26H1zM26 18h9v30h-9zM38 26h10v22H38z', '#39406b'), fill('M10 14h13v34H10zM21 29h9v19h-9z', '#525b94'), line('M16.5 14V7', '#525b94', 2), fill('M13 18h3v3h-3zM18 24h3v3h-3zM13 30h3v3h-3zM18 36h3v3h-3zM29 22h3v3h-3zM29 30h3v3h-3zM4 27h3v3H4zM4 35h3v3H4zM41 31h3v3h-3zM41 39h3v3h-3zM24 34h3v3h-3zM24 41h3v3h-3z', '#ffd564'),
    ],
    // Lantern Street
    lantern: [
      line('M0 6c16 5 32 5 48 0', '#4a2438', 1.8), line('M12 9v4M34 9v4', '#4a2438', 1.8), fill('M4 23c0-14 16-14 16 0s-16 14-16 0zM26 25c0-14 16-14 16 0s-16 14-16 0z', '#ff5a4a'), line('M12 13v20M34 15v20M5 20c4 1.5 10 1.5 14 0M5 27c4-1.5 10-1.5 14 0M27 22c4 1.5 10 1.5 14 0M27 29c4-1.5 10-1.5 14 0', '#ffb08a', 1.4), fill('M9 11.500h6v2.500H9zM9 32h6v2.500H9zM31 13.500h6V16h-6zM31 34h6v2.500h-6z', '#ffd564'), line('M12 35v7M34 37v7', '#ffd564', 2.2),
    ],
    // Street Market
    market: [
      fill('M6 20h36v26H6z', '#fff3dc'), fill('M3 8h42l2 11H1z', '#ffffff'), fill('M3 8h7l-1 11H1zM17 8h7v11h-7zM31 8h7l1 11h-7z', '#e2574c'), dot(5, 19, 4, '#e2574c'), dot(12.5, 19, 4, '#ffffff'), dot(20.5, 19, 4, '#e2574c'), dot(28, 19, 4, '#ffffff'), dot(35.5, 19, 4, '#e2574c'), dot(43, 19, 4, '#ffffff'),
      fill('M4 35h40v12H4z', '#a8623a'), dot(11, 34, 3.5, '#f2952e'), dot(18, 34, 3.5, '#f2952e'), dot(25, 34, 3.5, '#6fb53c'), dot(32, 34, 3.5, '#d9484f'), dot(39, 34, 3.5, '#d9484f'), line('M4 40h40', '#7a4326', 1.5),
    ],
    // Station Hall: a clock and a departures board
    station: [
      fill('M0 48V22C0 8 11 1 24 1s24 7 24 21v26z', '#c9d6e6'), line('M24 2v14M12 5l4 13M36 5l-4 13M2 18c14-5 30-5 44 0', '#8fa3bd', 1.7), fill('M6 24h36v16H6z', '#26304a'), line('M10 29h12M10 34h9', '#ffd564', 2), line('M30 29h8M30 34h8', '#9be08a', 2), dot(24, 16, 5.5, '#ffffff'), line('M24 16v-3.500M24 16h2.5', '#26304a', 1.5), fill('M0 43h48v5H0z', '#7a879c'),
    ],
    // Bedroom Fan
    fan: [
      fill('M16 43h16v4H16z', '#4a5a78'), line('M24 34v10', '#4a5a78', 3.2), dot(24, 20, 17, '#ffffff'), dot(24, 20, 15, '#cfe3f2'), fill('M24 20c-6-3-7-10-2-13 5 2 5 8 2 13zM24 20c6-3 12 0 12 5-5 3-10 0-12-5zM24 20c0 6-5 11-10 8-1-5 4-9 10-8z', '#4f8fc8'), dot(24, 20, 2.6, '#26405f'), line('M24 3v34M7 20h34', '#ffffff', 1, { opacity: '.8' }),
    ],
    // Cool Air
    aircon: [
      { tag: 'rect', x: 3, y: 7, width: 42, height: 17, rx: 4, fill: '#ffffff' }, line('M8 19h32', '#9fb4cc', 2.2), dot(39, 12, 1.5, '#5fcf8a'), line('M8 12h12', '#d5dfea', 2), line('M12 29c-3 4 3 6 0 11M24 29c-3 5 3 7 0 13M36 29c-3 4 3 6 0 11', '#ffffff', 2.5), 
    ],
    // Laundry Day
    washer: [
      { tag: 'rect', x: 6, y: 3, width: 36, height: 43, rx: 4, fill: '#ffffff' }, line('M6 13h36', '#c3cfdd', 1.7), dot(12, 8, 1.9, '#f08bb6'), dot(18, 8, 1.9, '#ffc93c'), line('M28 8h9', '#9fb4cc', 2.2), dot(24, 29, 13, '#9fb4cc'), dot(24, 29, 10, '#cfeaf8'), fill('M14 30c4-3 7 2 10 0s6-3 10-1a10 10 0 0 1-20 1z', '#4aa3d8'), fill('M18 33c2-4 6-3 7 0-1 3-5 4-7 0z', '#e2665a'), dot(28, 24, 1.5, '#ffffff'), dot(21, 25, 1.2, '#ffffff'),
    ],
    // Sleepy Cat
    cat: [
      fill('M2 38c10-4 34-4 44 0v8H2z', '#d9548f'), fill('M7 37c0-12 9-18 20-18 10 0 15 7 15 14 0 5-4 7-9 7H14c-4 0-7-1-7-3z', '#f2a04a'), fill('M8 24l-1-9 7 4c3-1 6-1 8 0l7-4-1 10c1 7-4 11-10 11S7 31 8 24z', '#ffb565'), line('M12.5 26c1 1.5 3 1.5 4 0M20.5 26c1 1.5 3 1.5 4 0', '#5a2f16', 1.6), fill('M17 29h3l-1.5 1.800z', '#d9548f'), line('M31 21v5M36 23v4M42 34c4 2 3 6-3 6H26', '#c9742a', 2.2), line('M35 12h4l-4 5h4M42 5h3l-3 4h3', '#ffffff', 1.7),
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
