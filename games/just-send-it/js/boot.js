// Show something readable if WebGL or a module fails to start.
function fail(err) {
  console.warn('Just Send It failed to start:', err?.message ?? err);
  document.body.dataset.screen = 'error';
  document.getElementById('loading').hidden = true;
  document.getElementById('fatal').hidden = false;
  document.getElementById('fatal-retry').onclick = () => location.reload();
}
const fonts = Promise.race([
  Promise.all([document.fonts.load('40px "Titan One"'), document.fonts.load('700 20px Rubik')]).catch(() => {}),
  new Promise(r => setTimeout(r, 2500)),
]);
Promise.all([import('./main.js'), fonts]).then(([m]) => m.boot()).catch(fail);
