// Captures the pictures shown on the Construct television from the act's own sets and packs them
// into games/the-matrix/assets/training/tv.webp (two columns of 4:3 tiles, read by view/tv.js).
//   node tests/the-matrix/training/tv.mjs [--q high] [--only skyline,night] [--keep /tmp/tv]
// The city generator is patched in memory for the waterfront skyline and the night traffic.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '../tools/serve.mjs';

const pw = createRequire(import.meta.url)(process.env.PW || '/tmp/pw/node_modules/playwright-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = resolve(import.meta.dirname, '../../..'), GAME = ROOT + '/games/the-matrix', ACT = GAME + '/acts/training/';
const W = 640, H = 480, SS = 1.5, keep = arg('keep', '/tmp/tv'), only = arg('only')?.split(',');
mkdirSync(keep, { recursive: true });

const patch = (src, pairs) => pairs.reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error('patch target missing: ' + a); return s.replace(a, b); }, src);

// A dense downtown on a waterfront at z = SHORE, seen from across the water.
const SHORE = 60;
const waterfront = {
  'city.js': [
    ['HEROES.forEach(', '[].forEach('],
    ['const SPIRE = [110, 380];', 'const SPIRE = [-90, 230];'],
    ['const lim = d < 120 ? 28 + d * 0.5 : 88 + (d - 120) * 0.9;\n  return Math.min(h, lim * (0.8 + r() * 0.25));',
      `const q = Math.hypot(x / 380, (z - 240) / 240), core = 250 * Math.exp(-q * q * 1.3);
  h = Math.max(base, core * (0.45 + r() * 0.8)); if (r() < 0.08) h = Math.max(h, 120 + r() * 100);
  return Math.min(h, 30 + Math.max(0, z - ${SHORE}) * 1.5);`],
    ['if (b.hero) continue;', `if (b.z0 < ${SHORE}) continue;`],
    ['const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (Math.hypot(cx, cz - 20) > radius) continue;', `const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (Math.hypot(cx, cz - 20) > radius || z0 < ${SHORE} - 20) continue;`],
    ['for (let x = -420; x < 420;', 'for (let x = 420; x < 420;'],
    ['for (const [a, b] of [[-1400, -300], [300, 1400]])', 'for (const [a, b] of [])'],
    ['far.flat(-E, -E, E, 0, y); far.flat(-E, 40, E, E, y); far.flat(-E, 0, -300, 40, y); far.flat(300, 0, E, 40, y);',
      `far.flat(-E, ${SHORE}, E, E, y); far.set(hex(0x6a6860), K.trim); far.box(-E, GROUND - 6, ${SHORE} - 12, E, GROUND + 0.5, ${SHORE} + 20);
      for (let x = -700; x < 700; x += R(5, 12)) if (r() < 0.8) tree(far, x, GROUND, ${SHORE} - 6 + R(0, 8), R(1.4, 2.4), 1);`],
    ['if (dist > 150 && r() < 0.04)', 'if (false)'],
  ],
};

const NIGHT_WIN = `cEm=vec3(0.); { float on=step(mix(.5,.9,s1),h2*.5+h1*.4+h3*.3); vec3 lc=mix(vec3(1.,.7,.4),vec3(.7,.88,1.),step(.5,s2));
  float lit=mix(on*win*mix(glassIn,1.,.5)*(1.-frameM*.8)*(1.-blind*.5),mix(.45,.12,s1)*cover,far); cEm=lc*lit*(.3+h1*h1*1.6)*1.3*(.4+.8*smoothstep(.1,1.,gq.y)); }`;
const NIGHT_STREET = `cRough=.5; { float lane=floor(cP.y/3.5), lf=fract(cP.y/3.5)-.5, dir=step(0.,mid); float seg=floor(cP.x/40.+lane*3.7), sf=fract(cP.x/40.+lane*3.7);
  float inLane=step(abs(mid),cS.y*.5-2.);
  float tr=inLane*step(.25,cH(vec2(seg,lane)))*(1.-smoothstep(.05,.12+cPx/3.5,abs(abs(lf)-.22)))*smoothstep(0.,.4,sf)*smoothstep(1.,.6,sf);
  vec3 tc=mix(vec3(1.,.1,.05),vec3(1.,.88,.7),dir); cEm=tc*tr*3.+tc*inLane*.025;
  float lp=length(vec2(fract(cP.x/30.)-.5,(abs(mid)-cS.y*.5+2.)/30.)); cEm+=vec3(1.,.6,.25)*(exp(-lp*lp*40.)*.4+exp(-lp*lp*8.)*.06); }`;
