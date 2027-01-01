/* js/pro-config.js — Pro feature list + free limits + prices (Step 3) */
const ProConfig = (() => {
  const PRICES = { monthly: 6.49, yearly: 64.99 };
  const MONTHLY_COUNT = 12;
  const yearlySaved = +(MONTHLY_COUNT * PRICES.monthly - PRICES.yearly).toFixed(2);
  const yearlyPct = Math.round((yearlySaved / (MONTHLY_COUNT * PRICES.monthly)) * 100);
  const FEATURES = [
    { key: 'music_library', title: 'Unlimited Music Library', desc: 'Dive into our complete, restriction-free music library.' },
    { key: 'custom_focus', title: 'Custom Focus and 3D Spatial Mixer', desc: 'Mix your own focus sounds and place each one around you.' },
    { key: 'soundscape_presets', title: 'Soundscape Presets', desc: 'Hear steady rain from behind the glass or under a covered terrace.' },
    { key: 'blocker_passes', title: 'More Site Blocker Passes', desc: 'Set up to 5 passes per session for blocked sites, instead of 1.' },
    { key: 'insights', title: 'Extensive Focus Data and Insights', desc: 'Track your productivity with advanced focus data.' },
    { key: 'focus_fingerprint', title: 'Focus Fingerprint', desc: 'Discover your unique, personalized concentration style.' },
    { key: 'themes', title: 'Exclusive Themes and Customizability', desc: 'Fully customize your workspace with exclusive designs.' }
  ];
  const FREE = {
    musicTracks: 6,
    freeThemes: ['ember'],
    insightCards: [],
    notes: [
      'Music: 6 free tracks across genres (Lo-Fi, Jazz, Ambient, Piano, Nature).',
      'Sounds: every beat, pulse and soundscape. Custom focus beats, the spatial mixer and soundscape presets are Focus Pro.',
      'Site blocking: 1 pass per session. Up to 5 is Focus Pro.',
      'Themes: Ember only. Every other theme — light or dark — is Focus Pro.',
      'Insights: the Insights tab, its cards and the Focus Fingerprint are Focus Pro.',
      'Reports: the Breakdown tab is Focus Pro.',
      'Unlimited music, all themes, Insights, the Fingerprint and Breakdown require Focus Pro.'
    ],
    freeLimitsText: [
      'Music: 6 tracks free. The full library is Focus Pro.',
      'Custom focus, spatial mixer and soundscape presets: Focus Pro.',
      'Site blocking: 1 pass per session. Up to 5 is Focus Pro.',
      'Insights & Breakdown: Focus Pro.',
      'Focus Fingerprint: Focus Pro.',
      'Themes: Ember is free. All other themes are Focus Pro.'
    ]
  };
  return { FEATURES, FREE, PRICES: { ...PRICES, yearlySaved, yearlyPct } };
})();
