import * as T from '../vendor/three-0.170.0.module.min.js';
import { mesh } from './kit.js';
import { offset } from './rules.js';

export function lens(renderer) {
  const target = new T.WebGLRenderTarget(1, 1);
  target.texture.colorSpace = T.SRGBColorSpace;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    frame: { value: target.texture },
    resolution: { value: new T.Vector2() },
    time: { value: 0 },
    scope: { value: 0 },
    damage: { value: 0 },
    cut: { value: 0 },
    flash: { value: 0 },
  };
  const quad = mesh(
    scene,
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
    varying vec2 coord;
    uniform vec2 resolution;
    uniform sampler2D frame;
    uniform float time,scope,damage,cut,flash;
    float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
    void main(){
      vec2 delta=coord-.5, uv=coord;
      vec2 q=delta*resolution/min(resolution.x,resolution.y);
      float r=length(q)*2.095;
      vec3 col;
      if(scope>.001){
        float r2=r*r;
        uv-=delta*min(.04,.039*r2*r2)*scope;
        vec2 ca=delta*.0046*r2;
        col=vec3(texture2D(frame,uv+ca).r,texture2D(frame,uv).g,texture2D(frame,uv-ca).b);
        vec3 glass=col*(1.08-.21*r2)+vec3(.009,.022,.028)*smoothstep(.4,1.,r);
        glass+=vec3(.065,.11,.14)*smoothstep(.78,1.,r)*(1.-smoothstep(.45,.47,q.y));
        glass*=1.-.88*smoothstep(.866,1.,r);
        glass+=vec3(.18,.2,.21)*(1.-smoothstep(.0,.004,abs(r-.997)));
        vec3 housing=vec3(.002,.003,.004)+col*.006;
        housing+=vec3(.04,.044,.052)*(1.-smoothstep(.0,.022,abs(r-1.025)))*max(0.,q.y-q.x);
        col=mix(col,mix(glass,housing,smoothstep(.99,.994,r)),scope);
      }else col=texture2D(frame,uv).rgb;
      float edge=dot(delta,delta);
      col*=1.046-edge*.83;
      float lum=dot(col,vec3(.299,.587,.114));
      col=mix(vec3(lum),col,1.12);
      col=mix(col,vec3(.012,.031,.047)+vec3(.12,.22,.27)*lum,cut);
      col+=vec3(.58,.022,.006)*damage*smoothstep(.052,.46,edge);
      col+=vec3(.9,.63,.32)*flash*(1.-edge);
      col=sRGBTransferOETF(vec4(max(col,0.),1.)).rgb;
      col+=(noise(gl_FragCoord.xy+floor(time*22.))-.5)*.035;
      gl_FragColor=vec4(col,1.);
    }`,
    })
  );
  return {
    resize(w, h) {
      target.setSize(w, h);
      uniforms.resolution.value.set(w, h);
    },
    draw(world, cam, t, scope, red, cut, flash) {
      uniforms.time.value = t;
      uniforms.scope.value = scope;
      uniforms.damage.value = red;
      uniforms.cut.value = cut;
      uniforms.flash.value = flash;
      renderer.setRenderTarget(target);
      renderer.render(world, cam);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    },
    dispose() {
      target.dispose();
      quad.geometry.dispose();
      quad.material.dispose();
    },
  };
}

export function reticle(canvas) {
  const ctx = canvas.getContext('2d');
  let w, h;
  return {
    resize() {
      w = innerWidth;
      h = innerHeight;
      const d = Math.min(devicePixelRatio || 1, 2);
      canvas.width = w * d;
      canvas.height = h * d;
      ctx.setTransform(d, 0, 0, d, (w * d) / 2, (h * d) / 2);
    },
    draw(scope, focus, range, wind, fov, pitch, hit) {
      const c = ctx,
        r = Math.min(w, h) * 0.475;
      c.clearRect(-w / 2, -h / 2, w, h);
      function line(x, y, a, b, width = 1) {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(a, b);
        c.lineWidth = width;
        c.stroke();
      }
      function dot(x, y, r) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
      if (scope) {
        const focal = h / (2 * Math.tan((fov * Math.PI) / 360));
        c.strokeStyle = c.fillStyle = '#090907';
        const mil = 0.001 * focal,
          step = mil * Math.max(1, Math.ceil((r * 0.047) / mil));
        for (let k = 0; k < 4; k++) {
          line(3, 0, r, 0, 1.35);
          line(r * 0.64, 0, r, 0, 5);
          for (let i = 1; i * step < r * 0.63; i++) {
            if (i % 5 === 0) line(i * step, -6, i * step, 6, 1.6);
            else dot(i * step, 0, 1.85);
          }
          c.rotate(Math.PI / 2);
        }
        dot(0, 0, 2.15);
        c.font = 'bold 11px monospace';
        c.textAlign = 'center';
        for (let i = 0; i < 6; i++) {
          const x = r * (-0.64 + i * 0.06),
            y = r * 0.34;
          line(x, y, x + r * 0.048, y);
          line(x, y, x, y - 4);
          line(x, y - (r * 0.095) / (1 + i * 0.46), x + r * 0.046, y - (r * 0.095) / (1 + i * 0.46));
          if (i % 2 === 0) c.fillText((2 + i * 2).toString(), x + 3, y + 13);
        }
        if (focus && range > 0) {
          const { drift, fall } = offset(range, wind),
            dx = (drift * focal) / range,
            dy = (fall * Math.cos(pitch) * focal) / range;
          c.save();
          c.translate(dx, dy);
          c.rotate(Math.PI / 4);
          c.strokeStyle = '#281108';
          c.lineWidth = 4;
          c.strokeRect(-5, -5, 10, 10);
          c.strokeStyle = '#ffbc61';
          c.lineWidth = 2;
          c.strokeRect(-5, -5, 10, 10);
          c.restore();
        }
      } else {
        for (const [color, w] of [
          ['#0a1316ce', 3],
          ['#fff6dd', 1.55],
        ]) {
          c.strokeStyle = c.fillStyle = color;
          for (let i = 0; i < 4; i++) {
            line(7, 0, 14, 0, w);
            c.rotate(Math.PI / 2);
          }
          dot(0, 0, w * 0.92);
        }
      }
      if (hit > 0) {
        c.strokeStyle = '#ff633d';
        for (let i = 0; i < 4; i++) {
          line(6, 6, 13, 13, 3);
          c.rotate(Math.PI / 2);
        }
      }
    },
  };
}

export function sunlight(scene, small) {
  scene.fog = new T.FogExp2(0xbfcdd2, 0.00285);
  const sun = new T.DirectionalLight(0xffe0b5, 2.69);
  sun.position.set(-65, 99, 17);
  sun.target.position.set(0, 2, -19);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1536 : 3072);
  Object.assign(sun.shadow.camera, { left: -119, right: 119, top: 104, bottom: -104, near: 1, far: 300 });
  sun.shadow.normalBias = 0.061;
  sun.shadow.bias = -0.00019;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target, new T.HemisphereLight(0xd3e7ff, 0xc8af91, 1.92));
  return sun;
}
