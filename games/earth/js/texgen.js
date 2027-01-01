// Tileable noise textures generated once on the GPU.
import { program, texture, FULLSCREEN_VS } from './gl.js';

const NOISE = `
vec3 h33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float gnoise(vec3 p, float per){
  vec3 i = floor(p), f = fract(p); vec3 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  #define G(o) dot(h33(mod(i+o, per))*2.0-1.0, f-o)
  float a = mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x), mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x), u.y);
  float b = mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x), mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x), u.y);
  return mix(a,b,u.z);
}
float worley(vec3 p, float per){
  vec3 i = floor(p), f = fract(p); float d = 1.0;
  for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){
    vec3 o = vec3(x,y,z); vec3 c = o + h33(mod(i+o,per)) - f; d = min(d, dot(c,c));
  }
  return sqrt(d);
}
float fbm(vec3 p, float per, int n){ float s=0.0,a=0.5; for(int i=0;i<n;i++){ s+=a*gnoise(p*per+float(i)*7.0,per); per*=2.0; a*=0.5;} return s; }
`;

const DETAIL_FS = NOISE + `
in vec2 vUv; out vec4 o;
void main(){
  vec3 p = vec3(vUv, 0.37);
  float grain = fbm(p, 8.0, 6)*2.2 + 0.5;
  float w1 = 1.0 - worley(p*12.0, 12.0), w2 = 1.0 - worley(p*24.0+3.0, 24.0);
  float clump = clamp((w1*0.6 + w2*0.4 + fbm(p,16.0,3)*0.5 - 0.47)*1.8+0.5, 0.0, 1.0);
  vec3 q = p + vec3(fbm(p,4.0,3)*0.08);
  float ridge = 0.0, a = 0.5, per = 6.0;
  for (int i=0;i<5;i++){ float n = 1.0-abs(gnoise(q*per+float(i)*3.0, per)*1.6); ridge += n*n*a; per*=2.0; a*=0.5; }
  float strata = clamp((ridge-0.57)*1.5+0.5, 0.0, 1.0);
  float cells = clamp(((1.0-worley(p*32.0,32.0))*1.1 + fbm(p,32.0,2)*0.4-0.53)*1.4+0.5, 0.0, 1.0);
  o = vec4(clamp(grain,0.0,1.0), clump, strata, cells);
}`;

const VOL_FS = NOISE + `
in vec2 vUv; uniform float uZ; out vec4 o;
float wfbm(vec3 p, float f){ return (1.0-worley(p*f,f))*0.625 + (1.0-worley(p*f*2.0,f*2.0))*0.25 + (1.0-worley(p*f*4.0,f*4.0))*0.125; }
void main(){
  vec3 p = vec3(vUv, uZ);
  float pf = clamp(fbm(p, 4.0, 4)*1.6+0.5, 0.0, 1.0);
  float w = wfbm(p, 4.0);
  float wn0 = clamp((w-0.25)/0.6, 0.0, 1.0); float wn = clamp((wn0-0.365)*1.5+0.5,0.0,1.0);
  // Perlin-Worley: billowy perlin
  float pw = clamp(wn0 + pf*(1.0-wn0)*0.9 - 0.25, 0.0, 1.0);
  pw = clamp((pw-0.43)*1.6+0.5, 0.0, 1.0);
  float w2 = clamp(((1.0-worley(p*8.0,8.0))*0.6 + (1.0-worley(p*16.0,16.0))*0.4 - 0.2)/0.65*1.5-0.14, 0.0, 1.0);
  float hi = clamp(fbm(p+0.31, 8.0, 3)*1.8+0.5, 0.0, 1.0);
  o = vec4(pw, wn, w2, hi);
}`;

export function makeDetail(gl, size = 512) {
  const t = texture(gl, size, size, { wrap: gl.REPEAT, mips: true, aniso: 4 });
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, size, size);
  const p = program(gl, FULLSCREEN_VS, DETAIL_FS).use();
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(p.p);
  return t;
}
export function makeVolume(gl, size = 64) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, t);
  gl.texStorage3D(gl.TEXTURE_3D, Math.log2(size) + 1, gl.RGBA8, size, size, size);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.viewport(0, 0, size, size);
  const p = program(gl, FULLSCREEN_VS, VOL_FS).use();
  for (let z = 0; z < size; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, z);
    p.set('uZ', (z + 0.5) / size);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_3D, t); gl.generateMipmap(gl.TEXTURE_3D);
  gl.deleteFramebuffer(fb); gl.deleteProgram(p.p);
  return t;
}
