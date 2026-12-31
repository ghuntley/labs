// All lighting is linear until the final ACES pass. World coordinates are
// relative to the current block, including noise, which repeats every 64 m.
const atmosphere = `
uniform vec3 sun, haze, zenith, keyLight;
uniform float night, farM, t;
uniform sampler2D noiseMap;
float noise(vec2 p){return texture2D(noiseMap,p/256.).r;}
vec3 mist(vec3 colour,vec3 ray){
  float d=length(ray)/farM;
  float fog=smoothstep(.04,1.,d)*.96;
  vec3 horizon=haze+keyLight*.37*pow(max(0.,dot(normalize(ray),sun)),8.);
  return mix(colour,horizon,fog);
}
`;
export const skyVertex = `varying vec3 dir;
void main(){dir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`;
export const skyFragment =
  atmosphere +
  `
varying vec3 dir;
void main(){
  vec3 d=normalize(dir);float y=max(0.,d.y);
  vec3 peach=mix(vec3(.93,.099,.145),vec3(.085,.052,.2),night);
  vec3 col=mix(haze,peach,smoothstep(0.,.21,y));
  col=mix(col,zenith,smoothstep(.12,.48,y));
  float k=length(d-sun);
  col+=keyLight*(.24*exp(-k*3.)+.85*exp(-k*11.));
  vec2 p=d.xz/(.18+y)*vec2(2.7,8.5)+t*.023;
  float w=noise(p)*.56+noise(p*2.4)*.25+noise(p*5.)*.13+noise(p*12.)*.06;
  float cloud=smoothstep(.57,.67,w)*smoothstep(0.,.13,y);
  col=mix(col,mix(vec3(.65,.19,.32),zenith,night)+keyLight*.6*(1.-smoothstep(.55,.7,w)),cloud*.65);
  float stars=smoothstep(.987,1.,noise(d.xy*560.+d.z*13.));
  col+=stars*night*smoothstep(.1,.45,y)*2.;
  float sunDisc=1.-smoothstep(.094,.096,k);
  col=mix(col,mix(vec3(4.,1.83,.59),vec3(1.25,1.7,2.),night),sunDisc);
  float hills=.012+noise(vec2(d.x*15.+d.z*3.,d.z*13.))*.037+noise(d.xz*60.)*.012;
  col=mix(col,mix(haze,zenith,.36),1.-smoothstep(hills-.002,hills,d.y));
  gl_FragColor=vec4(col,1.);
}`;
export const vertex = `
attribute vec3 paint;
attribute vec3 info;
varying vec3 colour,vWorld,vN,params;
varying vec2 st;
uniform float t;
void main(){
  mat3 orient=mat3(instanceMatrix);
  vec3 scale2=vec3(dot(orient[0],orient[0]),dot(orient[1],orient[1]),dot(orient[2],orient[2]));
  vN=normalize(orient*(normal/max(scale2,vec3(.0000001))));
  vec3 world=(instanceMatrix*vec4(position,1.)).xyz;
  if(info.x==5.){
    float sway=sin(t*1.67+world.x*.39+world.z*.24);
    world.xz+=vec2(.09,.05)*sway*(uv.y+.15)*min(1.,world.y*.34);
  }
  colour=paint;st=uv;params=info;vWorld=world;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;
export const fragment =
  atmosphere +
  `
