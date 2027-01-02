// Saves the scene-linear frames and grade settings of benchmark shots, for fit_grade.py.
//   node tests/the-hangover/render/dump_grade.mjs <shots.json> <out dir> [regex]
// Shots use the fields of the benchmark kit. The fitted grade is switched off while dumping.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/chrome.mjs';

// Shared by the browser and --check. Returns a function that is true once the trigger has happened.
function trigger(s, g) {
  const seen = new Set(), held = [];
  const prev = g.spy;
  g.spy = e => { prev?.(e); if (e.type === 'line') seen.add(e.line.id).add('@' + e.line.who); if (e.type === 'effect') { seen.add('!' + e.name); held.push(e); } };
  const body = () => [...g.actors.values()];
  const f = s.line ? () => g.line?.id === s.line || seen.has(s.line)
    : s.who ? () => g.line?.who === s.who || seen.has('@' + s.who)
    : s.game ? () => g.ui.game?.kind === s.game
    : s.fx ? () => seen.has('!' + s.fx)
    : s.clip ? () => body().some(a => a.act?.clip === s.clip)
    : s.play ? () => !g.cine && !g.loading && g.jobs.some(j => j.bot)
    : s.until ? new Function('g', `try { return !!(${s.until}); } catch { return false; }`) : null;
  return { f, held, at: s.at ?? (f ? 0.8 : 3) };
}

async function stage({ s, src }) {
  const hud = false;
  const c = window.__capture, V = c.view;
  c.camera(null); c.frozen = false; c.direct = null; V.faults.length = 0;
  const o = { scene: s.scene || 0, hud: !!(s.hud ?? hud), seed: s.seed ?? 7 };
  if (s.sb) await c.sandbox(s.sb, o); else await c.open(s.ch, o);
  const g = c.g, k = g.index, T = new Function(`return (${src})`)()(s, g);
  const gone = () => g.index !== k || g.state !== 'play';
  if (T.f) {
    let hit = T.f(g);
    if (!hit) await c.skipTo(400, () => (hit = T.f(g)) || gone());
    if (!hit) throw new Error('trigger never reached');
  }
  const live = Math.min(T.at, s.live ?? (s.fx ? 2 : 1));
  if (T.at > live) await c.skipTo(T.at - live, gone);
  const body = id => g.find(id, true) || [...g.actors.values()].find(a => a.who === id || a.creature === id) || [...g.things.values()].find(t => t.model === id || (id === 'car' && t.vehicle));
  if (s.play) { g.auto = false; g.input.clear(); }
  if (s.eval) await new Function('g', 'V', 'c', `return (async () => { ${s.eval} })()`)(g, V, c);
  if (s.frame) { const [who, kind, q = {}] = s.frame; g.cam.frame(body(who), kind, { ...q, push: 0 }); }
  if (s.cam) c.camera(s.cam.slice(0, 3), s.cam.slice(3, 6), s.cam[6] || 45, s.cam[7] || 0);
  if (s.face) {
    const [id, ang = 0.35, d = 1.5, fov = 20] = s.face, b = body(id);
    if (!b) throw new Error('nobody called ' + id);
    const e = b.eye, h = b.heading + ang, look = [e[0], e[1] - 0.06, e[2]];
    c.camera([e[0] + Math.sin(h) * d, e[1] + 0.02, e[2] + Math.cos(h) * d], look, fov, 0.5);
    if (g.cam.direct) g.cam.direct({ subject: b });
    for (const o of g.actors.values()) if (o !== b && !o.ride?.socket && Math.hypot(o.pos[0] - (e[0] + Math.sin(h) * d * 0.6), o.pos[2] - (e[2] + Math.cos(h) * d * 0.6)) < d * 0.55) o.visible = false;
  }
  if (s.on) {
    const [id, r, u, f, lu, lf = 0, fov = 45, blur = 0] = s.on, b = body(id);
    if (!b) throw new Error('nobody called ' + id);
    c.camera(() => ({ pos: b.at(r, u, f), look: b.at(0, lu, lf), fov, roll: 0, blur, focus: Math.hypot(r, u - lu, f - lf), jolt: [0, 0, 0] }));
  }
  // Effects fired while skipping still have to be seen.
  if (s.fx) g.events.push(...T.held.filter(e => !g.events.includes(e)));
  c.frozen = true; await c.warm(0.1); await c.settle(); await c.warm(0.5); await c.settle();
  c.frozen = false;
  if (live > 0) await c.warm(live);
  await c.settle();
  c.frozen = true;
  if (!s.raw) { g.fx.fade = 0; g.fx.flash = 0; }
  return dump();
}

