/* Pure Focus Blocker — popup (v2-guard §5.3.6). Read-only: the list lives in Pure Focus. */
(async () => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ask = (type) => chrome.runtime.sendMessage({ from: 'popup', type }).catch(() => null);
  $('edit').addEventListener('click', async () => { await ask('app'); window.close(); });
  const st = await ask('state');
  if (!st) { $('status').textContent = 'Not available right now'; return; }
  const list = st.entries || [];
  if (st.active) {
    const min = Math.max(1, Math.round((Date.parse(st.endsAt) - Date.now()) / 60000));
    $('status').textContent = (st.phase === 'break' ? 'On a break' : 'Focusing') + ', ' + min + ' min left';
    $('sub').textContent = list.length ? 'These sites are blocked until the timer ends.' : 'Your distraction list is empty.';
    $('arc').setAttribute('stroke-dasharray', (69.1 * Math.min(1, min / 25)).toFixed(1) + ' 69.1');
    $('passRow').hidden = false;
    $('passes').textContent = String(st.passesLeft);
  } else {
    $('status').textContent = 'Nothing is blocked';
    $('sub').textContent = !st.origin ? 'Open Pure Focus to connect the blocker.'
      : list.length ? 'These sites are blocked when you start a focus session.' : 'Add sites to your distraction list in Pure Focus.';
  }
  const chips = $('chips');
  chips.hidden = !list.length;
  const chip = (text) => { const c = document.createElement('span'); c.className = 'chip'; c.textContent = text; chips.appendChild(c); };
  list.slice(0, 12).forEach((e) => chip(e.value));
  if (list.length > 12) chip('+ ' + (list.length - 12) + ' more');

  // Safari only: it blocks without site access, but needs it to show our page instead of its own error.
  if (!(chrome.runtime.getManifest().optional_host_permissions || []).length || !list.length) return;
  const hosts = [...new Set(list.map((e) => e.value.split('/')[0]))];
  const origins = hosts.flatMap((h) => ['*://' + h + '/*', '*://*.' + h + '/*']);
  if (await chrome.permissions.contains({ origins }).catch(() => true)) return;
  $('access').hidden = false;
  $('access').addEventListener('click', () => { chrome.permissions.request({ origins }).then((ok) => { if (ok) $('access').hidden = true; }, () => {}); });
})();
