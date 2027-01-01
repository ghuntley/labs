// Surface a readable message if WebGL or a module fails to start.
function fail(err) {
  console.error(err);
  document.body.dataset.screen = 'error';
  document.getElementById('fatal').hidden = false;
  document.getElementById('fatalRetry').onclick = () => location.reload();
}
const fonts = Promise.race([
  Promise.all([document.fonts.load('40px Lilita'), document.fonts.load('800 20px Nunito')]).catch(() => {}),
  new Promise(r => setTimeout(r, 2500)),
]);
const trailer = new URLSearchParams(location.search).has('trailer');
fonts.then(() => import(trailer ? './trailer.js' : './main.js')).then(m => m.boot()).catch(fail);
