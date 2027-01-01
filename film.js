/* film.js: the short film under the homepage opening.
   Plays muted while it is on screen, pauses when it is not, and loops without a visible cut
   (the last frames of the file open into the first one). People who ask for less motion or
   less data get the still picture and a play button. */
(() => {
  'use strict';
  const root = document.querySelector('[data-film]');
  if (!root) return;
  const video = root.querySelector('video');
  const glow = root.querySelector('.fm-glow');
  const playBtn = root.querySelector('.fm-play');
  const soundBtn = root.querySelector('.fm-sound');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || !!(navigator.connection && navigator.connection.saveData);
  let wanted = !calm;      // what the visitor wants; being off screen does not change it
  let visible = false;
  let glowTimer = 0;

  video.controls = false;
  video.muted = true;
  root.classList.add('is-ready');
  const wide = root.clientWidth * Math.min(window.devicePixelRatio || 1, 2) > 1300;
  if (wide) video.src = video.dataset.wide;

  const ctx = glow.getContext('2d');
  const paint = () => { if (video.readyState > 1) ctx.drawImage(video, 0, 0, glow.width, glow.height); };

  function sync() {
    const go = wanted && visible;
    if (go && video.paused) {
      const p = video.play();
      if (p) p.catch((e) => { if (e.name === 'NotAllowedError') { wanted = false; label(); } });
    } else if (!go && !video.paused) video.pause();
    label();
  }
  function label() {
    root.classList.toggle('is-paused', !wanted);
    playBtn.setAttribute('aria-label', wanted ? 'Pause the film' : 'Play the film');
    soundBtn.setAttribute('aria-pressed', String(!video.muted));
  }
  const toggle = () => { wanted = !wanted; sync(); };

  playBtn.addEventListener('click', toggle);
  video.addEventListener('click', toggle);
  soundBtn.addEventListener('click', () => {
    video.muted = !video.muted;
    if (!video.muted) wanted = true;
    sync();
  });
  video.addEventListener('play', () => { clearInterval(glowTimer); glowTimer = setInterval(paint, 120); });
  video.addEventListener('pause', () => clearInterval(glowTimer));

  if (!('IntersectionObserver' in window)) { visible = true; sync(); return; }
  // Start loading a little before it is needed, so it is already moving when people reach it.
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    if (calm) return;
    const load = () => { video.preload = 'auto'; };
    if (document.readyState === 'complete') load(); else window.addEventListener('load', load, { once: true });
  }, { rootMargin: '500px 0px' });
  near.observe(root);
  new IntersectionObserver(([e]) => { visible = e.intersectionRatio >= 0.3; sync(); }, { threshold: [0, 0.3] }).observe(video);
  label();
})();