uniform sampler2D chart,atlas;
varying vec3 colour,vWorld,vN,params;
varying vec2 st;
void main(){
  vec3 ray=vWorld-cameraPosition, V=normalize(-ray), N=normalize(vN);
  float kind=floor(params.x+.5);
  if(kind==9.){
    vec2 tile=vec2(mod(floor(params.z+.5),4.),3.-floor((params.z+.5)*.25));
    vec3 ink=texture2D(atlas,(tile+.016+.968*st)*.25).rgb;
    gl_FragColor=vec4(mist(ink*params.y,ray),1.);return;
  }
  float facing=clamp(dot(N,V),0.,1.);
  float rim=pow(1.-facing,3.);
  float nl=dot(N,sun);
  float sky=.54+.46*N.y;
  vec3 indirect=mix(vec3(.53,.47,.78),vec3(.18,.24,.50),night)*(.49+.51*sky);
  vec3 baked=texture2D(chart,vec2((kind+.02+st.x*.96)/16.,.02+st.y*.96)).rgb;
  vec3 base=colour;
  if(kind==8. && params.y<0.){
    vec2 water=vWorld.xz*vec2(2.,9.);
    float wave=noise(water+vec2(.62*t,1.9*t))*.61+noise(water*1.63-vec2(t,0.))*.39;
    vec3 pool=mix(base,zenith,rim*.6)*(.7+wave*.6);
    pool+=keyLight*(.23+.86*rim)*smoothstep(.61,.84,wave);
    gl_FragColor=vec4(mist(pool,ray),1.);return;
  }
  if(kind==7.){
    vec2 brick=vec2((vWorld.x+vWorld.z)*1.55,vWorld.y*3.5);
    brick.x+=.5*mod(floor(brick.y),2.);
    base*=.77+.23*step(.09,min(fract(brick.x),fract(brick.y)));
  }
  if(kind==4.){
    float hairs=noise(st*vec2(186.,43.));
    base*=.86+.25*hairs;
    indirect+=vec3(.28,.25,.22)+vec3(.85,.38,.16)*max(0.,-N.x)*.36;
  }
  float metallic=kind==2. ? .7 : .03;
  float rough=kind==2.||kind==3. ? .22 : .78;
  vec3 H=normalize(sun+V);
  float a2=rough*rough*rough*rough;
  float nh=max(0.,dot(N,H));float den=nh*nh*(a2-1.)+1.;
  float D=a2/(3.14159*den*den+.0001);
  vec3 F0=mix(vec3(.04),base,metallic);
  vec3 F=F0+(1.-F0)*pow(1.-max(0.,dot(V,H)),5.);
  vec3 spec=F*D/(4.*max(.25,facing)*max(.25,nl));
  vec3 col=base*indirect*baked+(base*(1.-metallic)*baked+spec)*keyLight*max(0.,nl);
  if(kind==4.) col+=mix(vec3(.36,.66,1.),vec3(1.,.43,.15),smoothstep(-.4,.38,N.x))*rim*(.48+.48*sky);
  if(kind==3.||kind==2.) col+=mix(haze,zenith,clamp(reflect(-V,N).y,0.,1.))*(.08+rim*.45+metallic*.14);
  if(kind==5.) col+=base*keyLight*.21*max(0.,-nl);
  col+=base*params.y;
  gl_FragColor=vec4(mist(col,ray),1.);
}`;
export const decalFragment =
  atmosphere +
  `
varying vec3 colour,vWorld,params;
varying vec2 st;
void main(){
  float d=length(st-.5)*2.;
  float alpha=(1.-smoothstep(.0,1.,d))*params.y;
  if(abs(params.x-12.)<.5) alpha*=noise(st*vec2(4.,7.)-vec2(0.,t*3.));
  if(abs(params.x-13.)<.5) alpha=pow(1.-d*.5,3.)*(1.-st.y)*params.y;
  alpha*=1.-smoothstep(.45,1.,distance(vWorld,cameraPosition)/farM);
  gl_FragColor=vec4(colour,clamp(alpha,0.,1.));
}`;
export const streetVertex = `varying vec3 world;
void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`;
export const streetFragment =
  atmosphere +
  `
