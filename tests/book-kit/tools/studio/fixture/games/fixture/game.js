// A toy game with the usual ?trailer=1 hook, used by the studio tests.
import { LOOK } from './look.js';
const q = new URLSearchParams(location.search), c = document.getElementById('scene');
c.width = innerWidth; c.height = innerHeight;
const probe = document.createElement('canvas').getContext('webgl2'); probe.getExtension('WEBGL_lose_context')?.loseContext();
const gl = c.getContext('webgl2');
const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
const pr = gl.createProgram();
gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}'));
gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; uniform vec2 R; uniform vec4 A; uniform vec3 K; out vec4 o;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 uv=gl_FragCoord.xy/R; vec2 w=uv*vec2(R.x/R.y,1.)+A.yz*.1;
float b=h(floor(w*8.)+A.w); float f=h(floor(w*90.));
vec3 c=mix(vec3(.15,.2,.3),vec3(.8,.6,.4),b)*(.5+uv.y*.8)+(f-.5)*K.y;
float d=length(uv-vec2(.5+.3*sin(A.x*2.),.5)); c=mix(c,vec3(.9,.3,.2),step(d,.12));
c=mix(vec3(.5),c,K.z)*K.x; o=vec4(c,1);}`));
gl.linkProgram(pr); gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 512, 512);
const U = n => gl.getUniformLocation(pr, n);
let t = 0, seed = 0, cam = null, pose = { pos: [0, 1, 5], look: [0, 1, 0], fov: 50 }, log = [];
const game = { p: { x: 0, y: 0, z: 0, yaw: 0 }, get t() { return t; } };
function draw() { gl.viewport(0, 0, c.width, c.height); gl.uniform2f(U('R'), c.width, c.height); gl.uniform4f(U('A'), t, pose.pos[0], pose.pos[1], seed); gl.uniform3f(U('K'), LOOK.gain * (q.get('q') === 'min' ? 0.9 : 1), LOOK.detail, LOOK.contrast); gl.drawArrays(gl.TRIANGLES, 0, 3); }
function tick(dt, speed, show) {
  const before = Math.floor(t * 2); t += dt * speed; const ev = [];
  if (Math.floor(t * 2) > before) { ev.push('beat'); log.push({ t, n: 'tick', v: 0.8 }); }
  game.p.x = Math.sin(t) * 2;
  pose = cam ? cam(dt) : { pos: [0, 1, 5], look: [0, 1, 0], fov: 50 };
  if (show) draw(); return ev;
}
if (q.has('trailer')) window.__TRAILER__ = {
  game, tier: q.get('q'),
  async scene(id, o = {}) {
    if (id === 'broken') throw new Error('no such scene');
    if (o.flaky && !(await fetch(o.flaky)).ok) throw new Error('flaky load');
    t = 0; log = []; cam = null; seed = [...String(id)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 17 + Math.random();
    document.getElementById('hud').hidden = !o.hud; return { id };
  },
  camera(f) { cam = f; }, pose: () => pose,
  step(dt = 1 / 60, speed = 1, draw = true) { return tick(dt, speed, draw); },
  skip(s) { for (let i = 0; i < Math.round(s * 60); i++) tick(1 / 60, 1, false); },
  cues: () => log,
  async mix(cues, sec, rate = 48000) {
    const n = Math.ceil(sec * rate), a = new Int16Array(n * 2);
    for (const k of cues) for (let i = 0; i < 4800; i++) { const j = Math.floor(k.t * rate) + i; if (j < n) a[j * 2] = a[j * 2 + 1] = Math.sin(i * 0.1) * 8000 * (1 - i / 4800); }
    const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 16384) s += String.fromCharCode(...u.subarray(i, i + 16384)); return btoa(s);
  },
  state: () => ({ t, q: q.get('q') }),
};
else { const loop = () => { tick(1 / 60, 1, true); requestAnimationFrame(loop); }; document.body.dataset.screen = 'title'; loop(); }
