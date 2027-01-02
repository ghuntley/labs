// Helpers installed in the page by lab.mjs.
const W = window, base = '/games/the-matrix/';
W.L = await import(base + 'acts/betrayal/lib.js'); W.D = await import(base + 'acts/betrayal/director.js'); W.U = await import(base + 'core/util.js'); W.THREE = V.THREE || await import(base + 'vendor/three.module.min.js');
const G = () => T.app.g;
W.warm = async (n = 6) => { await T.step(1 / 30, n, true); await T.settle(); };
// Load a beat and run to a trigger: a line id, 'fx:name', a JS condition over g, or nothing. Then `at` more seconds.
W.go = async (ch, beat = 0, trig, at = 0.8, o = {}) => {
  await T.load(ch, beat, { bars: false, seed: 1, ...o }); const g = G(); W.__G?.(g);
  if (trig) {
    let f;
    if (trig.startsWith('fx:')) { const n = trig.slice(3), fx = g.fx.bind(g); let hit = false; g.fx = (k, p) => { if (k === n || k + '/' + p?.kind === n) hit = true; return fx(k, p); }; f = () => hit; }
    else if (/^[\w]+\.\d+$/.test(trig)) f = () => g.line?.id === trig;
    else f = new Function('g', `return !!(${trig})`);
    if (await T.until(() => f(g), 300) < 0) return 'never reached ' + trig + ' ' + (g.error?.stack || '');
  }
  await T.skip(at, Math.min(at, 0.6)); await warm(4);
  return [g.chapter.beats[g.beat]?.id, g.setId, g.line?.id, g.error?.stack, ...(V.faults || []), ...g.errors].filter(Boolean).join(' | ');
};
W.box = async (set, o = {}) => { await T.sandbox(set, { cast: '', ...o }); await warm(4); return G().setId; };
W.adv = async (s = 1) => { await T.skip(s, Math.min(s, 0.4)); await warm(3); return G().line?.id || G().realTime.toFixed(1); };
// Stop the script where it stands, keeping the actors.
W.freeze = () => { const g = G(); g.gen++; g.tasks = []; g.line = null; g.cam.handheld = 0; return 'frozen'; };
// Place the camera by hand. Stops the script unless o.live.
W.cam = async (pos, look, fov = 40, o = {}) => { if (!o.live) freeze(); G().cam.shot({ pos, look, fov, aperture: 0.3, ...o }); await warm(4); settle(); };
W.settle = (n = 2) => { for (let i = 0; i < n; i++) { V.R.sys?.post?.resnap?.(true); if (V.R.sys?.lights) V.R.sys.lights.snap = true; V.frame(G(), 0, 0.3, false); } };
W.head = id => { const B = V.figure(id).bones, v = new THREE.Vector3(), w = new THREE.Vector3(); return (B.eyeL ? B.eyeL.getWorldPosition(v).lerp(B.eyeR.getWorldPosition(w), 0.5) : B.head.getWorldPosition(v)).toArray().map(x => +x.toFixed(3)); };
W.S = () => V.set?.S || V.props.get('btr_guest')?.obj.userData.S;
W.light = async (o, mood) => { const g = G(); if (o !== undefined) { g.btr.shot = null; g.btr.light = o; } if (mood !== undefined) g.look(g.lookId, mood); await warm(4); settle(); return info(); };
W.info = () => {
  const g = G(), r = S()?.rig, st = T.state(), f = v => v.map(x => +x.toFixed(2));
  return { set: g.setId, cam: f(g.cam.pos), look: f(g.cam.look), fov: +g.cam.fov.toFixed(1), mode: g.cam.mode, subj: r?.subj?.id, side: r?.side, ex: +(V.R.exposure || 0).toFixed(2), calls: st.calls, tris: st.tris };
};
W.cast = () => [...G().actors.values()].filter(a => a.visible).map(a => `${a.id} ${a.pos.map(x => x.toFixed(2))} yaw ${a.yaw.toFixed(2)} ${a.base}${a.act ? '/' + a.act.clip : ''}`).join('\n');
W.luma = () => { T.draw(); const c = document.getElementById('scene'), k = document.createElement('canvas'); k.width = 160; k.height = 90; const x = k.getContext('2d'); x.drawImage(c, 0, 0, 160, 90); const d = x.getImageData(0, 0, 160, 90).data, a = []; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { a.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); r += d[i]; gg += d[i + 1]; b += d[i + 2]; } a.sort((p, q) => p - q); return [0.1, 0.5, 0.9].map(p => Math.round(a[Math.floor(p * a.length)])).join('/') + ` R/G ${(r / gg).toFixed(2)} B/G ${(b / gg).toFixed(2)}`; };
// Advance to the next camera cut or activity of the beat.
W.next = async (wait = 0.7) => {
  const g = G(), key = () => (g.ui.activity ? 'act-' + g.ui.activity.kind : g.cam.mode === 'follow' ? 'follow-' + g.setId : 'cut' + g.cam.cuts), k0 = key(), b0 = g.beat;
  await T.until(() => key() !== k0 || g.beat !== b0 || g.state !== 'play', 120);
  if (g.beat !== b0 || g.state !== 'play') return 'end';
  await T.skip(wait, Math.min(wait, 0.5)); await warm(3); return `${g.realTime.toFixed(1)} ${g.line?.id || key()}`;
};
// Try a change and let exposure settle.
W.tryit = async (fn, n = 6) => { const g = G(); await fn(g, S()); await warm(n); settle(3); await warm(2); settle(2); return luma(); };
W.mood = (o, s = 0) => tryit(g => g.look(g.lookId, o, s));
// Try a composed shot (see `compose` in director.js) without running the script on.
W.cv = async (id, o = {}) => { freeze(); const c = D.compose(G(), id, o); G().cam.shot({ ...c, to: undefined }); return tryit(() => {}); };
