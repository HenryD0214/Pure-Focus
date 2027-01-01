const AuthGate = (() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const gate = $('auth-gate');
  if (!gate) return {};

  const els = {
    checking: $('auth-checking'),
    checkingText: $('auth-checking-text'),
    retry: $('auth-retry'),
    ready: $('auth-ready'),
    eyebrow: $('auth-eyebrow'),
    title: $('auth-title'),
    lead: $('auth-lead'),
    google: $('auth-google'),
    form: $('auth-form'),
    email: $('auth-email'),
    name: $('auth-name'),
    nameField: $('auth-name-field'),
    password: $('auth-password'),
    remember: $('auth-remember'),
    forgot: $('auth-forgot'),
    submit: $('auth-submit'),
    status: $('auth-status'),
    switchCopy: $('auth-switch-copy'),
    switch: $('auth-switch'),
    close: $('auth-close'),
    perks: $('auth-perks'),
    pic: $('auth-pic'),
  };

  let mode = 'signin';
  let busy = false;
  let readyShown = false;
  let setupNoticed = false;
  const demo = () => typeof Demo !== 'undefined' && Demo.on();

  const params = new URLSearchParams(location.search);
  const oauthFailed = params.has('error') || params.has('error_code');
  const oauthCancelled = /access_denied|cancel+ed/i.test(
    String(params.get('error_description') || '') + ' ' + String(params.get('error') || ''));

  function lock() {
    document.documentElement.classList.add('auth-locked');
    try { if (typeof Settings !== 'undefined' && Settings.applyTheme) Settings.applyTheme(); } catch (_) {}
    if (!gate.open) {
      try { gate.showModal(); } catch (_) { gate.setAttribute('open', ''); }
    }
  }

  function unlock() {
    document.documentElement.classList.remove('auth-locked');
    if (gate.open) { try { gate.close(); } catch (_) {} }
    // The gate followed the OS scheme; repaint the saved appearance now.
    try { if (typeof Settings !== 'undefined' && Settings.applyTheme) Settings.applyTheme(); } catch (_) {}
  }

  /* The demo's way in (js/demo.js): the same window, but it can be closed. */
  function dress(o) {
    els.title.textContent = o.title;
    els.lead.textContent = o.lead;
    if (o.pic) {
      const scheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
      els.pic.src = `assets/screens/app-${o.pic}-${scheme}.webp`;
    }
    if (o.cta) { cta = o.cta; els.submit.textContent = submitLabel(); }
  }
  function ask(o) {
    if (!demo()) return;
    if (els.checking.hidden) {
      setMode('signup');
      dress(o);
    } else {
      asked = o;
      if (initDone && els.retry.hidden) check();
    }
    els.close.hidden = false;
    if (!gate.open) { try { gate.showModal(); } catch (_) { gate.setAttribute('open', ''); } }
    if (els.checking.hidden && !busy) { try { els.email.focus({ preventScroll: true }); } catch (_) {} }
  }
  let asked = null;
  let cta = '';      // the button's words in the demo, matching what was asked for
  let initDone = false;

  function setStatus(message, kind) {
    els.status.textContent = message || '';
    if (kind) els.status.dataset.kind = kind;
    else delete els.status.dataset.kind;
  }

  function submitLabel() {
    return mode === 'signup' ? ((demo() && cta) || 'Create account') : 'Sign in';
  }

  function setBusy(on) {
    busy = on;
    for (const el of [els.email, els.name, els.password, els.remember, els.forgot, els.google, els.submit, els.switch]) {
      if (el) el.disabled = on;
    }
    els.submit.textContent = on
      ? (mode === 'signup' ? 'Creating account…' : 'Signing in…')
      : submitLabel();
  }

  function fatal(message) {
    els.ready.hidden = true;
    els.checking.hidden = false;
    els.checking.classList.add('is-error');
    els.checkingText.textContent = message;
    els.retry.hidden = false;
  }

  function setMode(next) {
    mode = next === 'signup' ? 'signup' : 'signin';
    const signup = mode === 'signup';
    els.eyebrow.textContent = signup ? 'Get started' : 'Welcome back';
    els.title.textContent = signup ? 'Create your account.' : 'Sign in to focus.';
    els.lead.textContent = signup
      ? 'One account keeps your timer, tasks and sessions together, on every device.'
      : 'Your timer, tasks and sessions, synced across your devices.';
    els.nameField.hidden = !signup;
    els.password.autocomplete = signup ? 'new-password' : 'current-password';
    els.password.placeholder = signup ? 'At least 8 characters' : 'Your password';
    els.forgot.hidden = signup;
    els.submit.textContent = submitLabel();
    els.perks.hidden = !(signup && demo());
    els.switchCopy.textContent = signup ? 'Already have an account?' : 'New to Pure Focus?';
    els.switch.textContent = signup ? 'Sign in' : 'Create an account';
    setStatus('');
  }

  function showReady() {
    if (readyShown) return;
    readyShown = true;
    els.checking.hidden = true;
    els.ready.hidden = false;
    if (demo()) {
      setMode('signup');
      if (asked) { dress(asked); asked = null; }
      if (!gate.open) return;
    }
    if (oauthFailed) setStatus(oauthCancelled ? 'Google sign-in was cancelled.' : 'Google sign-in didn’t finish. Try again.', 'error');
    if (window.matchMedia && window.matchMedia('(min-width: 760px)').matches) {
      try { els.email.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function signedIn() {
    readyShown = false;
    setBusy(false);
    els.close.hidden = true;
    if (typeof Demo !== 'undefined') Demo.end();
    unlock();
    setTimeout(noticeSetup, 1500);
  }

  function signedOut() {
    readyShown = false;
    setBusy(false);
    setMode('signin');
    if (!demo()) lock();
    els.checking.hidden = true;
    els.checking.classList.remove('is-error');
    els.retry.hidden = true;
    els.ready.hidden = false;
    showReady();
  }

  function noticeSetup(attempt) {
    if (setupNoticed) return;
    try { if (sessionStorage.getItem('pf.syncSetupNoticed') === '1') return; } catch (_) {}
    const st = (() => { try { return Cloud.status(); } catch (_) { return null; } })();
    if (!st || st.attention !== 'setupSQL') return;
    if (typeof App === 'undefined' || !App.toast) {
      if ((attempt || 0) < 8) setTimeout(() => noticeSetup((attempt || 0) + 1), 500);
      return;
    }
    setupNoticed = true;
    try { sessionStorage.setItem('pf.syncSetupNoticed', '1'); } catch (_) {}
    try {
      App.toast('Sync setup needed: run the database script once (Settings › Calendar & Accounts).');
    } catch (_) {}
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const email = els.email.value.trim();
    const password = els.password.value;
    if (!email || !els.email.checkValidity()) {
      setStatus('Enter a valid email address.', 'error');
      try { els.email.focus(); } catch (_) {}
      return;
    }
    if (!password) {
      setStatus('Enter your password.', 'error');
      try { els.password.focus(); } catch (_) {}
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setStatus('Use at least 8 characters.', 'error');
      try { els.password.focus(); } catch (_) {}
      return;
    }
    setStatus('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const r = await Cloud.signUp(email, password, els.name.value.trim(), { remember: els.remember.checked, invite: typeof Invites !== 'undefined' ? Invites.pending() : null });
        if (r && r.status === 'confirmEmail') {
          setBusy(false);
          setMode('signin');
          els.email.value = email;
          els.password.value = '';
          setStatus('Check your inbox to confirm your account, then sign in.', 'ok');
          try { els.password.focus(); } catch (_) {}
          return;
        }
      } else {
        await Cloud.signInWithEmail(email, password, { remember: els.remember.checked });
      }
      if (Cloud.isSignedIn()) signedIn();
    } catch (err) {
      setBusy(false);
      setStatus(Cloud.authCopy(err), 'error');
    }
  }

  async function google() {
    if (busy) return;
    setStatus('');
    setBusy(true);
    els.submit.textContent = submitLabel();
    setStatus('Opening Google…');
    try {
      await Cloud.signInWithGoogle();
      if (Cloud.isSignedIn()) { signedIn(); return; }
      setTimeout(() => {
        if (Cloud.isSignedIn()) return;
        setBusy(false);
        setStatus('Google sign-in didn’t finish. Try again.', 'error');
      }, 3000);
    } catch (err) {
      setBusy(false);
      setStatus(Cloud.authCopy(err), 'error');
    }
  }

  async function forgot() {
    if (busy) return;
    const email = els.email.value.trim();
    if (!email || !els.email.checkValidity()) {
      setStatus('Enter your email first.', 'error');
      try { els.email.focus(); } catch (_) {}
      return;
    }
    setStatus('');
    setBusy(true);
    els.submit.textContent = submitLabel();
    setStatus('Sending a reset link…');
    try {
      await Cloud.resetPassword(email);
      setBusy(false);
      setStatus('Check your inbox for a reset link.', 'ok');
    } catch (err) {
      setBusy(false);
      setStatus(Cloud.authCopy(err), 'error');
    }
  }

  gate.addEventListener('cancel', (e) => { if (!demo() || busy) e.preventDefault(); });
  els.close.addEventListener('click', () => { if (demo()) gate.close(); });
  gate.addEventListener('close', () => {
    if (document.documentElement.classList.contains('auth-locked')) {
      setTimeout(() => { try { gate.showModal(); } catch (_) {} }, 0);
    }
  });

  els.retry.addEventListener('click', () => location.reload());
  els.form.addEventListener('submit', submit);
  els.google.addEventListener('click', google);
  els.forgot.addEventListener('click', forgot);
  els.switch.addEventListener('click', () => setMode(mode === 'signup' ? 'signin' : 'signup'));

  if (!demo()) lock();
  // Back from Google or an email link with nothing else stored: finish signing in over the demo.
  else if (document.documentElement.dataset.authReturn) ask({ title: 'Create your account.', lead: 'One account keeps your timer, tasks and sessions together, on every device.', pic: 'streak' });

  (async function init() {
    if (typeof Cloud === 'undefined') {
      fatal('Sign-in is unavailable right now. Reload the page to try again.');
      return;
    }
    Cloud.on('user', (u) => { if (u) signedIn(); else signedOut(); });
    Cloud.on('status', (st) => { if (Cloud.isSignedIn() && st && st.attention === 'setupSQL') noticeSetup(); });

    try {
      await Promise.race([Cloud.init(), new Promise((resolve) => setTimeout(resolve, 15000))]);
    } catch (_) {}
    initDone = true;
    check();
  })();

  function check() {
    if (Cloud.isSignedIn()) { signedIn(); return; }
    if (!Cloud.isConfigured()) {
      fatal('Sign-in isn’t set up on this site yet.');
      return;
    }
    const st = (() => { try { return Cloud.status(); } catch (_) { return null; } })();
    if (st && st.state === 'attention' && st.attention === 'unreachable') {
      fatal('Can’t reach the sign-in service. Check your connection, then try again.');
      return;
    }
    if (st && st.state === 'attention' && st.attention === 'key') {
      fatal('Sign-in is unavailable: this site’s key was rejected.');
      return;
    }
    if (st && st.state === 'connecting') {
      fatal('The sign-in service is taking too long. Try again in a moment.');
      return;
    }
    showReady();
  }

  // Focus Pro's own sign-in button opens the gate too: in the demo that must stay closable.
  return { show: () => { if (demo()) Demo.ask('pro'); else lock(); }, hide: unlock, ask };
})();
