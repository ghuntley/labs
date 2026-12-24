import * as T from '../vendor/three-0.170.0.module.min.js';
import { texture, randomStream } from './kit.js';

// Layered, tileable aggregate, hairline fractures and slab seams. The same
// relief drives puddle depth, reflection distortion and diffuse wear.
export function aggregate(paving) {
  const rand = randomStream(52);
  const tex = texture(1024, 1024, (c, w) => {
    c.fillStyle = '#989895';
    c.fillRect(0, 0, w, w);
    for (let n = 4; n <= w; n *= 2) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = n + 1;
      const ctx = tile.getContext('2d');
      const image = ctx.createImageData(n, n);
      for (let i = 0; i < image.data.length; i += 4) {
        image.data[i] = image.data[i + 1] = image.data[i + 2] = rand() * 255;
        image.data[i + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      ctx.drawImage(tile, 0, 0, n, 1, 0, n, n, 1);
      ctx.drawImage(tile, 0, 0, 1, n + 1, n, 0, 1, n + 1);
      c.globalAlpha = n > 200 ? 0.26 : 0.15;
      c.drawImage(tile, 0.5, 0.5, n, n, 0, 0, w, w);
      tile.width = tile.height = 0; // Release scratch backing stores promptly on WebKit.
    }
    c.globalAlpha = 0.24;
    for (let j = 0; j < 1900; j++) {
      c.fillStyle = rand() < 0.75 ? '#292826' : '#eee';
      c.fillRect(rand() * w, rand() * w, rand() * 4, paving ? rand() * 3 : rand() ** 6 * 103);
    }
    c.globalAlpha = 0.45;
    c.strokeStyle = '#292621';
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      c.strokeRect((i % 2) * 512, (i >> 1) * 512, 512, 512);
      let x = (i % 2) * 512,
        y = rand() * w;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 26; j++) {
        x += rand() * 14;
        y += (rand() - 0.43) * 30;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  tex.colorSpace = T.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const noise = `
float hash(vec2 p){return fract(52.982*fract(dot(p, vec2(.06711056,.00583715))));}
float noise2d(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}`;
export function environment(scene) {
  scene.fog = new T.FogExp2(0x9faeb1, 0.021);
  const sky = new T.Mesh(
    new T.SphereGeometry(98, 28, 14),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 ray;${noise}
      void main(){vec3 r=normalize(ray);vec2 p=r.xz/(.23+abs(r.y))*3.;
        float f=noise2d(p)*.6+noise2d(2.*p)*.27+noise2d(5.*p)*.13;
        vec3 col=mix(vec3(.45,.515,.53),vec3(.08,.136,.17)+.5*f,smoothstep(0.,.45,r.y));
        col+=vec3(.65,.59,.45)*pow(max(0.,dot(r,normalize(vec3(.4,.52,-.86)))),8.)*(.3+f);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    })
  );
  sky.renderOrder = -3;
  scene.add(sky, new T.HemisphereLight(0xe7f5ff, 0xb7a697, 1.29));
  const key = new T.DirectionalLight(0xffedcc, 2.42);
  key.position.set(12, 21, -13);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 72 });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.00045;
  key.shadow.normalBias = 0.032;
  key.shadow.autoUpdate = false;
  key.shadow.needsUpdate = true;
  scene.add(key);
  const rim = new T.DirectionalLight(0xc8e8ff, 1.12);
  rim.position.set(-7, 4, 1);
  scene.add(rim);
  return key;
}

export function wetFloor(scene, walls) {
  const target = new T.WebGLRenderTarget(384, 216),
    mirror = new T.PerspectiveCamera();
  const view = new T.Matrix4(),
    grit = aggregate(true);
  const ao = texture(1024, 1024, (ctx, w) => {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, w, w);
    ctx.translate(w / 2, w / 2);
    ctx.scale(w / 66, w / 66);
    // Broad contact shadows stay stable as the resolution scales down.
    for (const wall of walls) {
      if (wall.bottom) continue;
      ctx.fillStyle = '#00000026';
      for (let j = 0; j < 9; j++) {
        const reach = 0.9 * (j / 9) ** 2;
        ctx.fillRect(wall.x - wall.w / 2 - reach, wall.z - wall.d / 2 - reach, wall.w + reach * 2, wall.d + reach * 2);
      }
    }
    ctx.fillStyle = '#00000077';
    ctx.fillRect(-14, -17, 22, 9);
  });
  ao.colorSpace = T.NoColorSpace;
  const mat = new T.MeshStandardMaterial({ color: 0x767670, roughness: 0.63, bumpMap: grit, bumpScale: 0.28, map: ao });
  mat.addEventListener('dispose', () => target.dispose());
  mat.onBeforeCompile = s => {
    s.uniforms.reflection = { value: target.texture };
    s.uniforms.projector = { value: view };
    s.uniforms.grit = { value: grit };
    s.vertexShader =
      'varying vec3 ground;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n ground=(modelMatrix * vec4(position,1.)).xyz;'
      );
    s.fragmentShader =
      `varying vec3 ground;uniform mat4 projector; uniform sampler2D reflection,grit; ${noise}\n` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        vec2 q=ground.xz; float a=texture2D(grit,q*.14).r; float b=texture2D(grit,q*.0123).r;
        float wet=smoothstep(.55,.63, .55*noise2d(q*.51)+.29*noise2d(q*1.5)+.13*noise2d(q*4.)+.28*(a-.4));
        diffuseColor.rgb*= (.07+1.26*a)*(.28+b)*(1.-wet*.49);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec4 proj=projector*vec4(ground,1.); vec2 coord=proj.xy/proj.w*.5+.5;
        float fres=pow(1.-clamp(normalize(cameraPosition-ground).y,0.,1.),3.);
        vec3 image=texture2D(reflection,clamp(coord+.037*vec2(a-.5,b-.5),.001,.999)).rgb;
        outgoingLight=mix(outgoingLight,image, (.06+.59*wet)*(.39+.78*fres));
        #include <opaque_fragment>`
        );
  };
  const geo = new T.PlaneGeometry(66, 66).rotateX(-Math.PI / 2);
  grit.repeat.set(9, 9);
  const mesh = new T.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  const dir = new T.Vector3();
  return (renderer, camera) => {
    camera.getWorldDirection(dir);
    dir.y *= -1;
    mirror.position.copy(camera.position);
    mirror.position.y *= -1;
    mirror.lookAt(dir.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.updateMatrixWorld();
    view.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    mesh.visible = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, mirror);
    mesh.visible = true;
  };
}