const night = {
  'city.js': [['if (Math.abs(x) < 40) continue;', 'continue;'], ['for (const [a, b] of [[-1400, -300], [300, 1400]])', 'for (const [a, b] of [[-1400, 1400]])']],
  'view/city.js': [
    [/cEm=inner\*gl[^\n]*/.exec(readFileSync(ACT + 'view/city.js', 'utf8'))[0], NIGHT_WIN],
    ['cAlb=mix(cAlb,vec3(.5),max(lanes,cross_)*fk*.7);\n  cRough=.8;', 'cAlb=mix(cAlb,vec3(.5),max(lanes,cross_)*fk*.7);\n  ' + NIGHT_STREET],
    ['cEm=vec3(.5,.4,.28)*w*step(.6,h)*.3;', 'cEm=mix(vec3(1.,.7,.4),vec3(.5,.8,1.),step(.7,h))*w*step(.3,h)*1.2;'],
    ["'tr-city3'", "'tr-city-night'"],
  ],
};

// Each plate: where to load, the lens, and what to change first. Order matches the tiles in view/tv.js.
const PLATES = [
  { name: 'skyline', set: 'tr-jump', patch: waterfront, cam: [60, -95, -560, 0, -12, 250, 35], water: true,
    env: { fog: { color: '#cfdad6', gain: 1.05, density: 0.0004, height: -120, falloff: 0.004, start: 500, max: 0.5, sun: 0.3 }, grade: { strength: 0.3, sat: 1.05, contrast: 1.15 } },
    setup: 'S.model.visible=false; for(const o of V.root.children) if(o.material?.customProgramCacheKey?.()==="tr-rubber") o.visible=false;' },
  { name: 'crowd', ch: 'red-dress', beat: 0, at: 5, cam: 'const p=g.player.pos; return [p[0]+1.5,2.6,p[2]+4,p[0],1.2,p[2]+20,35];',
    setup: 'for(const a of g.actors.values()) if(a===g.player||a.id==="morpheus") a.visible=false;' },
  { name: 'night', set: 'tr-jump', patch: night, cam: [260, -85, 12, 0, -112, 22, 50],
    env: { sun: { dir: [-0.5, 0.8, -0.3], color: '#8090c0', intensity: 0.15, shadow: false }, ambient: { sky: '#30405a', ground: '#201810', intensity: 0.25 },
      fog: { color: '#101828', density: 0.0012, height: -120, falloff: 0.004, start: 40, max: 0.8, sun: 0 }, autoExposure: false, exposure: 0.5, key: 0.05, ev: [0, 0], bloom: 0.25, bloomThreshold: 0.8, grade: { strength: 0.3, sat: 1.1, contrast: 1.1 } },
    setup: `S.model.visible=false; for(const o of V.root.children){ const u=o.material?.uniforms; if(u?.top){ u.top.value.setRGB(.004,.008,.02); u.mid.value.setRGB(.05,.04,.05); u.bot.value.setRGB(.01,.01,.012); u.shade.value.setRGB(.01,.012,.02); u.lit.value.setRGB(.04,.035,.04); u.scol.value.setRGB(0,0,0);} if(o.material?.customProgramCacheKey?.()==="tr-rubber") o.visible=false; }` },
  { name: 'ruins', set: 'tr-desert', cam: [0, 20, 60, 20, 40, 300, 55], env: { exposure: 0.8 },
    setup: 'for(const p of g.props.values()) p.show(false);' },
  { name: 'towers', set: 'tr-pods', cam: [20, -20, 60, -60, 0, 120, 60], env: { exposure: 0.3 } },
  { name: 'fields', set: 'tr-fields', cam: 'const F=await import("/games/the-matrix/acts/training/fields.js"); const p=F.fieldPath(0.8), q=F.lookAhead(F.fieldPath(0.84),0.8); return [...p,...q,60];', env: { exposure: 0.4 } },
];

const srv = await serve(0), base = `http://127.0.0.1:${srv.address().port}`;
const GL = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'];
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: GL });

