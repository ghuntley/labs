// Custom drawing for the London act. Only ever called inside g.gfx() or Game.draw().
import { veil, scrap, glowMat, blocks } from '../fall/fx.js';
export { veil, scrap, glowMat, blocks };

// A soft additive cone hanging down from its origin.
export function beam(kit, len = 8, r0 = 0.08, r1 = 1.2, color = [1, 1, 1]) {
  const { THREE } = kit, geo = new THREE.CylinderGeometry(r0, r1, len, 14, 1, true); geo.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(...color) }, uT: kit.G.uTime },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float l = vUv.y * vUv.y * (1.0 - smoothstep(0.96, 1.0, vUv.y));
      float n = 0.75 + 0.25 * sin(vUv.y * 9.0 + uT * 0.8 + vUv.x * 12.0); gl_FragColor = vec4(uC * f * l * n * smoothstep(0.5, 3.0, length(vV)), 1.0); }` }));
  m.renderOrder = 7; return m;
}

// The light show in the `rave` set. st: { k, hue, strobe }
export function lightshow(g, st, bpm = 136) {
  const spb = 60 / bpm, PAL = [['#ff2040', [1, 0.15, 0.3]], ['#3060ff', [0.3, 0.45, 1.4]], ['#30ff70', [0.3, 1.2, 0.5]], ['#ff30c0', [1.2, 0.3, 1.1]], ['#ffb020', [1.3, 0.9, 0.3]]];
  const L = [0, 1, 2].map(i => g.light([0, 3.5, -1], PAL[i][0], 1.5, 11));
  g.every(() => {
    const t = g.time / spb, bar = Math.floor(t / 8), pulse = Math.exp(-(t % 1) * 3);
    L.forEach((l, i) => { const a = g.time * 0.8 + i * 2.1; l.p = [Math.sin(a) * 3.5, 3.2, -1 + Math.cos(a * 0.7) * 3]; l.c = PAL[(bar + i * 2 + (st.hue || 0)) % PAL.length][0]; l.i = (0.8 + pulse * 1.4) * (st.k ?? 1); });
  });
  g.gfx(kit => {
    const { THREE } = kit, low = kit.q.mat < 2, beams = [];
    const n = low ? 6 : 12;
    for (let i = 0; i < n; i++) { const b = kit.add(beam(kit, 7, 0.1, 1.1)); b.position.set(-4.5 + (i % 4) * 3, 3.8, -5 + (Math.floor(i / 4) % 3) * 4 * (low ? 1.5 : 1)); beams.push(b); }
    // lasers fanning from the booth
    const lasers = [], lm = new THREE.MeshBasicMaterial({ color: 0x30ff60, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const fan = kit.add(new THREE.Group()); fan.position.set(0, 4.3, -7.6);
    for (let i = 0; i < (low ? 5 : 9); i++) { const geo = new THREE.BoxGeometry(0.02, 0.02, 16).translate(0, 0, 8); const l = new THREE.Mesh(geo, lm); l.userData.a = (i / ((low ? 5 : 9) - 1) - 0.5) * 1.6; fan.add(l); lasers.push(l); }
    // the projection behind the DJ
    const proj = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(7, 2.7), new THREE.ShaderMaterial({ uniforms: { uT: kit.G.uTime, uB: { value: 0 }, uC: { value: new THREE.Color(1, 1, 1) }, uK: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float uT, uB, uK; uniform vec3 uC; varying vec2 vUv;
        void main(){ vec2 p = (vUv - .5) * vec2(2.6, 1.0); float r = length(p), a = atan(p.y, p.x);
        float s = sin(r * 18.0 - uT * 5.0 + sin(a * 6.0 + uT) * 1.5); float s2 = sin(a * 8.0 - uT * 1.3 + r * 6.0);
        float v = smoothstep(0.2, 0.9, s * 0.6 + s2 * 0.5); vec3 c = mix(uC * 0.25, mix(uC, vec3(1.0), 0.55), v) * (0.7 + uB * 0.8);
        gl_FragColor = vec4(c * 1.6 * uK, 1.0); }` })));
    proj.position.set(0, 3.25, -7.96);
    // tiles that wink on the floor
    const tm = [];
    for (let i = 0; i < 3; i++) {
      const list = []; for (let j = 0; j < 12; j++) list.push([0.94, 0.01, 0.94, -4.5 + ((j * 7 + i * 3) % 10), 0.012, -5 + ((j * 5 + i * 2) % 9), [1, 1, 1]]);
      const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }); kit.add(blocks(kit, list, m)); tm.push(m);
    }
    // a crowd of raised arms far off in the haze, for depth
    const crowd = [0, 1].map(j => {
      const S_ = kit.screen(11, 2.75, 1024), x = S_.ctx; let q = 7 + j * 13; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647);
      x.fillStyle = x.strokeStyle = '#000'; x.lineCap = 'round'; x.lineJoin = 'round';
      for (let i = 0; i < 26; i++) {
        const px = i * 40 + R() * 30, py = 120 + R() * 40;
        x.beginPath(); x.ellipse(px, py, 12, 15, 0, 0, 7); x.fill(); x.beginPath(); x.roundRect(px - 24, py + 18, 48, 140, 16); x.fill(); x.fillRect(px - 6, py + 8, 12, 16);
        for (const sg of [-1, 1]) if (R() < 0.6) { const ex = px + sg * (34 + R() * 14), ey = py + 10 - R() * 30, hx = ex + sg * (R() * 16 - 8), hy = ey - 40 - R() * 20; x.lineWidth = 11; x.beginPath(); x.moveTo(px + sg * 18, py + 28); x.lineTo(ex, ey); x.lineTo(hx, hy); x.stroke(); x.beginPath(); x.arc(hx, hy, 7, 0, 7); x.fill(); }
      }
      S_.tex.needsUpdate = true; const m = S_.mesh.material; m.transparent = true; m.alphaTest = 0.4; m.side = THREE.DoubleSide; m.color.setRGB(0, 0, 0);
      S_.mesh.position.set(j ? 0.4 : 0, 1.3, -5.7 + j * 0.7); return S_.mesh;
    });
    const b0 = kit.G.uBake2.value.clone(), c = new THREE.Color();
    return {
      update: () => {
        const t = g.time / spb, bar = Math.floor(t / 8), pulse = Math.exp(-(t % 1) * 3), k = st.k ?? 1, calm = kit.view.motion ?? 1;
        beams.forEach((b, i) => { const P = PAL[(bar + (i % 2) * 2 + (st.hue || 0)) % PAL.length][1], e = (0.12 + 0.25 * pulse * (0.4 + 0.6 * calm)) * k * ((i + Math.floor(t)) % 3 ? 1 : 0.4);
          b.material.uniforms.uC.value.setRGB(P[0] * e, P[1] * e, P[2] * e); b.rotation.set(Math.sin(g.time * 0.9 + i) * 0.6, 0, Math.cos(g.time * 0.7 + i * 1.7) * 0.6); });
        fan.visible = bar % 2 === 1 && k > 0.5; fan.rotation.x = 0.12 + Math.sin(g.time) * 0.08; lm.color.setRGB(0.3 * k * 2, 2 * k, 0.6 * k);
        lasers.forEach(l => { l.rotation.y = l.userData.a * (0.6 + 0.4 * Math.sin(g.time * 1.3)); });
        const P = PAL[(bar + (st.hue || 0)) % PAL.length][1]; c.setRGB(...P);
        proj.material.uniforms.uC.value.copy(c); proj.material.uniforms.uB.value = pulse * calm; proj.material.uniforms.uK.value = 0.4 + 0.6 * k;
        tm.forEach((m, i) => { const Q = PAL[(bar + i) % PAL.length][1], e = (Math.floor(t) % 3 === i ? pulse : 0.1) * 0.5 * k; m.color.setRGB(Q[0] * e, Q[1] * e, Q[2] * e); });
        crowd.forEach((m, j) => { m.position.y = 1.25 + Math.abs(Math.sin(t * Math.PI + j)) * 0.08; m.position.x = (j ? 0.4 : 0) + Math.sin(t * Math.PI * 0.5 + j * 2) * 0.06; });
        kit.G.uBake2.value.setRGB(b0.r * (0.5 + P[0]) * k, b0.g * (0.5 + P[1]) * k, b0.b * (0.5 + P[2]) * k);
      },
      dispose: () => { kit.G.uBake2.value.copy(b0); scrap(kit); },
    };
  });
  return st;
}

