// Lebowski manor. The study is dressed as the white award room by day and as the panelled library at night
// or whenever the `fire`, `trail` or `library` tag is on. Tag `bright` or `library` to choose outright.
// The polished plaque and the novelty magazine cover hold real reflections.
import { mirror, show, relight } from './util.js';

const DAY = { bake: [1.0, 0.97, 0.92], bakeI: 1.15, lampI: 0.3, amb: 0.18, sun: 1.1, exp: 1.05, con: 1.1, vol: 0.3, haze: 0.001 };
const NIGHT = { bake: [0.5, 0.5, 0.7], bakeI: 0.45, lampI: 1.5, lamp: [1.0, 0.66, 0.38], amb: 0.1, sun: 0, exp: 1.35, lampsOn: 1, con: 1.1 };

export default function (S, g) {
  const { THREE, canvasTex, pbr, dispose } = S.kit;
  const X = g.x, fixed = g.tags.has('bright') ? 'bright' : g.tags.has('library') ? 'library' : null;
  let mode = null, plaque, cover, frame, seen = null;
  const pick = () => fixed || (g.tags.has('fire') || g.tags.has('trail') || ['night', 'sodium', 'dark', 'dusk'].includes(g.look) ? 'library' : 'bright');

  function apply() {
    const m = pick();
    if (m !== mode) {
      mode = m; show(S, g, 'bright', m === 'bright'); show(S, g, 'library', m === 'library');
      for (const o of [plaque, cover, frame]) if (o) o.visible = m === 'bright';
      S.seen = null; seen = null;
    }
    if (S.v.ins !== seen) {
      const own = !g.sc.inside && !g.inside && !g.sc.opts?.ins;
      if (own && mode === 'library') relight(S, NIGHT); else if (own && ['day', 'noon', 'haze'].includes(g.look)) relight(S, DAY); else S.v.capture();
      seen = S.v.ins;
      const k = S.v.look.night ? 0.2 : 0.6; if (cover) cover.userData.u.uInk.value = k; if (plaque) plaque.userData.u.uInk.value = k;
    }
  }

  return {
    async load() {
      const res = S.v.q.mat > 2 ? 768 : 512;
      if (X.plaque) {
        const [x, y, z, w, h] = X.plaque;
        const ink = canvasTex(700, 500, (c, W, H) => {
          c.strokeStyle = c.fillStyle = 'rgba(40,34,28,.85)'; c.lineWidth = 5; c.strokeRect(22, 22, W - 44, H - 44); c.lineWidth = 2; c.strokeRect(34, 34, W - 68, H - 68);
          c.textAlign = 'center'; c.font = 'bold 34px Georgia, serif'; c.fillText('INTERNATIONAL ACHIEVER', W / 2, 96);
          c.beginPath(); c.arc(W / 2, 190, 62, 0, 7); c.lineWidth = 4; c.stroke(); c.beginPath(); c.ellipse(W / 2, 190, 26, 62, 0, 0, 7); c.lineWidth = 2; c.stroke();
          for (const d of [-30, 0, 30]) { c.beginPath(); c.moveTo(W / 2 - 60 + Math.abs(d) / 4, 190 + d); c.lineTo(W / 2 + 60 - Math.abs(d) / 4, 190 + d); c.stroke(); }
          c.font = 'italic 26px Georgia, serif'; c.fillText('presented with distinction to', W / 2, 300);
          c.font = 'bold 54px Georgia, serif'; c.fillText('Jeffrey Lebowski', W / 2, 368);
          c.font = '22px Georgia, serif'; c.fillText('FOR OUTSTANDING CIVIC ENDEAVOUR', W / 2, 424);
        });
        plaque = mirror(S, w, h, { over: ink, tint: [0.78, 0.74, 0.66], res, blur: 0.0025, range: 5 });
        plaque.position.set(x + 0.02, y, z); plaque.rotation.y = Math.PI / 2; S.add(plaque);
        frame = await pbr(new THREE.BoxGeometry(0.04, h + 0.1, w + 0.1), 'wood', '#3a2014'); frame.position.set(x - 0.005, y, z); S.add(frame);
      }
      if (X.mirror) {
        const [x, y, z, w, h] = X.mirror;
        const ink = canvasTex(460, 660, (c, W, H) => {
          c.fillStyle = '#f2eee4'; c.fillRect(0, 0, W, 150); c.fillRect(0, H - 90, W, 90); c.fillRect(0, 0, 24, H); c.fillRect(W - 24, 0, 24, H);
          c.strokeStyle = '#c81414'; c.lineWidth = 22; c.strokeRect(11, 11, W - 22, H - 22);
          c.textAlign = 'center'; c.fillStyle = '#c81414'; c.font = 'bold 104px Georgia, serif'; c.fillText('EPOCH', W / 2, 122, W - 70);
          c.fillStyle = '#1a1a1a'; c.font = 'bold 40px Georgia, serif'; c.fillText('MAN OF THE YEAR', W / 2, H - 38, W - 70);
        });
        cover = mirror(S, w, h, { over: ink, tint: [0.9, 0.9, 0.92], res, range: 6 });
        cover.position.set(x, y, z + 0.01); S.add(cover);
      }
      apply();
    },
    update() { apply(); },
    after() {
      if (mode !== 'bright') return;
      for (const id of g.vars.unhide || []) { const f = S.fig(id); if (f) f.root.visible = true; }
      plaque?.userData.reflect(); cover?.userData.reflect();
    },
    dispose() { plaque?.userData.free(); cover?.userData.free(); if (frame) dispose(frame); },
  };
}