async function dump() {
  const c = window.__capture, R = c.view.R, THREE = R.THREE;
  await c.still(2);
  const P=R.post, r=R.renderer, W=160, H=90;
  const m=new THREE.ShaderMaterial({vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 vUv; uniform sampler2D t; void main(){vec3 a=vec3(0.); for(int i=0;i<4;i++)for(int j=0;j<4;j++) a+=min(texture2D(t,vUv+(vec2(float(i),float(j))-1.5)/vec2(640.,360.)).rgb,vec3(60.)); gl_FragColor=vec4(a/16.,1.);}',uniforms:{t:{value:P.src.texture}},depthTest:false});
  const rt=new THREE.WebGLRenderTarget(W,H,{type:THREE.FloatType,depthBuffer:false});
  const ac=r.autoClear; r.autoClear=false; P.pass(m,rt); r.autoClear=ac; r.setRenderTarget(null);
  const buf=new Float32Array(W*H*4); r.readRenderTargetPixels(rt,0,0,W,H,buf);
  const e=new Uint16Array(4); r.readRenderTargetPixels(P.e[P.ei],0,0,1,1,e);
  const ch=new Uint16Array(256); r.readRenderTargetPixels(P.m3,0,0,8,8,ch);
  rt.dispose(); m.dispose();
  const f=THREE.DataUtils.fromHalfFloat; const C=[0,0,0]; for(let i=0;i<64;i++)for(let k=0;k<3;k++)C[k]+=f(ch[i*4+k]);
  const u=P.u, g=k=>{const v=u[k].value; return v.toArray?v.toArray():v;};
  const U={}; for(const k of ['uExp','uSat','uCon','uVig','uTint','uLift','uGamma','uGain','uShad','uHigh','uFx','uFx2','uBlack','uTone']) U[k]=g(k);
  const rgb=new Float32Array(W*H*3); for(let i=0;i<W*H;i++){rgb[i*3]=buf[i*4];rgb[i*3+1]=buf[i*4+1];rgb[i*3+2]=buf[i*4+2];}
  let s=''; const b=new Uint8Array(rgb.buffer); for(let i=0;i<b.length;i+=8192) s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));
  return {look:R.lookId, place:c.g.placeId, U, E:[...e].map(f), C, adapt:P.p.adapt, adapt2:P.p.adapt2, sub:P.p.sub, shot:R.shotInfo, data:btoa(s)};
}

const [file, out, only] = process.argv.slice(2);
const list = JSON.parse(readFileSync(file, 'utf8')).filter(s => !only || new RegExp(only).test(s.id));
mkdirSync(out, { recursive: true });
const server = await serve(0), browser = await launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(`http://127.0.0.1:${server.address().port}/games/the-hangover/?capture&q=high`);
await page.waitForFunction(() => window.__capture?.ready, null, { timeout: 240000 });
await page.evaluate(() => { window.__capture.view.R.tuning.on.gradeFit = false; });
for (const s of list) {
  if (existsSync(`${out}/${s.id}.json`)) continue;
  try {
    const r = await page.evaluate(`(${stage})(${JSON.stringify({ s, src: trigger.toString() })}).catch(e => ({ err: e.message }))`.replace('return dump();', `return (${dump})();`));
    if (r.err) throw new Error(r.err);
    writeFileSync(`${out}/${s.id}.f32`, Buffer.from(r.data, 'base64')); delete r.data;
    writeFileSync(`${out}/${s.id}.json`, JSON.stringify(r)); console.log(s.id, r.look);
  } catch (e) { console.log('FAIL', s.id, e.message); }
}
await browser.close(); server.close();