export function compositor(renderer, scene, camera) {
  const hdr =
    renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const target = new T.WebGLRenderTarget(1, 1, { type: hdr ? T.HalfFloatType : T.UnsignedByteType });
  function complete() {
    const gl = renderer.getContext();
    renderer.setRenderTarget(target);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    return ok;
  }
  const screen = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    frame: { value: target.texture },
    px: { value: new T.Vector2() },
    time: { value: 0 },
    hurt: { value: 0 },
    kick: { value: 0 },
  };
  screen.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 v; uniform sampler2D frame; uniform vec2 px; uniform float time,hurt,kick; ${noise}
      vec3 hot(vec2 d){return max(texture2D(frame,v+d*px).rgb-.78,vec3(0.));}
      void main(){
        vec2 p=v-.5;float r=dot(p,p);vec2 j=p*(hurt+kick)*.014;
        vec3 c=texture2D(frame,v).rgb;
        if(hurt+kick>.015){c.r=texture2D(frame,v+j).r;c.b=texture2D(frame,v-j).b;}
        vec3 halo=hot(vec2(4,0))+hot(vec2(-4,0))+hot(vec2(0,4))+hot(vec2(0,-4));
        c+=min(halo,vec3(3.))*.083;
        c=mix(vec3(dot(c,vec3(.25,.65,.1))),c,.87);
        c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
        c*=vec3(.96,1.,1.01)*(1.-1.26*r);
        c+=vec3(.85,-.33,-.27)*hurt*(r*1.85+.08);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(hash(gl_FragCoord.xy+fract(time)*437.)-.5)*.05;
      }`,
      })
    )
  );
  return {
    dispose() {
      target.dispose();
      const quad = screen.children[0];
      quad.geometry.dispose();
      quad.material.dispose();
    },
    resize(w, h) {
      target.setSize(w, h);
      uniforms.px.value.set(1 / w, 1 / h);
      // An advertised extension doesn't guarantee this color/depth pair at
      // drawing-buffer size. Fall back once, retaining the same sampler.
      if (complete()) return;
      if (target.texture.type === T.HalfFloatType) {
        target.dispose();
        target.texture.type = T.UnsignedByteType;
        if (complete()) return;
      }
      throw new Error('Incomplete scene framebuffer');
    },
    draw(time, hurt, kick) {
      uniforms.time.value = time;
      uniforms.hurt.value = hurt;
      uniforms.kick.value = kick;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, lens);
    },
  };
}
