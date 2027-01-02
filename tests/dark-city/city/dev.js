// Test bench for the city. ?scene=grid|styles|one|transform|... &q=high &look=night &live=1
const G = '/games/dark-city/js/', P = new URLSearchParams(location.search);
const [{ createRenderer }, C, { City }, { STYLES }, host] = await Promise.all(['gfx/index.js', 'city/view.js', 'core/city.js', 'core/vocab.js', 'city/host.js'].map(m => import(G + m)));
const q = P.get('q') || 'high', look = P.get('look') || 'night', scene = P.get('scene') || 'grid';
const canvas = document.querySelector('canvas');
const R = await createRenderer(canvas, { quality: q, capture: !P.has('live'), settings: { shake: 1, flash: 1, motion: 1 } });
R.resize(innerWidth, innerHeight);
const bare = host.isBare(R);
R.beginSet({ id: 'citydev', look, interior: false, bounds: [-200, 0, -200, 200, 150, 200] });
R.setLook(look);
let rig = null;
if (bare && !P.has('raw')) rig = (await import('./rig.js')).rig(R, look);

const scenes = (await import('./scenes.js')).default;
const S = await (scenes[scene] || scenes.grid)({ R, C, City, STYLES, P, rig, look });
await R.endSet();
const cam = (p, t, fov) => { R.camera.position.set(...p); R.camera.lookAt(...t); if (fov) { R.camera.fov = fov; R.camera.updateProjectionMatrix(); } };
cam(S.cam || [0, 2, 30], S.at || [0, 10, 0], S.fov);
let t = 0;
function tick(dt) { t += dt; S.tick?.(dt, t); S.city?.update(dt); S.view?.update(dt, R.camera); }
window.step = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) tick(dt); R.render({ dt, time: t, post: {}, focus: 20, aperture: 0 }); return { ...R.stats(), ...(S.view?.stats?.() || S.view?.bld?.set.stats) }; };
Object.assign(window, { R, S, cam, tick, C, rig });
step(2);
window.ready = true;

if (P.has('live')) {
  const keys = new Set(); let yaw = 0, pitch = 0, last = performance.now();
  const e = new R.THREE.Euler().setFromQuaternion(R.camera.quaternion, 'YXZ'); yaw = e.y; pitch = e.x;
  addEventListener('keydown', e => { keys.add(e.code); S.key?.(e.code); }); addEventListener('keyup', e => keys.delete(e.code));
  canvas.onpointermove = e => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004)); } };
  const hud = document.getElementById('hud');
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    R.camera.rotation.set(pitch, yaw, 0, 'YXZ');
    const sp = (keys.has('ShiftLeft') ? 60 : 15) * dt, f = new R.THREE.Vector3(); R.camera.getWorldDirection(f); const r = new R.THREE.Vector3().crossVectors(f, R.camera.up).normalize();
    if (keys.has('KeyW')) R.camera.position.addScaledVector(f, sp); if (keys.has('KeyS')) R.camera.position.addScaledVector(f, -sp);
    if (keys.has('KeyD')) R.camera.position.addScaledVector(r, sp); if (keys.has('KeyA')) R.camera.position.addScaledVector(r, -sp);
    if (keys.has('KeyE')) R.camera.position.y += sp; if (keys.has('KeyQ')) R.camera.position.y -= sp;
    const s = step(1, dt); hud.textContent = `${scene}  ${JSON.stringify(s)}\nWASD/QE move, drag look. ${S.help || ''}`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
