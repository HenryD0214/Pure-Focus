/* ═══════════════════════════════════════════════════════════════════════
   invites.js — invite a friend, earn days of Focus Pro

   The server decides everything (backend/invites.sql): who counts as invited, when they have
   done enough sessions, and how many rewards a person can get. This file shows it and carries
   the code of an invite link from the link to the new account.

   Invites.open()      the invite sheet: your link, a text, an email, and how your friends are doing
   Invites.pending()   → the code of an invite link opened in this browser, or null (js/auth-gate.js)
   Hash routes: #invite/<friend code> = a friend's link · #invite = open the sheet

   It is for free accounts: Plan.invites is null for subscribers, in the demo, and when the
   database has no invites set up, and then nothing here shows.
   ═══════════════════════════════════════════════════════════════════════ */
const Invites = (() => {
  'use strict';

  const h = (...a) => CloudUI.h(...a);
  const put = (...a) => CloudUI.put(...a);
  const PENDING_KEY = 'purefocus.invite.pending';        // localStorage: an email link opens a new tab
  const PENDING_MS = 7 * 86400000;
  const DONE_KEY = () => pfKey('purefocus.invite.claimed');
  const SEEN_KEY = () => pfKey('purefocus.invite.seen');

  function lsGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (_) {} }
  function toast(m, v) { try { App.toast(m, v); } catch (_) {} }
  const data = () => (Cloud.isSignedIn() ? Plan.invites : null);
  const day = (iso) => new Date(iso).toLocaleDateString([], { month: 'long', day: 'numeric' });

  // ───────────── arriving from a friend's link ─────────────
  function pending() {
    try {
      const p = JSON.parse(lsGet(PENDING_KEY) || 'null');
      if (p && typeof p.code === 'string' && Date.now() - p.at < PENDING_MS) return p.code;
    } catch (_) {}
    return null;
  }

  let claiming = false;
  async function claim() {
    const u = Cloud.user();
    if (claiming || !u || !Cloud.profile()) return;
    const linked = pending();
    const code = linked || (lsGet(DONE_KEY()) ? null : u.inviteCode);
    if (!code) return;
    claiming = true;
    try {
      const r = await Cloud.claimInvite(code);
      if (r.status === 'off' || r.status === 'rate_limited') return;      // ask again next time
      lsDel(PENDING_KEY);
      lsSet(DONE_KEY(), '1');
      if (r.status === 'joined') toast('You’re in! You and ' + (r.name || 'your friend') + ' are now friends on Pure Focus.', 'success');
      else if (!linked) return;
      else if (r.status === 'not_new') { toast('Invites are for new accounts, but you can still add your friend.'); Friends.openAddFriend(code); }
      else if (r.status === 'own_code') toast('That’s your own invite link. Send it to a friend!');
      else if (r.status !== 'already') toast('That invite link doesn’t work any more. Ask your friend for a new one.');
    } catch (_) { /* offline, or the database has no invites yet: the code stays for the next visit */ } finally { claiming = false; }
  }

  function route() {
    const m = (location.hash || '').match(/^#invite(?:\/([0-9A-Za-z-]{4,20}))?$/);
    if (!m) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
    if (!m[1]) { if (data()) open(); else wantOpen = true; return; }
    lsSet(PENDING_KEY, JSON.stringify({ code: m[1].toUpperCase(), at: Date.now() }));
    if (Cloud.isSignedIn()) claim();
    else if (typeof Demo !== 'undefined' && Demo.on()) Demo.ask('invite');
  }
  let wantOpen = false;

  // ───────────── the words to send ─────────────
  /* Written as the person would say it. It tells the friend what the sender gets, and stops saying so once that is over. */
  function textMessage(inv, link) {
    return 'Hey! I’ve been using Pure Focus to get my work done and I think you’d like it. You pick one task, press start, and it runs the timer with music and ' +
      'a nice background so you don’t end up on your phone. It’s free and you don’t need a card.\n\n' +
      'Want to try it with me? Use my link and we’ll be added as friends:\n' + link +
      (inv.limit == null ? `\n\n(Full disclosure: if you finish ${inv.sessionsNeeded} sessions I get ${inv.rewardDays} days of Pro, so you’d be helping me out too.)` : '');
  }
  const SUBJECT = 'Want to focus together?';
  function emailMessage(inv, link, name) {
    return 'Hi,\n\n' +
      'You know how you sit down to work, check one message, and an hour is gone? I’ve been using an app called Pure Focus for that, and I think you’d like it.\n\n' +
      'You pick one task and press start. It gives you a timer, focus music and a calm scene, and when you finish, it adds to your streak. It also shows your tasks and calendar in the same tab.\n\n' +
      'It’s free, it runs in your browser and you don’t need a card. Here’s my invite link, which also adds us as friends:\n' + link + '\n\n' +
      'Try one 25-minute session on the thing you’ve been putting off, then tell me how it went.\n\n' +
      (inv.limit == null ? `(Full disclosure: if you finish ${inv.sessionsNeeded} sessions, I get ${inv.rewardDays} days of Focus Pro.)\n\n` : '') +
      (name || '');
  }
  function mailto(subject, body) {
    return 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body.trim().replace(/\r?\n/g, '\r\n'));
  }

  // ───────────── shared pieces ─────────────
  const offer = (inv) => (inv.limit != null
    ? `You’ve earned Focus Pro from ${inv.limit} friends, which is the most one person can get. Anyone else you invite won’t add more days, but you can still focus together.`
    : `When a friend signs up with your link and finishes ${inv.sessionsNeeded} focus sessions, you get ${inv.rewardDays} days of Focus Pro. Limits apply.`);

  function friendRows(inv) {
    if (!inv.friends.length) return null;
    return h('ul', { class: 'pfi-friends', 'aria-label': 'Friends you invited' }, inv.friends.map((f) => {
      const note = f.rewarded ? `+${inv.rewardDays} days` : f.done ? 'Done' : `${f.sessions} of ${inv.sessionsNeeded} sessions`;
      return h('li', { class: 'pfi-friend' + (f.rewarded ? ' is-rewarded' : '') },
        CloudUI.avatar({ name: f.name, size: 24 }),
        h('span', { class: 'pfi-name', text: f.name }),
        h('span', { class: 'pfi-bar', 'aria-hidden': 'true' }, h('span', { style: { width: Math.min(100, (f.sessions / inv.sessionsNeeded) * 100) + '%' } })),
        h('span', { class: 'pfi-note', text: note }));
    }));
  }
  function proLine() {
    return Plan.bonusUntil ? h('p', { class: 'pfc-line pfc-line--ok' }, CloudUI.icon('check', 'pfc-ic pfc-ic-15'), `Focus Pro is yours until ${day(Plan.bonusUntil)}.`) : null;
  }

  // ───────────── the sheet ─────────────
  function open() {
    const inv = data();
    const link = Cloud.inviteLink();
    if (!inv || !link) { toast('Invites aren’t ready yet. Try again in a moment.'); return; }
    const p = Cloud.profile();
    CloudUI.sheet({ title: 'Invite a friend', width: 560, build: (body) => {
      const linkBox = h('input', { type: 'text', class: 'pfc-input', readonly: true, value: link, 'aria-label': 'Your invite link' });
      linkBox.addEventListener('focus', () => linkBox.select());
      const text = h('textarea', { class: 'pfi-msg', rows: '10', id: 'pfi-text' });
      text.value = textMessage(inv, link);
      const subject = h('input', { type: 'text', class: 'pfc-input', id: 'pfi-subject' });
      subject.value = SUBJECT;
      const mail = h('textarea', { class: 'pfi-msg', rows: '10', id: 'pfi-mail' });
      mail.value = emailMessage(inv, link, p && p.displayName !== 'Focuser' ? p.displayName : '');
      const send = h('a', { class: 'btn btn-sm', href: mailto(subject.value, mail.value) }, 'Open in my email app');
      const sync = () => { send.href = mailto(subject.value, mail.value); };
      subject.addEventListener('input', sync);
      mail.addEventListener('input', sync);

      const textPane = h('div', { class: 'pfi-pane' },
        h('label', { class: 'pfc-addf-label', for: 'pfi-text', text: 'Change anything you like, then paste it into a text.' }), text,
        h('div', { class: 'pfc-row-actions' }, h('button', { type: 'button', class: 'btn btn-primary btn-sm', on: { click: () => CloudUI.copy(text.value, 'Message copied') } }, 'Copy message')));
      send.classList.add('btn-primary');
      const mailPane = h('div', { class: 'pfi-pane', hidden: true },
        h('label', { class: 'pfc-addf-label', for: 'pfi-subject', text: 'Subject' }), subject,
        h('label', { class: 'pfc-addf-label', for: 'pfi-mail', text: 'Message' }), mail,
        h('div', { class: 'pfc-row-actions' }, send,
          h('button', { type: 'button', class: 'pfc-textbtn', on: { click: () => CloudUI.copy(mail.value, 'Email copied') } }, 'Copy email')));
      const tabs = [['Text', textPane], ['Email', mailPane]].map(([label, pane], i, all) => h('button', { type: 'button', 'aria-pressed': String(i === 0), on: { click: (e) => {
        all.forEach(([, x]) => { x.hidden = x !== pane; });
        tabs.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      } } }, label));

      put(body, h('p', { class: 'pfc-note', text: offer(inv) }), proLine(),
        h('div', { class: 'pfc-addf-sec' }, h('span', { class: 'pfc-addf-label', text: 'Your invite link' }),
          h('div', { class: 'pfi-link' }, linkBox, h('button', { type: 'button', class: 'btn btn-sm pfc-btn-36', on: { click: () => CloudUI.copy(link, 'Link copied') } }, 'Copy link'))),
        h('div', { class: 'pfc-seg pfi-tabs', role: 'group', 'aria-label': 'How to send it' }, tabs),
        textPane, mailPane);
      const rows = friendRows(inv);
      if (rows) put(body, h('hr', { class: 'pfc-hair' }), h('span', { class: 'pfc-addf-label', text: 'Friends you invited' }), rows);
    } });
  }

  // ───────────── the card in Reports › Journey ─────────────
  let root = null;
  function render() {
    if (!root) return;
    const inv = data();
    if (!inv) { root.replaceChildren(); return; }
    const card = h('section', { class: 'pf-j-panel pfi-card', id: 'pfi-card', 'aria-label': 'Invite a friend' });
    put(card, h('div', { class: 'pfi-head' },
      h('div', { class: 'pfi-copy' },
        h('h3', { class: 'pfc-fr-title', text: inv.limit != null ? 'Invite a friend' : `Invite a friend, get ${inv.rewardDays} days of Focus Pro` }),
        h('p', { class: 'pfc-note', text: offer(inv) })),
      h('button', { type: 'button', class: 'btn btn-primary btn-sm', on: { click: open } }, 'Invite a friend')),
    proLine(), friendRows(inv));
    root.replaceChildren(card);
  }

  /* Said once per reward, on this device. */
  function celebrate() {
    const inv = data();
    if (!inv) return;
    if (inv.earned > (Number(lsGet(SEEN_KEY())) || 0) && Plan.bonusUntil) {
      toast(`A friend you invited finished ${inv.sessionsNeeded} sessions. Focus Pro is yours until ${day(Plan.bonusUntil)}!`, 'success');
    }
    lsSet(SEEN_KEY(), String(inv.earned));
  }

  let inited = false;
  function init() {
    if (inited) return;
    inited = true;
    try { root = Rewards.journeySlot('invites'); } catch (err) { console.error('Invites: no Journey slot', err); }
    Plan.onChange(() => { render(); try { CloudUI.render(); } catch (_) {} celebrate(); if (wantOpen && data() && Cloud.profile()) { wantOpen = false; open(); } });
    Cloud.on('profile', (p) => { if (p) claim(); });
    window.addEventListener('hashchange', route);
    setTimeout(route, 0);
    render();
  }

  return { init, open, pending, available: () => !!data(), _mailto: mailto };
})();
