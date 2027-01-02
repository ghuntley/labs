// Entry point.
const q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);

(async () => {
  if (q.has('trailer') || q.has('capture')) { $('loading').hidden = true; document.body.dataset.screen = 'capture'; return (await import('./capture.js')).bootCapture(q); }
  return (await import('./app.js')).boot(q);
})().catch(e => { console.error(e); document.body.dataset.screen = 'error'; $('loading').hidden = false; $('loadTitle').textContent = 'Something went wrong'; $('loadText').textContent = e.message; });
