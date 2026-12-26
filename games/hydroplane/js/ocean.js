import * as T from '../vendor/three.module.min.js';
import { rng } from './mesh.js';
import { tuning } from './tuning.js';

// A tile of value noise plus its periodic gradients. Reuse it at several
// scales instead of dozens of hash operations per fragment on phones.
function ripples() {
  const size = 256, rand = rng(710), values = Float32Array.from({ length: size * size }, rand);
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => values[(x & 255) + ((y & 255) << 8)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    data[i] = 255 * at(x, y);
    data[i + 1] = 127 + 127 * (at(x + 1, y) - at(x - 1, y));
    data[i + 2] = 127 + 127 * (at(x, y + 1) - at(x, y - 1));
    data[i + 3] = 255;
  }
  const t = new T.DataTexture(data, size, size);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const common = `
  uniform sampler2D noiseMap;
  uniform float time;
  varying vec3 world;
  float noise(vec2 p){return texture2D(noiseMap,p/256.).x;}
`;
const clouds = common + `
  uniform bool below;
  void main(){
    if(below){ gl_FragColor=vec4(.004,.153,.259,1.); return; }
    vec3 v=normalize(world-cameraPosition);
    float h=max(.002,v.y);
    vec3 color=mix(vec3(.8,.94,1.),vec3(.015,.481,.89),1.-exp(-h*7.3));
    color=mix(color,vec3(.025,.285,.65),smoothstep(.19,.85,h));
    vec2 p=v.xz/(h+.082)*vec2(3.3,2.5)+vec2(time*.027,29.1);
    float n=noise(p)*.48+noise(p*2.07)*.27+noise(p*3.95)*.14+noise(p*8.3)*.07+noise(p*16.7)*.04;
    float f=smoothstep(.51,.71,n)*smoothstep(.0,.1,h);
    vec3 cloud=mix(vec3(.74,.86,.98),vec3(1.),smoothstep(.47,.69,n+.06*noise(p+vec2(.04,.22))));
    color=mix(color,cloud,f*.93);
    float sun=max(dot(v,normalize(vec3(-.69,.42,-.85))),0.);
    color+=vec3(1.,.92,.76)*(.31*pow(sun,7.)+pow(sun,190.));
    gl_FragColor=vec4(color,1.);
  }`;
const water = common + `
  uniform vec4 trail;
  uniform float wake;
  uniform sampler2D reflection;
  uniform mat4 mirror;
  uniform bool below;
  void main(){
    vec3 v=normalize(cameraPosition-world);
    float dist=length(world-cameraPosition);
    vec2 p=world.xz*vec2(1.4,3.1);
    vec2 dir=vec2(sin(trail.z),cos(trail.z));
    vec2 rel=world.xz-trail.xy;
    float z=dot(dir,rel), x=abs(dot(vec2(dir.y,-dir.x),rel));
    p-=dir*trail.w*time*vec2(1.4,3.1);
    vec2 grad=texture2D(noiseMap,(p*.58+time*.6)/256.).yz-.5;
    grad+=.66*(texture2D(noiseMap,(p*1.47-time*1.34)/256.).yz-.5);
    grad+=.39*(texture2D(noiseMap,(p*4.45+time)/256.).yz-.5);
    grad+=.18*(texture2D(noiseMap,(p*13.9-time*3.)/256.).yz-.5);
    vec3 n=normalize(vec3(grad.x*.45,1.,grad.y*.56+.08*sin(world.z*.66+time)));
    float nv=clamp(dot(v,n),.0,1.);
    float fres=pow(1.-nv,3.);
    float ripple=noise(p*1.8+time)+.43*noise(p*6.8-time*1.4)+.17*noise(p*18.);
    vec3 col=mix(vec3(.015,.21,.39),vec3(.01,.71,.8),clamp(.26+ripple*.35-n.z,0.,1.));
    col=mix(col,vec3(.37,.78,.97),fres*.83);
    vec4 ref=mirror*vec4(world,1.);
    vec2 uv=ref.xy/ref.w*.5+.5 + grad*vec2(.024,.148);
    vec4 reflected=texture2D(reflection,uv);
    col=mix(col,pow(reflected.rgb,vec3(.56)),reflected.a*(.38+.49*fres)*step(.001,uv.y)*step(uv.y,.999));
    vec3 r=reflect(-v,n);
    float light=max(dot(r,normalize(vec3(-.56,.51,-.68))),0.);
    col+=vec3(1.,.98,.9)*(pow(light,24.)*.25+pow(light,240.)*1.48);
    col+=vec3(.68,.89,1.)*smoothstep(.98,1.4,ripple-n.z*.3)*.51;
    col*=1.-.72*wake*(1.-smoothstep(.4,1.9,x))*(1.-smoothstep(.9,2.9,abs(z)));
    float lane=abs(x-1.-.31*z);
    float spread=1.-smoothstep(.1,1.1+max(0.,z*.28),lane);
    float churn=noise(vec2(x*6.,z-time*9.))*.46+noise(p*7.)*.26+ripple*.35;
    float foam=smoothstep(.82,1.3,churn+.62*spread);
    foam*=smoothstep(-2.1,-.2,z)*(1.-smoothstep(3.,26.,z))*(1.-smoothstep(1.,3.+z*.18,lane));
    col=mix(col,vec3(.91,.99,1.),foam*wake);
    col=mix(col,vec3(.62,.83,.94),smoothstep(58.,370.,dist)*.87);
    if(below)col=mix(vec3(.004,.153,.259),vec3(.16,.63,.88),clamp(ripple*.41+grad.y*.5,0.,1.)*exp(-dist*.06));
    gl_FragColor=vec4(col,1.);
  }`;
export function ocean(scene, renderer) {
  const target = new T.WebGLRenderTarget(512, 320);
  target.texture.colorSpace = T.SRGBColorSpace;
  const reflected = new T.PerspectiveCamera(), aim = new T.Vector3();
  const uniforms = { time: { value: 0 }, noiseMap: { value: ripples() }, trail: { value: new T.Vector4() },
    wake: { value: 0 }, reflection: { value: target.texture }, mirror: { value: new T.Matrix4() }, below: { value: false } };
  const make = (geometry, fragmentShader, displacement) => {
    const m = new T.Mesh(geometry, new T.ShaderMaterial({ uniforms, side: T.DoubleSide, fragmentShader,
      vertexShader: `varying vec3 world; uniform float time;
        void main(){world=(modelMatrix*vec4(position,1.)).xyz;
          ${displacement}
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}` }));
    scene.add(m);
    return m;
  };
  const sky = make(new T.SphereGeometry(650, 24, 12), clouds, '');
  const sea = make(new T.PlaneGeometry(1000, 1000, 166, 166).rotateX(-Math.PI / 2), water,
    'world.y+=.09*sin(world.x*.43+time)+.105*sin(world.z*.32+time*2.)+.064*sin(world.z*.55-time*3.);');
  let reflectedAtSec = -Infinity, checked = false;
  return (camera, t, car, wake, menu, below) => {
    uniforms.time.value = t;
    uniforms.wake.value = wake;
    uniforms.trail.value.set(car.position.x, car.position.z, car.rotation.y, menu ? 3.8 : 0);
    uniforms.below.value = below;
    sky.position.copy(camera.position);
    sea.position.z = Math.round(camera.position.z / 12) * 12;
    if (below || !uniforms.reflection.value) return;
    if (menu && t > reflectedAtSec && t - reflectedAtSec < tuning.render.titleReflectionSec) return;
    reflectedAtSec = menu ? t : -Infinity;
    reflected.copy(camera);
    camera.getWorldDirection(aim).add(camera.position);
    aim.y *= -1;
    reflected.position.y *= -1;
    reflected.lookAt(aim);
    reflected.updateMatrixWorld();
    uniforms.mirror.value.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    // Reflections are optional. A phone under GPU memory pressure can still
    // render the course even if the offscreen framebuffer is incomplete.
    try {
      renderer.setRenderTarget(target);
      if (!checked) {
        const gl = renderer.getContext();
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          uniforms.reflection.value = null;
          return;
        }
        checked = true;
      }
      sky.visible = sea.visible = false;
      renderer.render(scene, reflected);
    } finally {
      renderer.setRenderTarget(null);
      if (!uniforms.reflection.value) target.dispose();
      sky.visible = sea.visible = true;
    }
  };
}
