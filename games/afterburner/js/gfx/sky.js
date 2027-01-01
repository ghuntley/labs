import { makeAtmosphere, skyDir } from './atmosphere.js';
import { ENV } from './common.js';

export function sunVector(elevDeg, azDeg) {
  const e = (elevDeg * Math.PI) / 180, a = (azDeg * Math.PI) / 180;
  // azimuth 0 = straight ahead (-Z), 90 = right (+X)
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

// Builds the sky LUT and derives matching light colours.
// Units: 1.0 = radiance of a white diffuse surface under irradiance PI, i.e.
// light colours are pre-divided by PI so that diffuse = albedo * light * N.L.
export function buildSky(G, env) {
  const gl = G.gl;
  const atm = makeAtmosphere({ sunI: 22, ...env.atm });
  const sunDir = sunVector(env.sun[0], env.sun[1]);
  const lightDir = env.moon ? sunVector(env.moon[0], env.moon[1]) : sunDir;
  const W = 128, H = 96;
  const data = new Float32Array(W * H * 4);
  const c = [0, 0, 0];
  const grade = env.skyGrade || [1, 1, 1];
  const gain = env.skyGain || 1;
  const amb = [0, 0, 0];
  let wsum = 0;
  const horizon = [0, 0, 0];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const d = skyDir((i + 0.5) / W, (j + 0.5) / H);
    const dd = d[1] < 0.01 ? (() => { const l = Math.hypot(d[0], d[2]) || 1; return [d[0] / l, 0.01, d[2] / l]; })() : d;
    atm.radiance(dd, sunDir, c, env.mie ?? 1);
    const o = (j * W + i) * 4;
    for (let k = 0; k < 3; k++) {
      let v = c[k] * grade[k] * gain + (env.night ? env.night[k] * (1.4 - Math.max(d[1], 0)) : 0);
      data[o + k] = v;
    }
    if (env.skySat !== undefined) {
      const l = lum([data[o], data[o + 1], data[o + 2]]);
      for (let k = 0; k < 3; k++) data[o + k] = Math.max(0, l + (data[o + k] - l) * env.skySat);
    }
    data[o + 3] = 1;
    if (d[1] > 0) {
      const e = ((j + 0.5) / H) * 2 - 1;
      const w = Math.cos(e * e * Math.PI / 2) * d[1] * (e + 0.02);
      for (let k = 0; k < 3; k++) amb[k] += data[o + k] * w;
      wsum += w;
    }
  }
  for (let k = 0; k < 3; k++) amb[k] /= wsum;
  for (let i = 0; i < W; i++) for (let k = 0; k < 3; k++) horizon[k] += data[(H / 2 * W + i) * 4 + k] / W;

  let sunCol = atm.transmit(sunDir[1], env.atm?.altitude ?? 300).map(v => (v / Math.PI) * (env.sunGain || 1));
  if (env.sunTint) sunCol = sunCol.map((v, k) => v * env.sunTint[k]);
  if (env.moonCol) sunCol = env.moonCol.slice();
  const skyAmb = amb.map((v, k) => v * (env.ambGain || 1) * (env.ambTint ? env.ambTint[k] : 1));
  const ga = env.groundAlbedo || [0.2, 0.2, 0.2];
  const gndAmb = ga.map((a, k) => a * (sunCol[k] * Math.max(lightDir[1], 0.05) + skyAmb[k]));
  // fill below-horizon rows with a dim ground haze
  for (let j = 0; j < H / 2; j++) for (let i = 0; i < W; i++) {
    const o = (j * W + i) * 4;
    const t = Math.min(1, ((H / 2 - j) / (H / 2)) * 3);
    for (let k = 0; k < 3; k++) data[o + k] = data[o + k] * (1 - t) + (gndAmb[k] * 0.8 + horizon[k] * 0.25) * t;
  }
  const tex = G.texture(W, H, gl.RGBA16F, { data });
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  return { tex, sunDir: lightDir, trueSun: sunDir, sunCol, skyAmb, gndAmb, horizon, atm };
}

export const SKY_FS = ENV + `
uniform mat4 uInvVP;
uniform vec4 uSunDisc; // rgb, angular size
uniform vec4 uCirrus;  // amount, scale, brightness, stars
uniform sampler2D uNoise;
void main(){
  vec3 d=normalize((uInvVP*vec4(vUv*2.-1.,0.,1.)).xyz);
  vec3 c=skyCol(d);
  float cs=dot(d,uSunDir);
  if(uCirrus.w>0.&&d.y>0.){
    vec3 sp=d*220.; vec3 id=floor(sp); vec3 f=fract(sp)-.5;
    float h=fract(sin(dot(id,vec3(12.9898,78.233,37.719)))*43758.5453);
    float st=step(.985,h)*smoothstep(.35,0.,length(f))*(h-.985)*60.;
    c+=vec3(.8,.9,1.)*st*uCirrus.w*smoothstep(0.,.3,d.y);
  }
  if(d.y>0.&&uCirrus.x>0.){
    vec2 uv=d.xz/(d.y+.12)*uCirrus.y;
    uv=mat2(.8,.6,-.6,.8)*uv;
    vec2 wq=texture(uNoise,uv*.35).rg-.5;
    float n=texture(uNoise,uv*vec2(.35,.8)+wq*.25).r*.55+texture(uNoise,uv*vec2(.8,1.9)+wq*.4+.3).g*.3+texture(uNoise,uv*vec2(1.5,3.)+wq).a*.15;
    float ci=smoothstep(.72-uCirrus.x*.4,.95-uCirrus.x*.3,n)*smoothstep(.02,.3,d.y);
    float ph=.6+2.5*pow(max(cs,0.),6.);
    c=mix(c,c*.7+uSunCol*uCirrus.z*ph*.6+uSkyAmb*.3,ci*.4);
  }
  float r=uSunDisc.w;
  float ang=acos(clamp(cs,-1.,1.));
  float disc=1.-smoothstep(r*.8,r*1.1,ang);
  c+=uSunDisc.rgb*disc*(.75+.25*smoothstep(r,0.,ang))*smoothstep(-.01,.01,d.y);
  o=vec4(c,1.);
}`;
