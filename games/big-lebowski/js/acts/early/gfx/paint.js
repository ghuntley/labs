// Paint flung across the loft floor, the stripe Maude is aiming for, and a credit laid over the tape.
import { chapter, THREE, lit, canvasTex, rng } from './common.js';

export default chapter((S, g, B) => {
  const tex = canvasTex(128, 128, (c, w) => {
    const r = rng(4); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 30, 0, 7); c.fill();
    for (let i = 0; i < 26; i++) { const a = r() * 7, d = 20 + r() * 38, s = 2 + r() * 9 * (1 - d / 70); c.beginPath(); c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, s, 0, 7); c.fill(); c.lineWidth = s; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * d * 0.8, 64 + Math.sin(a) * d * 0.8); c.stroke(); }
  });
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mats = {}, list = [];
  const warn = B.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff4020', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending,
    map: canvasTex(64, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(8, 20 + i * 28); c.lineTo(32, 36 + i * 28); c.lineTo(56, 20 + i * 28); c.lineTo(56, 28 + i * 28); c.lineTo(32, 44 + i * 28); c.lineTo(8, 28 + i * 28); c.fill(); } }) })));
  warn.visible = false; warn.renderOrder = 4;
  let credit = null, shown = '';
  if (g.x.screen) {
    const [x, y, z, ry, w, h] = g.x.screen;
    credit = B.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h * 0.3), new THREE.MeshBasicMaterial({ map: canvasTex(320, 72, () => {}), transparent: true, depthWrite: false })));
    credit.position.set(x + Math.sin(ry) * 0.01, y - h * 0.3, z + Math.cos(ry) * 0.01); credit.rotation.y = ry; credit.visible = false; credit.renderOrder = 5;
  }
  return {
    update() {
      const L = g.vars.splats || [];
      while (list.length < L.length && list.length < 60) {
        const s = L[list.length], m = mats[s.c] ||= lit(s.c, { map: tex, alphaTest: 0.5, roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2 });
        const o = B.add(new THREE.Mesh(geo, m)); o.position.set(s.x, 0.03 + list.length * 0.0004, s.z); o.rotation.y = list.length * 2.4; o.scale.setScalar(s.s); list.push(o);
      }
      const W = g.vars.warn; warn.visible = !!W;
      if (W) { warn.position.set(W.x, 0.06, W.z - 3); warn.scale.set(W.w, 1, 8); warn.material.opacity = 0.25 + 0.5 * W.u + 0.1 * Math.sin(S.v.time * 14) * S.opts.flash; }
      if (credit) {
        const t = g.vars.tv === 'tape' ? g.vars.credit || '' : ''; credit.visible = !!t;
        if (t && t !== shown) { shown = t; credit.material.map.redraw((c, w, h) => { c.clearRect(0, 0, w, h); c.font = 'italic bold 34px Georgia, serif'; c.textAlign = 'center'; c.fillStyle = '#000'; c.fillText(t, w / 2 + 2, 48, w - 20); c.fillStyle = '#ffd040'; c.fillText(t, w / 2, 46, w - 20); }); }
      }
    },
    dispose() { tex.dispose(); },
  };
});
