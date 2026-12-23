// Only injected by serve.mjs --fixture. X advances the test environment, not
// the game: all play, consent, conflict and reset actions use the real UI.
const flow = new URLSearchParams(location.search).get('flow');
const page = document.body.dataset;
const $ = id => document.getElementById(id);
const send = window.fetch.bind(window);
const stage = value => { page.stage = sessionStorage.stage = value; };
stage(sessionStorage.stage || flow || 'explore');
const down = () => ['offline', 'cut', 'pending', 'cutAgain', 'peer'].includes(page.stage);
window.fetch = (url, options) => {
  if (String(url).startsWith('/realtime/')) {
    if (down()) return Promise.reject(new TypeError('Offline fixture'));
    if (flow === 'save') options.headers['X-Fixture'] = 'save';
  }
  return send(url, options);
};
// No private code is generated or included in exploration screenshots.
$('issue').hidden = $('recovery').hidden = true;
let socket;
window.WebSocket = class extends WebSocket {
  constructor(...args) { super(...args); socket = this; }
};
if (flow === 'race') {
  const observer = new MutationObserver(() => {
    if (!$('code').value) return;
    observer.disconnect();
    send(`/__fixture/race?invite=${$('code').value}`, { method: 'POST' });
  });
  observer.observe($('code'), { childList: true });
}
window.addEventListener('keydown', async e => {
  if (e.key.toLowerCase() !== 'x') return;
  switch (page.stage) {
    case 'race': stage('reconnect'); socket.close(); break;
    case 'reconnect': stage('offline'); break;
    case 'offline': stage('raceDone'); break;
    case 'save': stage('reload'); location.reload(); break;
    case 'reload': stage('cut'); break;
    case 'cut': stage('pending'); location.reload(); break;
    case 'pending': stage('restored'); dispatchEvent(new Event('online')); break;
    case 'restored': stage('cutAgain'); break;
    case 'cutAgain': {
      stage('peer');
      const response = await send('/__fixture/reset', { method: 'POST' });
      stage(response.ok ? 'resolve' : 'failed');
      dispatchEvent(new Event('online'));
      break;
    }
    case 'resolve': stage('reset'); break;
    case 'reset': stage('saveDone'); location.reload(); break;
  }
});
