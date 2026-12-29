import * as T from './vendor/three.js';

// A synthetic horizon. Nothing here is tied to a real site or compass.
export function landscape(scene, { grove, grass, mineral }, evening) {
  let state = 937;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647;
  const dome = new T.Mesh(new T.SphereGeometry(227, 48, 24), new T.ShaderMaterial({
    uniforms: { evening: evening, cloud: { value: mineral } },
    side: T.BackSide, depthWrite: false,
    vertexShader: `varying vec3 direction;
      void main(){direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);}`,
    fragmentShader: `varying vec3 direction; uniform float evening; uniform sampler2D cloud;
      void main(){
        vec3 d = normalize(direction);
        float h = pow(max(d.y,0.),.55);
        vec3 low = mix(vec3(2.3,2.49,2.56), vec3(1.58,.64,.28),evening);
        vec3 high = mix(vec3(.13,.46,1.17),vec3(.019,.067,.22),evening);
        float haze = texture2D(cloud,d.xz / max(.08,d.y) * .039).r;
        vec3 sky = mix(low,high,smoothstep(0.,.72,h + .24 * (haze-.7)));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(dome);
  scene.fog = new T.FogExp2(0xe0e8e9, .011);
  const ground = new T.Mesh(new T.PlaneGeometry(360, 360), new T.MeshStandardMaterial({ color: 0x908b51, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.152;
  ground.receiveShadow = true;
  ground.material.onBeforeCompile = s => {
    s.uniforms.grit = { value: mineral };
    s.vertexShader = 'varying vec2 here;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhere=position.xy;');
    s.fragmentShader = 'uniform sampler2D grit; varying vec2 here;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 edge = abs(here) - vec2(20.01,6.);
      float border = max(edge.x,edge.y);
      float d = texture2D(grit,here*.027).r;
      float f = texture2D(grit,here*.39).r;
      diffuseColor.rgb *= max(.23, 1. + 4.*(d-.75) + 2.2*(f-.75));
      // Cool the turf beyond the apron, fading into the distant hills.
      diffuseColor.rgb *= mix(vec3(.94,.95,.69),vec3(.57,.71,.86),smoothstep(8.,38.,border));
      if(border < 1.44 || (here.x < .3 && here.x > -21.5 && here.y > 0. && here.y < 13.)) {
        diffuseColor.rgb = vec3(.33,.292,.24)*f;
      }
      diffuseColor.rgb *= smoothstep(-.04,.71,border)*.61+.39;`);
  };
  scene.add(ground);
  const hills = [];
  for (let h = 0; h < 3; h++) {
    const geo = new T.CylinderGeometry(73 + h * 27, 64 + h * 27, 1, 256, 1, true);
    const points = geo.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const a = Math.atan2(points.getX(i), points.getZ(i));
      const y = 3 + h * 2 + Math.sin(4 * a + h) * 1.9 + 1.4 * Math.sin(a * 7 + h * 2.2) + .3 * Math.cos(a * 27);
      points.setY(i, points.getY(i) > 0 ? y : -1);
    }
    const hill = new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.BackSide }));
    hills.push(hill);
    scene.add(hill);
  }
  function planting(map, trees, count) {
    map.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshBasicMaterial({ map, alphaTest: .43, side: T.DoubleSide });
    const beds = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, count);
    const shade = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: `varying vec2 st;
        void main(){st=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 st;
        void main(){gl_FragColor=vec4(.056,.054,.019,(1.-smoothstep(.04,.5,length(st)))*.53);}`,
    }), count);
    const dummy = new T.Object3D();
    for (let i = 0; i < count; i++) {
      const sign = () => random() > .5 ? 1 : -1;
      let x, z;
      do {
        const distance = trees ? 14 + random() ** 1.35 * 41 : 1.64 + random() ** 1.93 * 26;
        x = (random() * 2 - 1) * (20 + distance);
        z = sign() * (6 + distance);
        if (random() < .31) { x = sign() * (20 + distance); z = (random() * 2 - 1) * (6 + distance); }
      } while ((x < .3 && x > -22 && z < 0 && z > -14) || (x > 19 && x < 25 && z < 1 && z > -7)
        || (trees && Math.abs(x) < 34 && Math.abs(z) < 24) || (trees && x > 1 && x < 14 && z > 6 && z < 37));
      const height = trees ? random() * 7.6 + 2.9 : random() ** 2 * .62 + .24;
      dummy.position.set(x, height * .48 - .176, z);
      dummy.rotation.set(0, Math.atan2(9 - x, -z) + (random() - .5) * (trees ? 1.2 : .97), 0);
      dummy.scale.set(height * (trees ? .83 + random() * .63 : 2.41), height, 1);
      dummy.updateMatrix();
      beds.setMatrixAt(i, dummy.matrix);
      beds.setColorAt(i, new T.Color(.91, 1, .76 + .37 * random()).multiplyScalar(.39 + random() * 1.31));
      dummy.position.set(x, -.143, z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(height * 2.4, height * 1.78, 1);
      dummy.updateMatrix();
      shade.setMatrixAt(i, dummy.matrix);
    }
    scene.add(beds, shade);
    return mat;
  }
  const trees = planting(grove, true, 104);
  const scrub = planting(grass, false, 3570);
  return dusk => {
    trees.color.setScalar(dusk ? .059 : .83);
    scrub.color.setScalar(dusk ? .106 : .97);
    hills.forEach(h => h.material.color.set(dusk ? 0x303956 : 0x72877c));
    scene.fog.color.set(dusk ? 0xc69186 : 0xd8e2e5);
  };
}
