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
    'grind-the-rail': { 'grind-the-rail:v1': '{"best":17,"pipe":90,"extensions":[],"muted":true}' },
    skycat: { skycat_save_v1: '{"bestScore":321,"bucks":300,"runs":1,"pityCounter":5,"canopyIdx":2,"consumables":{"catnip":1}}' },
    surf: { 'surf:best:demo:v1:64': '800', 'surf:best:file:private:123': '98765', 'surf:best:yt:private:120': '87654' },
    'toward-the-sky': { toward_the_sky_save_v1: JSON.stringify({
      cash: 37, knowledgeXp: 90, flights: 2, bestAlt: 100.1, videos: [{ title: 'private', views: 10, pay: 5 }],
      ownedParts: { fuel: ['water', 'solid_s'] }, rocket: { fuel: 'solid_s', finPos: 0.29 }, fuelQuality: { solid_s: 1.15 },
    }) },
    'trash-panda': { 'trash-panda:v1': '{"best":40,"night":5,"total":3,"caps":4,"upgrades":{"claws":1},"muted":true,"music":17,"sfx":30}' },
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
    if (game === 'trash-panda' && page.stage === 'cut' && e.target.closest('[data-action="back"]')) page.reopened = 'yes';
    if (e.target.closest('#btn-new-save')) page.resetPath = 'title';
  }, true);
  window.fetch = async (url, opts) => {
    const path = String(url);
    if (path.includes('-codes')) throw new TypeError('No credentials in traces');
    if (path.endsWith('/scores')) {
      page.posts = sessionStorage[posts] = Number(page.posts) + 1;
      if (!document.getElementById('labs-publish').checked) page.broken = 'no score consent';
      const { runId, stats } = JSON.parse(opts.body);
      if (!/^[0-9a-f-]{36}$/.test(runId) || Object.keys(stats).length) page.broken = 'score shape';
      const board = { 'grind-the-rail': 'built-v1', skycat: 'open-v1', surf: 'demo-64-v1',
        'toward-the-sky': 'altitude-dm-v1', 'trash-panda': 'endless-night-v1' }[game];
      if (focused && (page.stage !== 'cut' || board && !path.endsWith(`/boards/${board}/scores`))) page.broken = 'wrong run';
    }
    if (focused && path.includes('/saves')) {
      if (!consent) page.broken = 'no sync consent';
      if (/private|frames|lastFlight|videos|muted|music|sfx|paint|fcRules|decal|filename/.test(opts?.body)) page.broken = 'private fields';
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
