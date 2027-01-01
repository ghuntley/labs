// Surface a readable message if WebGL or a module fails to start.
function fail(err) {
  console.error(err);
  document.body.dataset.screen = 'error';
  document.getElementById('fatal').hidden = false;
  document.getElementById('fatal-retry').onclick = () => location.reload();
}
import('./main.js').then(m => m.boot()).catch(fail);
