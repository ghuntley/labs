import * as T from 'three';
import { canvas, texture, noise, random, circle, softSpot } from './textures.js';
import { group, place } from './geometry.js';

// Noise octaves and crater shading are baked once, not raymarched per frame.
function atmosphereMaps() {
  const rng = random(117),
    size = 1024,
    c = canvas(size),
    im = c.createImageData(size, size);
  const a = noise(size, rng, [
    [7, 7, 1],
    [16, 16, 0.48],
    [35, 35, 0.27],
    [67, 67, 0.18],
    [134, 134, 0.11],
    [310, 310, 0.063],
    [670, 670, 0.042],
  ]);
  for (let i = 0; i < size * size; i++) {
    const k = i * 4;
    im.data[k] = (a[k] - 128) * 1.65 + 128;
    im.data[k + 2] = rng() > 0.998 ? rng() * 255 : 0;
    im.data[k + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  const moon = canvas(256);
  moon.fillStyle = '#b0afa9';
  moon.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = rng() * 256,
      y = rng() * 256,
      r = rng() ** 6 * (i > 120 ? 8 : 37) + 0.25;
    circle(moon, x, y, r, '#ffffff4b');
    circle(moon, x - r * 0.21, y - r * 0.12, r, '#35343943');
  }
  return [texture(c, false), texture(moon, false)];
}
export function skyDome(parent) {
  const [field, moon] = atmosphereMaps();
  const uniforms = {
    field: { value: field },
    moon: { value: moon },
    alt: { value: 0 },
    downrange: { value: 0 },
    clock: { value: 0 },
    aspect: { value: 1 },
  };
  const shader = new T.ShaderMaterial({
    depthWrite: false,
    side: T.BackSide,
    uniforms,
    vertexShader: `varying vec3 dir;
      void main(){dir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww;}`,
    // Display-referred sky colours; the yard itself uses ACES.
    fragmentShader: `varying vec3 dir;
      uniform float alt,downrange,clock,aspect; uniform sampler2D field,moon;
      float fb(vec2 p){return texture2D(field,p).r;}
      void main(){
        vec3 d=normalize(dir);
        float high=smoothstep(200.,21000.,alt), space=smoothstep(11500.,56000.,alt);
        vec3 col=mix(vec3(.86,.938,.988),vec3(.135,.566,.902),smoothstep(-.05,.48,d.y));
        col=mix(col,vec3(.064,.28,.70),smoothstep(.3,1.,d.y));
        col=mix(col,vec3(.045,.16,.39)+.19*max(0.,.35-d.y),high);
        if(d.y>0. && alt<3500.){
          vec2 p=d.xz/(d.y+.068)*.088+vec2(.22+clock*.00038+downrange*.00012,.19);
          float v=fb(p)*.78+fb(p*3.8)*.18+fb(p*10.)*.09;
          float l=fb(p+vec2(-.011,.012))*.78+fb(p*3.8-.028)*.18;
          float cover=smoothstep(.495,.648,v)*smoothstep(0.,.105,d.y);
          vec3 cloud=mix(vec3(1.04,1.028,1.016),vec3(.71,.792,.87),smoothstep(.53,.85,l));
          col=mix(col,cloud,cover*(1.-smoothstep(400.,3500.,alt)));
        }
        vec2 uv=d.xy/(abs(d.z)+.42);
        float width=min(aspect,1.);
        if(space>0.){
          float stars=texture2D(field,uv*1.47).b+texture2D(field,uv*.775).b*.74;
          vec3 night=vec3(.003,.008,.028)+vec3(.04,.06,.09)*pow(fb(uv*.9),2.)+vec3(stars);
          vec2 m=(uv-vec2(.22*width,.154))/.055;
          if(length(m)<1.){
            vec3 n=vec3(m,sqrt(max(0.,1.-dot(m,m))));
            night=vec3(.008,.01,.019)+texture2D(moon,.5+m*.5).rgb*1.42*max(0.,dot(n,vec3(-.86,.44,.14)));
          }
          col=mix(col,night,space);
        }
        float sun=length(uv-vec2(-.32*width,.235));
        col+=vec3(1.,.79,.50)*(.24*exp(-4.6*sun)+.65*exp(-19.*sun)+1.45*exp(-sun*sun*2800.));
        if(alt>68.){
          float curve=smoothstep(3500.,85000.,alt);
          float rim=d.y+.026+curve*.226+curve*d.x*d.x*.37;
          vec2 p=d.xz/(.08+abs(d.y))*(.25+curve*.37)+.036*log(1.+alt);
          p.x+=downrange*.000002;
          float land=fb(p*.33)+fb(p*1.04)*.26+fb(p*3.1)*.115;
          float vapor=fb(p*.58)+.32*fb(p*2.3)+.17*fb(p*8.);
          vec3 earth=mix(vec3(.083,.31,.51),vec3(.40,.47,.308),smoothstep(.60,.66,land));
          earth=mix(earth,vec3(.97,.979,1.),smoothstep(.73,.99,vapor));
          earth=mix(earth,vec3(.51,.737,.936),.2+.55*exp(-abs(rim)*6.));
          earth=mix(vec3(.835,.898,.933),earth,smoothstep(262.,750.,alt));
          float view=smoothstep(68.,255.,alt);
          col=mix(col,earth,view*(1.-smoothstep(-.014,.005,rim)));
          col+=view*vec3(.23,.51,.84)*exp(-abs(rim)*33.)+view*vec3(.45,.45,.46)*exp(-abs(rim)*90.);
        }
        gl_FragColor=vec4(col,1.);
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(1, 40, 24), shader);
  dome.frustumCulled = false;
  dome.renderOrder = -100;
  parent.add(dome);
  const clouds = group(parent),
    rng = random(771),
    cloudMap = softSpot(256, true);
  const mat = new T.SpriteMaterial({
    map: cloudMap,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    opacity: 0.85,
  });
  for (let i = 0; i < 76; i++) {
    const t = i * 2.4,
      r = 55 + rng() * 550,
      s = 80 + rng() * 245;
    const o = place(clouds, new T.Sprite(mat), Math.cos(t) * r, 270 + rng() ** 2 * 2600, Math.sin(t) * r);
    o.scale.set(s, s * (0.26 + rng() * 0.44), 1);
  }
  return (alt, time, aspect, x) => {
    uniforms.alt.value = alt;
    uniforms.downrange.value = x;
    uniforms.clock.value = time;
    uniforms.aspect.value = aspect;
    clouds.visible = alt > 70 && alt < 6000;
    if (clouds.visible) {
      clouds.position.set(-x, -alt, 0);
      // Wrap individual banks only once they are outside the camera frustum.
      for (const cloud of clouds.children) cloud.position.x += 2400 * Math.round((x - cloud.position.x) / 2400);
      mat.opacity = 0.92 * T.MathUtils.smoothstep(alt, 70, 230) * (1 - T.MathUtils.smoothstep(alt, 3000, 6000));
    }
  };
}