uniform sampler2D mirror;
uniform vec2 resolution;
uniform bool reflected;
varying vec3 world;
float line(float d,float w,float aa){return 1.-smoothstep(w,w+aa,abs(d));}
void main(){
  vec2 uv=world.xz;
  vec2 grid=abs(mod(uv+32.,64.)-32.);
  float side=min(grid.x,grid.y),lane=max(grid.x,grid.y);
  vec3 ray=world-cameraPosition, dir=normalize(ray);
  float aa=min(.22,length(fwidth(uv))*.6);
  float fine=noise(uv*34.);
  float wet=smoothstep(.39,.69,noise(uv*1.6)*.56+noise(uv*4.)*.33+fine*.11);
  vec3 asphalt=mix(vec3(.045,.054,.091),vec3(.013,.018,.045),night)*(.6+fine*.65);
  float edges=line(side-5.62,.065,aa)*step(6.5,lane);
  float stripe=line(side-.105,.03,aa)*step(8.,lane);
  float white=line(side-3.72,.05,aa)*step(8.,lane)*step(2.,mod(lane,4.));
  float crossing=step(6.6,lane)*step(lane,8.1)*step(.39,fract(side*1.32))*step(side,5.25);
  asphalt+=vec3(.94,.45,.08)*stripe*.62+vec3(.55,.48,.49)*(edges+white+crossing)*(.35+fine*.35);
  float fresnel=pow(1.-abs(dir.y),3.);
  vec3 reflection=mix(haze,zenith,-dir.y*.85)*.41;
  vec2 ripple=vec2(noise(uv*vec2(7.,29.)),noise(uv*vec2(3.,85.)))-.5;
  if(reflected){
    vec2 ss=gl_FragCoord.xy/resolution;
    reflection=texture2D(mirror,vec2(ss.x,1.-ss.y)+ripple*vec2(.008,.054)*(1.-wet*.65)).rgb;
  } else {
    reflection+=mix(vec3(1.,.035,.23),vec3(.06,.74,.88),step(15.,lane))*smoothstep(1.,5.,side)*(.4+fine);
  }
  float glare=pow(max(0.,dot(reflect(dir,vec3(0.,1.,0.)),sun)),92.);
  vec3 colour=asphalt+reflection*(.036+.56*fresnel+.21*wet)*(.48+.72*fine)+keyLight*glare*(.42+wet*1.1)*fine;
  gl_FragColor=vec4(mist(colour,ray),1.);
}`;

export const quadVertex = `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const blurFragment = `
uniform sampler2D image;uniform vec2 direction;uniform bool bright;
varying vec2 st;
vec3 tap(vec2 offset){
  vec3 c=texture2D(image,st+offset).rgb;
  return bright ? c*smoothstep(.77,1.32,max(c.r,max(c.g,c.b))) : c;
}
void main(){
  vec3 c=tap(vec2(0.))*.228;
  c+=(tap(direction*1.385)+tap(-direction*1.385))*.316;
  c+=(tap(direction*3.231)+tap(-direction*3.231))*.07;
  gl_FragColor=vec4(c,1.);
}`;
const depth = `
uniform sampler2D depthMap;
uniform vec2 pixel;
uniform mat4 invProj;
varying vec2 st;
vec3 viewPosition(vec2 p){
  float d=texture2D(depthMap,p).r;
  vec4 pos=invProj*vec4(p*2.-1.,d*2.-1.,1.);
  return pos.xyz/pos.w;
}`;
// Scalable ambient obscurance. Reconstruct the normal from the shorter
// neighbour differences to keep silhouettes from bleeding onto the sky.
export const aoFragment =
  depth +
  `
void main(){
  vec3 P=viewPosition(st);
  if(P.z < -46.){gl_FragColor=vec4(1.);return;}
  vec3 a=viewPosition(st+vec2(pixel.x,0.))-P,b=P-viewPosition(st-vec2(pixel.x,0.));
  vec3 c=viewPosition(st+vec2(0.,pixel.y))-P,d=P-viewPosition(st-vec2(0.,pixel.y));
  vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
  float sum=0.;
  for(int i=0;i<SAMPLES;i++) {
    float angle=float(i)*2.39996;
    vec2 s=vec2(cos(angle),sin(angle))*(.032+.31*(float(i)/float(SAMPLES)))/max(1.,-P.z);
    s.x*=pixel.x/pixel.y;
    vec3 D=viewPosition(st+s)-P;
    sum+=max(dot(N,D)-.012,0.)/(.06+dot(D,D))*(1.-smoothstep(.02,.94,length(D)));
  }
  gl_FragColor=vec4(vec3(clamp(1.-sum*.94/float(SAMPLES),.46,1.)),1.);
}`;
export const finalFragment =
  depth +
  `
uniform sampler2D image, glow, ao;
uniform vec2 velocity;
uniform float focus, night, bloom, exhaust, t;
void main(){
  vec2 delta=st-.5;
  vec2 uv=st;
  if(exhaust>0.){
    vec2 nozzle=(st-vec2(.54,.32))*vec2(19.,8.);
    float air=exp(-dot(nozzle,nozzle));
    uv.x+=sin(st.y*146.+sin(st.x*97.+t*3.)-t*12.)*.006*air*exhaust;
  }
  vec3 c=texture2D(image,uv).rgb;
  float obscurance=texture2D(ao,st).r;
  #ifndef MOBILE
    if(focus>0.||length(velocity)>0.){
      float z=-viewPosition(st).z;
      float circle=focus*smoothstep(.55,4.,abs(z-4.))*7.;
      for(int i=1;i<=6;i++){
        float k=float(i); vec2 v=velocity*delta*k*dot(delta,delta);
        c+=texture2D(image,st+v+pixel*circle*vec2(cos(k*2.4),sin(k*2.4))).rgb;
      }
      c/=7.;
    }
    obscurance=(obscurance*2.+texture2D(ao,st+pixel).r+texture2D(ao,st-pixel).r)*.25;
  #endif
  c=c*obscurance+texture2D(glow,st).rgb*bloom;
  c*=mix(vec3(1.11,1.0,.98),vec3(.93,1.02,1.23),night);
  c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.13);
  c*=1.06-.68*dot(delta,delta);
  gl_FragColor=vec4(max(vec3(0.),c),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
