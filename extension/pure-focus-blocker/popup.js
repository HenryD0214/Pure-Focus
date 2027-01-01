/* Pure Focus Blocker — popup (v2-guard §5.3.6). Shows the list and the clock; both live in Pure Focus. */
(async () => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ask = (type) => chrome.runtime.sendMessage({ from: 'popup', type }).catch(() => null);
  const sites = (n) => n + (n === 1 ? ' site' : ' sites');
  let st = null, action = 'app';

  function tick() {
    if (!st || !st.active) return;
    if (st.paused) { $('time').textContent = 'Paused'; return; }
    const left = Math.max(0, Date.parse(st.endsAt) - Date.now());
    $('time').textContent = Math.floor(left / 60000) + ':' + String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    const total = Math.max(1, Date.parse(st.endsAt) - st.startedAt);
    $('arc').style.strokeDashoffset = String(339.3 * (1 - Math.min(1, left / total)));
    if (left <= 0) refresh();
  }
  function view() {
    if (!st) return ['The blocker did not start', 'Switch the extension off and on again.', 'Open Pure Focus', 'app'];
    const n = st.entries.length;
    if (!st.origin) return ['Connect to Pure Focus', 'Open it once and your distraction list appears here.', 'Open Pure Focus', 'app'];
    if (!n) return ['Choose what to block', 'Add the sites that pull you away to your distraction list.', 'Add sites', 'list'];
    if (!st.on) return ['Blocking is off', sites(n) + ' on your list. Turn blocking on and they close when your timer starts.', 'Turn on blocking', 'enable'];
    if (st.active) return [sites(n) + ' closed', (st.paused ? 'Your timer is paused. ' : st.phase === 'break' ? 'You’re on a break. ' : '') + st.passesLeft + (st.passesLeft === 1 ? ' pass' : ' passes') + ' left this session', 'Back to Pure Focus', 'app'];
    return ['Ready to focus', sites(n) + ' will close when your timer starts.', 'Go to my timer', 'app'];
  }
  function render() {
    const v = view();
    $('status').textContent = v[0]; $('sub').textContent = v[1]; $('go').textContent = v[2]; action = v[3];
    $('clock').hidden = !(st && st.active && st.on && st.entries.length);
    const list = $('list');
    const entries = st ? st.entries : [];
    list.hidden = !entries.length;
    list.textContent = '';
    for (const e of entries) {
      const li = document.createElement('li'), name = document.createElement('span'), state = document.createElement('span');
      name.textContent = e.value; state.textContent = st.active ? 'Closed' : 'Open';
      li.append(name, state); list.appendChild(li);
    }
    tick();
  }
  /* Safari blocks with its own error page until it may see these sites. */
  async function access() {
    const entries = st ? st.entries : [];
    let need = false;
    if ((chrome.runtime.getManifest().optional_host_permissions || []).length && entries.length) {
      const origins = [...new Set(entries.map((e) => e.value.split('/')[0]))].flatMap((h) => ['*://' + h + '/*', '*://*.' + h + '/*']);
      need = !(await chrome.permissions.contains({ origins }).catch(() => true));
      $('allow').onclick = () => { chrome.permissions.request({ origins }).then(() => access(), () => {}); };
    }
    $('access').hidden = !need;
    document.body.classList.toggle('has-notice', need);
  }
  async function refresh() {
    st = await ask('state');
    render();
    await access();
    document.body.classList.remove('is-loading');
  }
  $('go').addEventListener('click', async () => {
    await ask(action);
    if (action === 'enable') setTimeout(refresh, 400); else window.close();
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.pf) refresh(); });
  await refresh();
  setInterval(tick, 1000);
})();
