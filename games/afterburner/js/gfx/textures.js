import { NOISE, NOISE3 } from './common.js';

// Tileable ocean slopes from a Phillips-like spectrum, inverse FFT on the CPU.
function oceanTexture(G, n = 256) {
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
  const re = new Float32Array(n * n), im = new Float32Array(n * n);
  const L = 120, wind = 9, g = 9.81, Lw = (wind * wind) / g;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const kx = ((i < n / 2 ? i : i - n) * 2 * Math.PI) / L, kz = ((j < n / 2 ? j : j - n) * 2 * Math.PI) / L;
    const k = Math.hypot(kx, kz);
    if (k === 0) continue;
    const dir = (kx * 0.8 + kz * 0.6) / k;
    let p = (Math.exp(-1 / (k * Lw) ** 2) / k ** 4) * (0.15 + 0.85 * dir * dir) * Math.exp(-((k * 0.25) ** 2));
    p = Math.sqrt(p / 2) * (1 + k * 0.25);
    re[j * n + i] = gauss() * p; im[j * n + i] = gauss() * p;
  }
  const fft = (r, m, off, st) => {
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) { const a = off + i * st, b = off + j * st; [r[a], r[b]] = [r[b], r[a]]; [m[a], m[b]] = [m[b], m[a]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = off + (i + k) * st, b = off + (i + k + len / 2) * st;
          const xr = r[b] * cr - m[b] * ci, xi = r[b] * ci + m[b] * cr;
          r[b] = r[a] - xr; m[b] = m[a] - xi; r[a] += xr; m[a] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  };
  for (let j = 0; j < n; j++) fft(re, im, j * n, 1);
  for (let i = 0; i < n; i++) fft(re, im, i, n);
  let sd = 0; for (const v of re) sd += v * v; sd = Math.sqrt(sd / re.length);
  const at = (i, j) => re[((j + n) % n) * n + ((i + n) % n)] / sd;
  // sharpen crests a little
  const H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = at(i, j); H[j * n + i] = v + 0.18 * (v * v - 1); }
  const h = (i, j) => H[((j + n) % n) * n + ((i + n) % n)];
  let ss = 0; const S = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = h(i + 1, j) - h(i - 1, j), y = h(i, j + 1) - h(i, j - 1);
    S[(j * n + i) * 2] = x; S[(j * n + i) * 2 + 1] = y; ss += x * x + y * y;
  }
  ss = Math.sqrt(ss / (n * n * 2));
  const px = new Uint8Array(n * n * 4);
  const q = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0; k < n * n; k++) {
    px[k * 4] = q(0.5 + (S[k * 2] / ss) * 0.16); px[k * 4 + 1] = q(0.5 + (S[k * 2 + 1] / ss) * 0.16);
    px[k * 4 + 2] = q(0.5 + H[k] * 0.18); px[k * 4 + 3] = 255;
  }
  return G.mip(G.texture(n, n, G.gl.RGBA8, { data: px, wrap: 'repeat', mips: true, aniso: 8 }));
}

