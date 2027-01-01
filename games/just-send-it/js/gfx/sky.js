// Gradient dome, sun and a drifting ring of clouds.
import * as THREE from 'three';
import { Kit, G } from './kit.js';
import { rng } from '../rng.js';

export class Sky {
  constructor(scene) {
    this.u = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 0.5, -1).normalize() }, uStars: { value: 0 }, uGloom: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 uTop,uMid,uLow,uSun,uDir; uniform float uStars,uGloom; varying vec3 vD;
        float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        void main(){ vec3 d=normalize(vD); float y=max(d.y,0.);
          vec3 c=mix(uLow,uMid,smoothstep(0.,0.22,y)); c=mix(c,uTop,smoothstep(0.15,0.75,y));
          float s=max(dot(d,uDir),0.);
          c+=uSun*(pow(s,8.)*0.28+pow(s,64.)*0.35);
          c=mix(c,vec3(1.,0.98,0.9),smoothstep(0.9975,0.998,s));
          if(uStars>0.){ vec3 q=floor(d*160.); float st=step(0.996,h(q)); c+=st*uStars*smoothstep(0.25,0.7,y); }
          float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l)*vec3(.75,.78,.95),uGloom);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    const k = new Kit(), r = rng(4);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + r() * 0.2, d = r.range(520, 700), y = r.range(50, 230), s = r.range(0.7, 1.6);
      k.at(Math.cos(a) * d, y, Math.sin(a) * d, -a + Math.PI / 2, s);
      const n = r.int(4, 7);
      for (let j = 0; j < n; j++) { const w = r.range(26, 50) * (1 - Math.abs(j - n / 2) / n); k.add(G.ball(10, 7), '#ffffff', (j - n / 2) * 24, r.range(0, 12), r.range(-8, 8), w * 1.3, w, w, 0, 0, 0, '#c4cdea'); }
      k.end();
    }
    this.cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.95, depthWrite: false });
    this.clouds = new THREE.Mesh(k.build(), this.cloudMat);
    this.clouds.renderOrder = -9; this.clouds.frustumCulled = false;
    this.root = new THREE.Group(); this.root.add(this.dome, this.clouds);
    scene.add(this.root);
  }
  update(cam, t) { this.root.position.copy(cam.position); this.clouds.rotation.y = t * 0.004; this.clouds.position.y = -cam.position.y * 0.5; }
}
