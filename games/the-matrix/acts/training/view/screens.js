// Live monitors and the builder's plaque (painted by tests/the-matrix/training/screens.py).
import * as THREE from '../../../vendor/three.module.min.js';

export const SCREEN_FILE = 'assets/training/screens.webp';
export const PLAQUE_FILES = ['assets/training/plaque_c.webp', 'assets/training/plaque_n.webp'];

// Code falls column by column, traces sweep and every panel flickers on its own. `color` scales it
// as before; `userData.code` turns every panel to falling code.
export function liveScreens(S, map, k = 1.3) {
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(k, k, k) });
  const u = { scT: { value: 0 }, scCode: { value: 0 } };
  m.userData.base = k; m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = 'uniform float scT,scCode;\nfloat scH(float n){return fract(sin(n*127.1)*43758.5453);}\n' + sh.fragmentShader.replace('#include <map_fragment>', `
    { vec2 g=vMapUv*4., c=floor(g), f=fract(g); float id=c.x+(3.-c.y)*4.;
      float h=scH(id+1.7);
      vec3 col;
      if(id<4.||scCode>.5){
        float cc=mod(id+floor(h*4.),4.); float colI=floor(f.x*20.); float sp=.08+.22*scH(colI+cc*31.+h);
        vec2 q=vec2(f.x,fract(f.y-scT*sp+scH(colI*1.3+h)));
        col=texture2D(map,(vec2(cc,3.)+clamp(q,.004,.996))/4.).rgb*1.1;
      } else {
        col=texture2D(map,vMapUv).rgb;
        float sw=fract(scT*(.25+h*.3)+h);
        if(id==4.) col*=f.y<.26||f.x<sw?1.:.25+.75*step(sw+.06,f.x)*.5;
        else if(id==9.){ vec2 q=vec2(f.x,f.y>.12&&f.y<.8?.12+fract((f.y-.12)/.68-floor(scT*2.+h*9.)*.075)*.68:f.y); col=texture2D(map,(c+q)/4.).rgb; }
        else col*=.85+.15*sin(scT*(1.5+h*2.)+h*20.)+.25*smoothstep(.08,0.,abs(f.y-sw));
      }
      vec2 e=f*2.-1.; col*=1.-.45*dot(e*e,e*e);
      float ln=f.y*120.; col*=mix(.86+.14*sin(ln*6.283),1.,clamp(fwidth(ln)*1.5,0.,1.));
      col*=(.7+.5*h)*(.96+.04*sin(scT*40.+h*50.));
      diffuseColor.rgb*=col; }`);
  };
  m.customProgramCacheKey = () => 'tr-screens';
  S.on(dt => { u.scT.value = (u.scT.value + dt) % 1000; });
  return m;
}

export async function loadScreens(S, k) {
  try { return liveScreens(S, await S.V.assets.texture(SCREEN_FILE, { srgb: true, flipY: false }), k); } catch (e) { console.warn('screens', e); return null; }
}

export async function loadPlaque(S) {
  try {
    const [c, n] = await Promise.all([S.V.assets.texture(PLAQUE_FILES[0], { srgb: true, flipY: false }), S.V.assets.texture(PLAQUE_FILES[1], { flipY: false })]);
    const m = new THREE.MeshStandardMaterial({ name: 'plaque', map: c, normalMap: n, normalScale: new THREE.Vector2(1.2, -1.2), roughness: 0.55, metalness: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.userData.finish = false;
    m.userData.pom = false; return m;
  } catch (e) { console.warn('plaque', e); return null; }
}