// Shared tileable noise and detail textures, generated once.
export function makeTextures(G, size = 512) {
  const gl = G.gl;
  const out = { water: oceanTexture(G, 256) };
  const bake = (name, fs, n = size) => {
    const rt = G.target(n, n, gl.RGBA8, { wrap: 'repeat', mips: true, aniso: 8 });
    const p = G.pass(NOISE + `#define E (1./${n}.)\n` + fs, '', name);
    G.bind(rt); p.use(); G.fullscreen();
    gl.deleteProgram(p.p);
    G.mip(rt.color);
    out[name] = rt;
  };
  bake('noise', `
void main(){
  float a=fbm(vUv,4,7,1), b=fbm(vUv,8,6,20);
  vec2 w=worley(vUv*8.,8,3), w2=worley(vUv*16.,16,4);
  float c=1.-clamp(w.x*.7+w2.x*.4,0.,1.);
  float d=fbm(vUv,32,4,50);
  o=clamp(vec4(a*.9+.5,b*.9+.5,c,d*.9+.5),0.,1.);
}`);
  // Fractured rock: rg = slope, b = height, a = grain.
  bake('rock', `
float hgt(vec2 uv){
  vec2 w=vec2(fbm(uv,4,3,11),fbm(uv,4,3,12))*.06;
  float a=0.,b=.5; int per=4; float wt=1.;
  for(int i=0;i<7;i++){
    float g=gnoise((uv+w)*float(per),per,i+70);
    float r=1.-abs(g)*2.; r=max(r,0.); r*=r;
    a+=b*mix(g+.3,r,.65)*(.4+.6*wt); wt=clamp(r*1.5,0.,1.); b*=.52; per*=2;
  }
  // blocky fractures
  vec2 c=worley((uv+w*1.5)*vec2(10.,10.),10,9);
  a-=.04*smoothstep(.2,0.,c.y-c.x)*smoothstep(0.,.4,gnoise(uv*6.,6,5));
  return a;
}
void main(){
  float h=hgt(vUv), hx=hgt(vUv+vec2(E,0)), hy=hgt(vUv+vec2(0,E));
  vec2 s=vec2(hx-h,hy-h)/E*.035;
  o=vec4(clamp(s*.5+.5,0.,1.),clamp((h-.45)*1.6+.5,0.,1.),clamp(fbm(vUv,48,3,90)+.5,0.,1.));
}`);
  // Tree crowns seen from above: rg = slope, b = crown mask height, a = per-crown tint.
  bake('canopy', `
vec3 crowns(vec2 uv,float per,int seed){
  vec2 x=uv*per; ivec2 i=ivec2(floor(x)); vec2 f=fract(x); vec3 best=vec3(0);
  for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){
    ivec2 id=wrapi(i+ivec2(a,b),int(per)); vec2 r=h2(id+seed*31); float t=h1(id+seed*57+5);
    vec2 d=vec2(a,b)+.15+.7*r-f; float rad=.55+.35*t;
    float v=1.-dot(d,d)/(rad*rad);
    if(v>0.){ v=sqrt(v)*(.6+.4*t); if(v>best.x)best=vec3(v,t,0.); }
  }
  return best;
}
vec3 both(vec2 uv){ vec3 a=crowns(uv,16.,1), b=crowns(uv+.37,27.,2); b.x*=.8; vec3 c=a.x>b.x?a:b; c.x*=.8+.5*(fbm(uv,64,2,8)+.5)*.6; return c; }
void main(){
  vec3 c=both(vUv); float hx=both(vUv+vec2(E*1.5,0)).x, hy=both(vUv+vec2(0,E*1.5)).x;
  vec2 s=vec2(hx-c.x,hy-c.x)/(E*1.5)*.012;
  o=vec4(clamp(s*.5+.5,0.,1.),clamp(c.x,0.,1.),c.y);
}`, Math.min(size, 512));
  return out;
}

// 3D value noise volume for clouds, smoke and fire.
// r = billowy Perlin-Worley, g = mid Worley, b = fine Worley, a = plain fbm.
export function makeVolume(G, n = 64) {
  const gl = G.gl;
  const vol = G.texture3D(n, n, n, gl.RGBA8, null, { mips: true });
  const p = G.pass(NOISE + NOISE3 + `
uniform float uZ;
float wf(vec3 p,int per){ return 1.-clamp(worley3(p*float(per),per),0.,1.); }
void main(){
  vec3 p=vec3(vUv,uZ);
  float pn=0.,a=.5,t=0.; int per=4;
  for(int i=0;i<5;i++){ pn+=a*gnoise3(p*float(per),per); t+=a; a*=.5; per*=2; }
  pn=clamp(pn/t*1.5+.5,0.,1.);
  float w0=wf(p,4), w1=wf(p,8), w2=wf(p,16), w3=wf(p,${n >= 64 ? 32 : 16});
  float wsum=w0*.625+w1*.25+w2*.125;
  float pw=clamp(wsum+(pn-.5)*.9,0.,1.);
  pw=clamp((pw-.25)/.7,0.,1.);
  float g=clamp(((w1*.6+w2*.28+w3*.12)-.2)/.75,0.,1.);
  float b=clamp(((w2*.6+w3*.4)-.2)/.75,0.,1.);
  o=vec4(pw,g,b,pn);
}`, '', 'volume');
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.viewport(0, 0, n, n);
  p.use();
  for (let z = 0; z < n; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, vol.tex, 0, z);
    p.set('uZ', (z + 0.5) / n);
    G.fullscreen();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fb);
  gl.deleteProgram(p.p);
  G.mip(vol);
  return vol;
}