// The faded face painted on the west wall of the `lockup`.
export function mural(g) {
  g.gfx(kit => {
    const S_ = kit.screen(2.6, 3.0, 512, true), x = S_.ctx, w = 512, h = S_.canvas.height; let q = 11; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    const blob = (cx, cy, rx, ry, c, a = 1, rot = 0) => { x.save(); x.globalAlpha = a; x.translate(cx, cy); x.rotate(rot); x.scale(1, ry / rx); const gr = x.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, c); gr.addColorStop(0.6, c); gr.addColorStop(1, c + '00'); x.fillStyle = gr; x.fillRect(-rx, -rx, rx * 2, rx * 2); x.restore(); };
    const line = (pts, c, lw, a = 1) => { x.save(); x.globalAlpha = a; x.strokeStyle = c; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(...pts[0]); if (pts.length === 3) x.quadraticCurveTo(...pts[1], ...pts[2]); else for (const p of pts.slice(1)) x.lineTo(...p); x.stroke(); x.restore(); };
    for (let i = 0; i < 40; i++) blob(256 + (R() - 0.5) * 300, 300 + (R() - 0.5) * 380, 60 + R() * 70, 60 + R() * 80, ['#3e4a66', '#4a5674', '#5a5470'][i % 3], 0.5);
    blob(256, 280, 150, 230, '#8a6a3a', 0.9);
    blob(256, 520, 170, 90, '#5a4a5e', 0.9);
    for (let i = 0; i < 70; i++) { const sx = 130 + R() * 250, d = (sx - 256) * 0.5; line([[256 + d * 0.4, 110 + R() * 30], [sx + d * 0.6, 250], [sx + d * 0.5 + (R() - 0.5) * 40, 420 + R() * 100]], ['#b08a4a', '#c8a060', '#7a5a30', '#a07a40'][i % 4], 4 + R() * 10, 0.6); }
    blob(256, 400, 40, 70, '#a07a5c'); blob(256, 380, 40, 30, '#6a4a38', 0.6);
    blob(256, 270, 88, 122, '#c09a78'); blob(295, 280, 50, 110, '#8a6448', 0.6); blob(225, 250, 45, 70, '#d8b490', 0.5);
    for (const s of [-1, 1]) {
      const ex = 256 + s * 36; blob(ex, 262, 26, 16, '#7a5440', 0.6);
      x.fillStyle = '#d8c8b0'; x.beginPath(); x.ellipse(ex, 264, 15, 6.5, 0, 0, 7); x.fill(); x.fillStyle = '#3a4a5a'; x.beginPath(); x.arc(ex, 264, 6, 0, 7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(ex, 264, 2.6, 0, 7); x.fill();
      line([[ex - 17, 265], [ex, 252], [ex + 17, 265]], '#3a2a24', 3); line([[ex - 20, 246], [ex, 236], [ex + 20, 244]], '#6a4a2a', 5, 0.8);
      blob(256 + s * 48, 310, 24, 18, '#b06a58', 0.3);
    }
    line([[262, 262], [272, 305], [258, 312]], '#7a5440', 4, 0.7); blob(256, 300, 8, 20, '#e0c0a0', 0.4);
    x.fillStyle = '#8a4a44'; x.beginPath(); x.moveTo(232, 338); x.quadraticCurveTo(256, 326, 280, 338); x.quadraticCurveTo(256, 354, 232, 338); x.fill(); line([[232, 338], [256, 342], [280, 338]], '#4a2420', 2.5);
    line([[180, 290], [200, 380], [256, 392]], '#5a3e30', 3, 0.5); line([[332, 290], [312, 380], [256, 392]], '#5a3e30', 3, 0.5);
    for (let i = 0; i < 40; i++) { const t = R(); line([[200 + t * 60, 130], [260 + t * 80, 150 + R() * 40], [330 + R() * 30, 220 + R() * 80]], ['#c8a060', '#b08a4a', '#8a6a3a'][i % 3], 5 + R() * 8, 0.7); }
    for (let i = 0; i < 25; i++) line([[230, 135], [170 + R() * 20, 170], [165 + R() * 20, 260 + R() * 80]], ['#c8a060', '#a07a40'][i % 2], 5 + R() * 8, 0.7);
    // wear it away
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2500; i++) { x.globalAlpha = R() * 0.35; x.fillRect(R() * w, R() * h, 1 + R() * 5, 1 + R() * 7); }
    for (let i = 0; i < 30; i++) blob(R() * w, R() * h, 30 + R() * 60, 40 + R() * 80, '#000000', 0.25);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    const m = S_.mesh.material; m.transparent = true; m.opacity = 0.95; m.depthWrite = false; m.roughness = 0.95; S_.tex.needsUpdate = true;
    S_.mesh.position.set(-3.78, 1.6, -1.2); S_.mesh.rotation.y = Math.PI / 2;
    return { dispose: () => scrap(kit) };
  });
}