for (const P of PLATES) {
  if (only && !only.includes(P.name)) continue;
  const page = await browser.newPage({ viewport: { width: W * SS, height: H * SS } });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  page.on('console', m => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 400)); });
  for (const [f, pairs] of Object.entries(P.patch || {})) {
    const body = patch(readFileSync(ACT + f, 'utf8'), pairs);
    await page.route(`**/acts/training/${f}*`, r => r.fulfill({ contentType: 'text/javascript', body }));
  }
  await page.goto(`${base}/games/the-matrix/?trailer=1&q=${arg('q', 'high')}`);
  await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });
  const info = await page.evaluate(async P => {
    const T = window.__TRAILER__, V = T.V;
    if (P.set) await T.sandbox(P.set, { cast: '', bars: false }); else await T.load(P.ch, P.beat, { bars: false });
    const g = T.app.g, S = V.set.S, run = src => new Function('g', 'V', 'T', 'S', `return (async()=>{${src}})()`)(g, V, T, S);
    await T.skip(P.at || 0.3, 0.3);
    if (P.setup) await run(P.setup);
    V.R.setEnv({ vignette: 0, grain: 0, aberration: 0, motionBlur: 0, dof: 0, ...(P.env || {}) }, 0);
    const c = typeof P.cam === 'string' ? await run(P.cam) : P.cam;
    T.lens(() => ({ pos: c.slice(0, 3), look: c.slice(3, 6), fov: c[6], roll: 0, aperture: 0 }));
    await T.step(1 / 20, 30);
    const o = document.getElementById('overlay'); o?.getContext('2d').clearRect(-1e5, -1e5, 2e5, 2e5);
    // Screen height of the waterline.
    const w = new V.THREE.Vector3(0, -121, P.shore).project(V.R.camera);
    return { line: (1 - w.y) / 2 };
  }, { ...P, patch: undefined, shore: SHORE - 12 });
  const png = await page.screenshot({ type: 'png', timeout: 180000 });
  writeFileSync(`${keep}/${P.name}.png`, png); writeFileSync(`${keep}/${P.name}.json`, JSON.stringify(info));
  console.log(P.name, JSON.stringify(info));
  await page.close();
}

// Compose the atlas in the browser, so no image library is needed.
if (PLATES.every(P => existsSync(`${keep}/${P.name}.png`))) {
  const page = await browser.newPage();
  const tiles = PLATES.map(P => ({ src: 'data:image/png;base64,' + readFileSync(`${keep}/${P.name}.png`).toString('base64'), water: !!P.water, ...JSON.parse(readFileSync(`${keep}/${P.name}.json`, 'utf8')) }));
  const out = await page.evaluate(async ({ tiles, W, H }) => {
    const A = document.createElement('canvas'); A.width = W * 2; A.height = H * Math.ceil(tiles.length / 2); const ax = A.getContext('2d');
    for (const [i, t] of tiles.entries()) {
      const im = new Image(); im.src = t.src; await im.decode();
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, W, H);
      if (t.water) {
        // Open water in front of the shore, mirroring the skyline through ripples.
        const y0 = Math.round(t.line * H), d = x.getImageData(0, 0, W, H), s = d.data.slice(), o = d.data;
        let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const N = Array.from({ length: 4096 }, rnd), nz = (a, b) => { const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, at = (p, q) => N[((q & 63) << 6) | (p & 63)]; const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv; };
        for (let y = y0; y < H; y++) {
          const k = (y - y0) / (H - y0), depth = 1 / (k + 0.12);
          for (let X = 0; X < W; X++) {
            const wx = (X - W / 2) / W * depth * 6, wz = depth * 9;
            const n = nz(wx * 2 + 50, wz * 3) * 0.6 + nz(wx * 5 + 20, wz * 8) * 0.4 - 0.5;
            const sy = Math.max(0, Math.min(y0 - 1, Math.round(y0 - (y - y0) * 1.15 + n * (6 + k * 90))));
            const sx = Math.max(0, Math.min(W - 1, Math.round(X + n * (2 + k * 16))));
            const a = (sy * W + sx) * 4, b = (y * W + X) * 4, f = Math.max(0.15, 0.55 - k * 0.35 + n * 0.3), sh = (0.9 + n * 0.5) * Math.min(1, 0.6 + (y - y0) / 10);
            o[b] = (s[a] * f + 30 * (1 - f)) * sh; o[b + 1] = (s[a + 1] * f + 58 * (1 - f)) * sh; o[b + 2] = (s[a + 2] * f + 66 * (1 - f)) * sh;
          }
        }
        x.putImageData(d, 0, 0);
      }
      ax.drawImage(c, (i % 2) * W, Math.floor(i / 2) * H);
    }
    return [A.toDataURL('image/webp', 0.86), A.toDataURL('image/jpeg', 0.85)];
  }, { tiles, W, H });
  writeFileSync(GAME + '/assets/training/tv.webp', Buffer.from(out[0].split(',')[1], 'base64'));
  writeFileSync(`${keep}/atlas.jpg`, Buffer.from(out[1].split(',')[1], 'base64'));
  console.log('wrote assets/training/tv.webp');
}
await browser.close(); srv.close();
