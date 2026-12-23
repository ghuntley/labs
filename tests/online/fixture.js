// Injected on loopback by tests/realtime/serve.mjs --fixture only. Never
// issue, capture or display a private device/recovery code in a browser trace.
(() => {
  const style = document.createElement('style');
  style.textContent = '#labs-devices { display: none !important }';
  document.head.append(style);
  const page = document.body.dataset;
  const game = page.game = location.pathname.split('/')[2];
  const focused = new URLSearchParams(location.search).get('flow') === 'online';
  const legacy = {
    bunyip: { 'bunyip.best': '17', 'bunyip.depth': '3' }, esky: { 'esky.best': '{"wave":2,"score":75}' },
    ibis: { 'ibis.best': '30' }, roo: { 'roo.unlocked': '1' }, ute: { 'ute.best': '1.23' },
    thongs: { 'thongs.best': '{"stomp":{"score":500,"stars":2}}' },
  }[game];
  const stage = `${game}.stage`, posts = `${game}.posts`;
  if (!sessionStorage[stage]) {
    for (const [key, value] of Object.entries(legacy)) localStorage.setItem(key, value);
    sessionStorage[stage] = focused ? 'setup' : 'explore';
  }
  page.stage = sessionStorage[stage];
  page.posts = sessionStorage[posts] || '0';
  const checkRollback = () => {
    if (Object.entries(legacy).some(([key, value]) => localStorage.getItem(key) !== value)) page.broken = 'rollback';
  };
  checkRollback();
  const send = window.fetch.bind(window);
  let consent = page.stage === 'done', seeded = consent;
  document.addEventListener('click', e => {
    if (e.target.id === 'labs-confirm' && e.target.textContent === 'Enable sync') consent = true;
  }, true);
  window.fetch = async (url, opts) => {
    const path = String(url);
    if (path.includes('-codes')) throw new TypeError('No credentials in traces');
    if (path.endsWith('/scores')) {
      page.posts = sessionStorage[posts] = Number(page.posts) + 1;
      if (!document.getElementById('labs-publish').checked) page.broken = 'no score consent';
    }
    if (focused && path.includes('/saves')) {
      if (!consent) page.broken = 'no sync consent';
      if (!seeded && path.endsWith('/saves')) {
        // Simulate another device resetting before the first import.
        seeded = true;
        const response = await send(`${path}/auto`, { method: 'DELETE', headers: { ...opts.headers, 'X-Save-Version': '0' } });
        if (!response.ok) page.broken = 'cloud fixture';
      }
      if (page.stage === 'cut') throw new TypeError('Offline checkpoint');
    }
    checkRollback();
    return send(url, opts);
  };
  window.addEventListener('keydown', e => {
    if (!focused || e.key.toLowerCase() !== 'n') return;
    if (page.stage === 'cut') {
      page.stage = 'restored';
      dispatchEvent(new Event('online'));
    } else if (page.stage === 'restored') {
      sessionStorage[stage] = 'done';
      location.reload();
    }
  }, true);
})();
