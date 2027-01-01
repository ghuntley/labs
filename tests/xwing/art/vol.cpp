// Offline volumetric renderer for nebula skies, explosion flipbooks and cloud sprites.
// g++ -O3 -march=native -fopenmp vol.cpp -o vol
#include <bits/stdc++.h>
#include <omp.h>
using namespace std;

struct V { float x, y, z; V(float a=0,float b=0,float c=0):x(a),y(b),z(c){}
  V operator+(V o)const{return {x+o.x,y+o.y,z+o.z};} V operator-(V o)const{return {x-o.x,y-o.y,z-o.z};}
  V operator*(float s)const{return {x*s,y*s,z*s};} V operator*(V o)const{return {x*o.x,y*o.y,z*o.z};}
  V& operator+=(V o){x+=o.x;y+=o.y;z+=o.z;return *this;} };
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline float len(V a){return sqrtf(dot(a,a));}
static inline V nrm(V a){return a*(1/max(len(a),1e-9f));}
static inline float sat(float x){return x<0?0:x>1?1:x;}
static inline float mixf(float a,float b,float t){return a+(b-a)*t;}
static inline V mixv(V a,V b,float t){return a+(b-a)*t;}
static inline float ss(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3-2*t);}
static inline V vexp(V a){return {expf(-a.x),expf(-a.y),expf(-a.z)};}

static uint8_t perm[512]; static V grad[256];
static void initNoise(int seed){ mt19937 r(seed); vector<int> p(256); iota(p.begin(),p.end(),0); shuffle(p.begin(),p.end(),r);
  for(int i=0;i<512;i++)perm[i]=p[i&255]; normal_distribution<float> n; for(int i=0;i<256;i++)grad[i]=nrm({n(r),n(r),n(r)}); }
static inline float fade(float t){return t*t*t*(t*(t*6-15)+10);}
static float noise(V p){
  float fx=floorf(p.x),fy=floorf(p.y),fz=floorf(p.z); int X=(int)fx&255,Y=(int)fy&255,Z=(int)fz&255;
  float x=p.x-fx,y=p.y-fy,z=p.z-fz; float u=fade(x),v=fade(y),w=fade(z);
  auto g=[&](int i,int j,int k){V q=grad[perm[perm[perm[X+i]+Y+j]+Z+k]];return q.x*(x-i)+q.y*(y-j)+q.z*(z-k);};
  return mixf(mixf(mixf(g(0,0,0),g(1,0,0),u),mixf(g(0,1,0),g(1,1,0),u),v),mixf(mixf(g(0,0,1),g(1,0,1),u),mixf(g(0,1,1),g(1,1,1),u),v),w)*1.6f;
}
static inline V rotp(V p){return V(0.00f*p.x+0.80f*p.y+0.60f*p.z,-0.80f*p.x+0.36f*p.y-0.48f*p.z,-0.60f*p.x-0.48f*p.y+0.64f*p.z)*2.02f+V(17.1f,3.7f,9.2f);}
static float fbm(V p,int o,float g=0.5f){float s=0,a=0.5f;for(int i=0;i<o;i++){s+=a*noise(p);p=rotp(p);a*=g;}return s;}
static float ridged(V p,int o){float s=0,a=0.5f,w=1;for(int i=0;i<o;i++){float n=1-fabsf(noise(p));n*=n;s+=n*a*w;w=sat(n*1.5f);p=rotp(p);a*=0.5f;}return s;}
static float billow(V p,int o){float s=0,a=0.5f;for(int i=0;i<o;i++){s+=a*fabsf(noise(p));p=rotp(p);a*=0.5f;}return s;}
static inline uint32_t hsh(uint32_t x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
static inline float rnd(uint32_t x){return (hsh(x)&0xffffff)/16777216.f;}

static void savef(const string& fn,const vector<float>& d){FILE*f=fopen(fn.c_str(),"wb");fwrite(d.data(),4,d.size(),f);fclose(f);}

// GL cube face directions
static V cubeDir(int f,float u,float v){ // u,v in -1..1, v down
  switch(f){case 0:return nrm({1,-v,-u});case 1:return nrm({-1,-v,u});case 2:return nrm({u,1,v});case 3:return nrm({u,-1,-v});case 4:return nrm({u,-v,1});default:return nrm({-u,-v,-1});}
}

// ------------------------------------------------------------------ nebula
struct Neb { V c1,c2,c3,dust,axis,core,core2; float cover,gain,band,warp; int seed; float haze; };

static float warped(V p,int o,float k,V&q){
  q=V(fbm(p,4),fbm(p+V(5.2f,1.3f,2.8f),4),fbm(p+V(1.7f,9.2f,4.1f),4));
  return fbm(p*1.3f+q*k,o,0.58f);
}
static V nebula(const Neb& N,V d){
  V off(N.seed*3.1f,1.7f,5.3f);
  float bandc=dot(d,N.axis), c1=dot(d,N.core), c2=dot(d,N.core2);
  float hot=powf(sat(c1),8.f), wide=powf(sat(c1*.5f+.5f),4.f), hot2=powf(sat(c2),6.f);
  V q; V p=d*1.7f+off;
  float shape=fbm(d*1.1f+off*1.3f,5);
  float env=expf(-bandc*bandc/(N.band*N.band))*0.45f+wide*0.75f+hot2*0.6f;
  float base=warped(p,9,N.warp,q);
  float mask=sat((base*1.2f+shape*0.9f+N.cover+(env-0.5f)*0.8f)*2.2f);
  V col;
  // galactic haze
  { float h=expf(-bandc*bandc/(N.band*N.band*0.35f)); float m=0.55f+0.9f*fbm(d*4.f+off,7,0.6f);
    float lane=ss(-0.05f,0.2f,fbm(d*6.f+q*0.7f+V(4,4,4),8,0.6f));
    float grain=0.85f+0.3f*noise(d*90.f)+0.2f*noise(d*31.f);
    col+=mixv(V(0.5f,0.58f,0.8f),V(0.9f,0.75f,0.6f),sat(shape*2+0.5f))*(max(h*m,0.f)*N.haze*(1-0.85f*lane)*grain); }
  {
    V w=p*1.3f+q*N.warp;
    // fine filaments stretched along the flow
    float f1=ridged(w*1.8f,8), f2=ridged(w*4.5f+V(f1)*0.35f,6);
    float fine=fbm(w*10.f,5,0.6f);
    float gas=mask*mask*(0.30f+1.3f*powf(f1,3.f)+0.5f*powf(f2,4.f))*sat(0.8f+fine*1.3f);
    float hue=sat(fbm(w*0.6f+V(9,3,1),4)*2.2f+0.5f+hot2*0.6f-wide*0.3f);
    V e=mixv(N.c1,N.c2,ss(0.3f,0.7f,hue));
    e=mixv(e,N.c3,sat(hot*1.1f+powf(f1,6.f)*0.25f));
    float light=0.22f+1.6f*hot+0.55f*wide+0.9f*hot2;
    col+=e*(gas*light*N.gain);
    col+=mixv(N.c1,N.c3,hot*0.8f)*((wide*0.05f+hot*0.22f)*(0.5f+mask)*N.gain*sat(0.8f+base));
    // dust in front, with rims lit from the core
    auto dustAt=[&](V dd,int o){V w2=dd*2.4f+off+V(7,2,9)+q*N.warp*0.8f; return fbm(w2,o,0.58f)+0.25f*(ridged(w2*1.5f,4)-0.45f);};
    float dn=mask+wide>0.02f?dustAt(d,9):-1;
    float dmask=sat(env*1.4f+shape)*ss(-0.2f,0.25f,base+shape+0.15f)*ss(0.02f,0.2f,mask+wide);
    float dust=ss(0.04f,0.36f,dn)*dmask;
    float thin=ss(-0.08f,0.2f,dn)*dmask;
    V toL=nrm(N.core-d*dot(N.core,d)+V(1e-4f,0,0));
    float rim=0;
    if(thin>0.01f&&wide>0.1f){float dl=dustAt(nrm(d+toL*0.03f),4), dl0=dustAt(d,4); rim=sat((dl0-dl)*6.f)*thin*(1-dust*0.8f);}
    col=col*vexp(N.dust*(dust*2.6f+thin*0.6f));
    col+=mixv(N.c3,N.c2,0.3f)*(rim*(1.5f*hot+0.4f*wide)*N.gain*0.25f);
    col+=N.c1*(thin*0.004f*N.gain);
  }
  return col;
}

static int doNebula(int argc,char**argv){
  int which=atoi(argv[2]); int n=atoi(argv[3]); string out=argv[4];
  Neb N;
  if(which==0){ // the Veil: teal and ember
    N={{0.03f,0.30f,0.48f},{0.55f,0.09f,0.13f},{1.0f,0.60f,0.30f},{0.7f,1.0f,1.4f},nrm({0.3f,1,0.25f}),nrm({-0.45f,0.2f,-1}),nrm({0.9f,-0.1f,0.3f}),0.10f,1.6f,0.45f,0.75f,3,0.05f};
  } else { // quiet deep field
    N={{0.10f,0.17f,0.42f},{0.32f,0.13f,0.34f},{0.75f,0.75f,1.0f},{0.45f,0.5f,0.6f},nrm({0.6f,0.7f,-0.3f}),nrm({0.8f,0.45f,0.4f}),nrm({-0.7f,0.5f,-0.6f}),-0.08f,1.0f,0.3f,0.7f,11,0.16f};
  }
  initNoise(N.seed);
  vector<float> img(6*n*n*3);
  #pragma omp parallel for schedule(dynamic,4)
  for(int row=0;row<6*n;row++){int f=row/n,y=row%n;
    for(int x=0;x<n;x++){V d=cubeDir(f,(x+.5f)/n*2-1,(y+.5f)/n*2-1);
      V c=nebula(N,d); size_t k=((size_t)row*n+x)*3; img[k]=c.x;img[k+1]=c.y;img[k+2]=c.z;}}
  savef(out,img); return 0;
}

// ------------------------------------------------------------------ explosion flipbook
// Output per pixel: temperature-emission, smoke light, alpha, extra
struct Blob{V d;float sp,r,ph;};
static int doBlast(int argc,char**argv){
  int n=atoi(argv[2]),F=atoi(argv[3]); string out=argv[4]; int seed=atoi(argv[5]);
  initNoise(seed); mt19937 R(seed); normal_distribution<float> nd; uniform_real_distribution<float> ud(0,1);
  vector<Blob> B; for(int i=0;i<14;i++){V d=nrm({nd(R),nd(R),nd(R)*0.6f});B.push_back({d,0.3f+0.42f*ud(R),0.24f+0.2f*ud(R),ud(R)*10});}
  vector<float> img((size_t)F*n*n*4);
  V L=nrm({-0.5f,0.7f,0.5f});
  #pragma omp parallel for schedule(dynamic,1)
  for(int fr=0;fr<F;fr++){
    float t=(fr+0.5f)/F;
    float grow=1-expf(-t*6.f); float rad=0.22f+0.62f*grow+0.16f*t;
    auto field=[&](V p,float&temp,int oct)->float{
      float best=1-len(p)/(rad*0.6f);
      for(auto&b:B){V c=b.d*(b.sp*rad*1.1f);float rr=b.r*rad*1.3f+0.04f;best=max(best,1-len(p-c)/rr);}
      if(best<-0.5f){temp=0;return 0;}
      V q=p*(2.4f/(0.45f+rad))+V(seed*1.f,t*0.5f,t*0.9f);
      float w1=fbm(q*0.8f,3), w2=fbm(q*0.8f+V(4,4,4),2);
      V qq=q+V(w1,w2,-w1)*0.8f;
      float bl=billow(qq*1.4f,oct);
      float disp=(bl-0.27f)*2.8f;
      float d=best+min(disp,0.45f)-0.75f*ss(0.35f,1.05f,t)*(0.6f+bl*1.5f);
      d=min(d,(best+0.5f)*2.f);
      float dens=sat(d*4.f);
      if(oct<4){temp=0;return dens;}
      float inner=sat(best*1.4f+0.25f);
      float tn=fbm(qq*1.6f+V(3,1,t*2.f),4);
      float cool=1.2f-t*2.0f;
      // crevices between billows stay hot longest
      float crev=sat(1.f-bl*3.2f);
      temp=sat((cool*(0.30f+inner*0.75f)+tn*0.8f+crev*0.5f*(1-t)*inner-0.12f)*ss(-0.25f,0.25f,best+0.25f-t*0.6f));
      return dens*(1-0.8f*ss(0.5f,1.f,t));
    };
    for(int y=0;y<n;y++)for(int x=0;x<n;x++){
      float u=(x+.5f)/n*2-1,v=1-(y+.5f)/n*2;
      float T=1,E=0,Li=0; const int S=56; float dz=2.4f/S; float j=rnd(x*7919+y*104729+fr);
      for(int i=0;i<S&&T>0.02f;i++){
        V p(u*1.15f,v*1.15f,1.2f-(i+j)*dz); float temp; float d=field(p,temp,5); if(d<=0.002f)continue;
        float a=1-expf(-d*dz*16.f);
        float sh=0; for(int k=1;k<=5;k++){float tt;sh+=field(p+L*(0.06f*k*k*0.6f+0.03f),tt,3);}
        float l=expf(-sh*0.9f);
        E+=T*a*temp; Li+=T*a*(0.12f+0.88f*l); T*=1-a;
      }
      float edge=ss(1.0f,0.85f,sqrtf(u*u+v*v));
      size_t k=(((size_t)fr*n+y)*n+x)*4; float al=(1-T);
      img[k]=al>1e-3f?E/al:0; img[k+1]=al>1e-3f?Li/al:0; img[k+2]=al*edge; img[k+3]=0;
    }
  }
  savef(out,img); return 0;
}

// ------------------------------------------------------------------ cloud / smoke puffs
// Output: light from +x, light from +y, light from +z (front), alpha. Packed later as two maps.
static int doPuff(int argc,char**argv){
  int n=atoi(argv[2]),F=atoi(argv[3]); string out=argv[4]; int kind=atoi(argv[5]);
  vector<float> img((size_t)F*n*n*8);
  for(int fr=0;fr<F;fr++){
    initNoise(100+fr*7+kind*31); mt19937 R(fr*13+kind); normal_distribution<float> nd; uniform_real_distribution<float> ud(0,1);
    vector<Blob> B; int nb=kind==0?16:9;
    for(int i=0;i<nb;i++){
      if(kind==0){ // cumulus: wide flat base, heaped top
        float x=(ud(R)*2-1)*0.62f; float h=(1-fabsf(x)/0.7f); V c(x,-0.25f+ud(R)*0.45f*h,(ud(R)*2-1)*0.25f); B.push_back({c,0,0.16f+0.2f*h*ud(R)+0.08f,0});}
      else {V c=V(nd(R),nd(R),nd(R))*0.25f;B.push_back({c,0,0.3f+0.2f*ud(R),0});}
    }
    auto field=[&](V p)->float{
      float best=-1;for(auto&b:B)best=max(best,1-len(p-b.d)/b.r);
      if(best<-0.6f)return 0;
      V q=p*(kind==0?3.2f:2.6f)+V(fr*5.f,0,0);
      float w=fbm(q*0.7f,3); V qq=q+V(w,-w,w*0.5f)*(kind==0?0.5f:1.1f);
      float d;
      if(kind==0){d=best+min((billow(qq,6)-0.3f)*2.2f,0.5f); d=min(d,(best+0.6f)*1.5f); d*=ss(-0.48f,-0.30f,p.y+w*0.1f); d-= (1-ss(-0.48f,-0.3f,p.y))*0.5f;}
      else {d=best+fbm(qq,6,0.55f)*1.3f-0.1f; d=min(d,(best+0.6f)*1.2f);}
      return sat(d*(kind==0?4.f:2.2f));
    };
    float ext=kind==0?16.f:6.f;
    V Ls[6]={{1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1}};
    #pragma omp parallel for schedule(dynamic,2)
    for(int y=0;y<n;y++)for(int x=0;x<n;x++){
      float u=(x+.5f)/n*2-1,v=1-(y+.5f)/n*2; float T=1; float acc[6]={0}; const int S=48; float dz=2.f/S; float j=rnd(x*31+y*7717);
      for(int i=0;i<S&&T>0.02f;i++){
        V p(u,v,1-(i+j)*dz); float d=field(p); if(d<0.003f)continue; float a=1-expf(-d*dz*ext);
        for(int l=0;l<6;l++){float sh=0;float st=0.05f;V q=p;for(int k=0;k<5;k++){q+=Ls[l]*st;sh+=field(q)*st;st*=1.6f;}
          float tr=expf(-sh*ext*0.55f)*0.75f+expf(-sh*ext*0.12f)*0.25f; acc[l]+=T*a*tr;}
        T*=1-a;
      }
      float al=1-T; float edge=ss(1.f,0.8f,max(fabsf(u),fabsf(v)));
      size_t k=(((size_t)fr*n+y)*n+x)*8;
      for(int l=0;l<6;l++)img[k+l]=al>1e-3f?acc[l]/al:0.5f; img[k+6]=al*edge;
    }
  }
  savef(out,img); return 0;
}

// ------------------------------------------------------------------ cloud dome
// A raymarched cumulus layer seen from below, stored as an azimuth/elevation panorama.
// Output: sun light, sky light, alpha. Row 0 is the zenith; elevation = (1-v)^2 * 90 degrees.
static const int VN=128; static vector<float> volA, volB;
static float worley3(V p,int per,uint32_t seed){
  int X=floorf(p.x),Y=floorf(p.y),Z=floorf(p.z); float best=9;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
    int a=X+i,b=Y+j,c=Z+k; uint32_t h=hsh(((a%per+per)%per)*73856093u^((b%per+per)%per)*19349663u^((c%per+per)%per)*83492791u^seed);
    V q(a+rnd(h),b+rnd(h+1),c+rnd(h+2)); best=min(best,len(q-p));}
  return best;
}
static float pnoise(V p,int per){ // periodic gradient noise
  float fx=floorf(p.x),fy=floorf(p.y),fz=floorf(p.z); int X=fx,Y=fy,Z=fz; float x=p.x-fx,y=p.y-fy,z=p.z-fz; float u=fade(x),v=fade(y),w=fade(z);
  auto g=[&](int i,int j,int k){int a=((X+i)%per+per)%per,b=((Y+j)%per+per)%per,c=((Z+k)%per+per)%per;V q=grad[perm[perm[perm[a&255]+(b&255)]+(c&255)]];return q.x*(x-i)+q.y*(y-j)+q.z*(z-k);};
  return mixf(mixf(mixf(g(0,0,0),g(1,0,0),u),mixf(g(0,1,0),g(1,1,0),u),v),mixf(mixf(g(0,0,1),g(1,0,1),u),mixf(g(0,1,1),g(1,1,1),u),v),w)*1.6f;
}
static void buildVol(){
  volA.resize(VN*VN*VN); volB.resize(VN*VN*VN);
  #pragma omp parallel for
  for(int k=0;k<VN*VN*VN;k++){
    V p((k%VN+.5f)/VN,((k/VN)%VN+.5f)/VN,(k/(VN*VN)+.5f)/VN);
    float pf=0,a=0.5f; for(int o=0,f=4;o<5;o++,f*=2,a*=0.5f) pf+=a*pnoise(p*f,f);
    pf=sat(pf*0.9f+0.5f);
    float w1=1-worley3(p*4,4,11), w2=1-worley3(p*8,8,12), w3=1-worley3(p*16,16,13), w4=1-worley3(p*32,32,14);
    float wf=w1*0.625f+w2*0.25f+w3*0.125f;
    volA[k]=sat((pf-(wf-1.f))/(2.f-wf)); // perlin-worley
    volB[k]=sat(w2*0.6f+w3*0.28f+w4*0.12f);
  }
}
static inline float sampV(const vector<float>&A,V p){
  float x=p.x*VN,y=p.y*VN,z=p.z*VN; float fx=floorf(x),fy=floorf(y),fz=floorf(z);
  int X=(int)fx&(VN-1),Y=(int)fy&(VN-1),Z=(int)fz&(VN-1),X1=(X+1)&(VN-1),Y1=(Y+1)&(VN-1),Z1=(Z+1)&(VN-1);
  x-=fx;y-=fy;z-=fz; auto at=[&](int a,int b,int c){return A[(c*VN+b)*VN+a];};
  return mixf(mixf(mixf(at(X,Y,Z),at(X1,Y,Z),x),mixf(at(X,Y1,Z),at(X1,Y1,Z),x),y),mixf(mixf(at(X,Y,Z1),at(X1,Y,Z1),x),mixf(at(X,Y1,Z1),at(X1,Y1,Z1),x),y),z);
}
static inline float remap(float v,float a,float b,float c,float d){return c+(v-a)/(b-a)*(d-c);}
static const float CB=2300, CT=5000, ER=300000; // base, top, curvature radius
static V DSUN;
static float cover(float x,float z){
  float r=sqrtf(x*x+z*z);
  float n=fbm(V(x/16000.f,3.3f,z/16000.f),4,0.55f)+0.35f*fbm(V(x/5000.f,7.1f,z/5000.f),3);
  float c=sat(n*1.6f+0.66f);
  // keep the sky over the arena and around the sun clearer
  c*=mixf(0.45f,1.f,ss(2000,9000,r));
  float hl=sqrtf(DSUN.x*DSUN.x+DSUN.z*DSUN.z); float al=(x*DSUN.x+z*DSUN.z)/hl; float sd=fabsf(x*DSUN.z-z*DSUN.x)/hl;
  if(al>0) c*=mixf(0.1f,1.f,ss(900,3500,sd+max(0.f,al-9000)*0.5f));
  return c;
}
static float cdens(V p,float hgt,float cov,bool fine){
  float h=(hgt-CB)/(CT-CB); if(h<0||h>1||cov<0.02f) return 0;
  float top=0.35f+0.65f*cov*cov;
  float prof=ss(0.f,0.1f,h)*ss(top,top*0.25f,h);
  V q=V(p.x/13000.f,p.y/9000.f,p.z/13000.f)+V(h*0.06f,0,0);
  float b=sampV(volA,q);
  b=sat(remap(b,0.62f,0.95f,0,1));
  float d=sat(remap(b*prof,1-cov,1,0,1)*1.3f)*min(1.f,cov*2.f);
  if(d<=0) return 0;
  if(fine){
    float e=sampV(volB,p*(1/2600.f)+V(0.3f,0.1f,0));
    float e2=sampV(volB,p*(1/800.f));
    float er=mixf(e,1-e,sat(h*5))*0.8f+(1-e2)*0.2f;
    d=sat(remap(d,er*0.5f,1,0,1));
  }
  return d;
}
static inline float alt(V p){ return len(p+V(0,ER,0))-ER; }
static float hgf(float c,float g){float g2=g*g;return (1-g2)/(12.566f*powf(1+g2-2*g*c,1.5f));}
static int doDome(int argc,char**argv){
  int W=atoi(argv[2]),H=atoi(argv[3]); string out=argv[4];
  initNoise(77); DSUN=nrm({-0.78f,0.52f,-0.34f}); buildVol();
  // coverage map cache
  const int CN=1024; const float CR=70000; vector<float> cmap(CN*CN);
  #pragma omp parallel for
  for(int j=0;j<CN;j++)for(int i=0;i<CN;i++) cmap[j*CN+i]=cover((i+.5f)/CN*2*CR-CR,(j+.5f)/CN*2*CR-CR);
  auto cov=[&](float x,float z){float u=(x+CR)/(2*CR)*CN-.5f,v=(z+CR)/(2*CR)*CN-.5f; u=min(max(u,0.f),CN-1.01f); v=min(max(v,0.f),CN-1.01f);
    int i=u,j=v; u-=i;v-=j; return mixf(mixf(cmap[j*CN+i],cmap[j*CN+i+1],u),mixf(cmap[j*CN+CN+i],cmap[j*CN+CN+i+1],u),v);};
  vector<float> img((size_t)W*H*4);
  V ro(0,700,0);
  auto hit=[&](V d,float r){V o=ro+V(0,ER,0); double b=dot(o,d), c=(double)dot(o,o)-(double)(ER+r)*(ER+r); return (float)(-b+sqrt(b*b-c));};
  const float ext=0.016f;
  #pragma omp parallel for schedule(dynamic,2)
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){
    float az=(x+.5f)/W*6.2831853f, vv=1-(y+.5f)/H, el=vv*vv*1.5707963f;
    V d(cosf(el)*cosf(az),sinf(el),cosf(el)*sinf(az));
    float t0=hit(d,CB), t1=min(hit(d,CT),60000.f);
    float T=1,S=0,A=0,D=0; float mu=dot(d,DSUN);
    float ph=mixf(hgf(mu,0.6f),hgf(mu,-0.25f),0.35f)*12.566f;
    if(t0<t1){
      int N=110; float ds=(t1-t0)/N; ds=max(min(ds,160.f),25.f); float j=rnd(x*7919+y*104729);
      float t=t0+j*ds;
      for(int i=0;i<400&&t<t1&&T>0.01f;i++){
        V p=ro+d*t; float c=cov(p.x,p.z); float hg=alt(p);
        float dn=cdens(p,hg,c,true);
        if(dn>0.002f){
          float od=0, st=40; V q=p;
          for(int k=0;k<7;k++){q+=DSUN*(st*0.5f); od+=cdens(q,alt(q),cov(q.x,q.z),k<3)*st; q+=DSUN*(st*0.5f); st*=1.7f;}
          od*=ext;
          float l=0, aa=1, bb=1, cc=1;
          for(int o=0;o<4;o++){ l+=aa*expf(-od*bb)*mixf(1.f,ph,cc); aa*=0.55f; bb*=0.35f; cc*=0.5f; }
          float powder=1-expf(-dn*ext*300.f);
          l*=mixf(1.f,0.4f+0.9f*powder,0.6f*(1-sat(mu)));
          float h=(hg-CB)/(CT-CB);
          float up=cdens(p+V(0,250,0),hg+250,c,false)+cdens(p+V(0,700,0),hg+700,c,false);
          float amb=(0.35f+0.65f*sat(h*1.6f))*(0.45f+0.55f*expf(-up*1.5f));
          float a=1-expf(-dn*ext*ds);
          S+=T*a*l; A+=T*a*amb; D+=T*a*t; T*=1-a;
        }
        t+=ds;
      }
    }
    // high cirrus
    float tc=hit(d,9000); V pc=ro+d*tc;
    V cq(pc.x/26000.f,1.5f,pc.z/12000.f); float w=fbm(cq*1.2f,3);
    float ci=sat((fbm(cq+V(w*0.4f,0,w*0.25f),6,0.55f)+0.05f)*1.3f)*ss(-0.05f,0.35f,fbm(V(pc.x/40000.f,8,pc.z/40000.f),3))*0.3f;
    ci*=ss(90000,20000,tc);
    float al=1-T; float dist=al>1e-3f?D/al:tc;
    float fadeD=ss(58000,18000,dist);
    size_t k=((size_t)y*W+x)*4;
    float s1=al>1e-3f?S/al:1.2f, a1=al>1e-3f?A/al:0.9f; al*=fadeD;
    float tot=al+(1-al)*ci;
    if(tot>1e-4f){ s1=(s1*al+ (1.0f*mixf(1,ph,0.5f))*(1-al)*ci)/tot; a1=(a1*al+0.9f*(1-al)*ci)/tot; }
    img[k]=s1; img[k+1]=a1; img[k+2]=tot; img[k+3]=dist;
  }
  savef(out,img); return 0;
}

// ------------------------------------------------------------------ smoke plumes
// Tall columns leaning downwind. Output per pixel: light from +x, -x, +y, +z, -z, alpha.
static int doPlume(int argc,char**argv){
  int W=atoi(argv[2]),H=atoi(argv[3]),F=atoi(argv[4]); string out=argv[5];
  initNoise(321); buildVol();
  vector<float> img((size_t)F*W*H*6);
  for(int fr=0;fr<F;fr++){
    V off(fr*0.37f,fr*0.21f,fr*0.53f);
    // space: x -1..1, y 0..4 (aspect 1:2)
    auto field=[&](V p,bool fine)->float{
      float t=p.y/4.f; if(t<0||t>1) return 0;
      float cx=0.06f*sinf(t*6+fr*2.f);
      float r=0.10f+0.50f*powf(t,0.65f);
      float dx=(p.x-cx)/r, dz=p.z/r; float rr=sqrtf(dx*dx+dz*dz);
      if(rr>1.7f) return 0;
      float sc=1.f/(1.2f+t*1.2f);
      V q=V((p.x-cx)*sc*0.8f,p.y*0.5f,p.z*sc*0.8f)+off;
      float b=sat(remap(sampV(volA,q),0.6f,0.95f,0,1));
      float d=(1.05f-rr)*1.0f+(b-0.5f)*0.8f;
      d=min(d,(1.7f-rr));
      d-=ss(0.5f,0.98f,t)*1.6f;
      if(d<=-0.1f) return 0;
      if(fine){ float e=1-sampV(volB,q*2.0f); d-=e*0.5f; }
      return sat(d*1.8f)*ss(0.f,0.05f,t)*(1-0.7f*ss(0.3f,1.f,t));
    };
    V Ls[5]={{1,0,0},{-1,0,0},{0,1,0},{0,0,1},{0,0,-1}};
    #pragma omp parallel for schedule(dynamic,4)
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){
      float u=(x+.5f)/W*2-1, v=(1-(y+.5f)/H)*4; float T=1,acc[5]={0}; const int S=56; float dz=2.2f/S; float j=rnd(x*31+y*7717);
      for(int i=0;i<S&&T>0.02f;i++){
        V p(u,v,1.1f-(i+j)*dz); float d=field(p,true); if(d<0.003f) continue;
        float ext=8.f; float a=1-expf(-d*dz*ext);
        for(int l=0;l<5;l++){float sh=0,st=0.04f;V q=p;for(int k=0;k<6;k++){q+=Ls[l]*st;sh+=field(q,k<2)*st;st*=1.6f;}
          acc[l]+=T*a*(expf(-sh*ext*0.8f)*0.7f+expf(-sh*ext*0.2f)*0.3f);}
        T*=1-a;
      }
      float al=1-T; size_t k=(((size_t)fr*H+y)*W+x)*6;
      for(int l=0;l<5;l++) img[k+l]=al>1e-3f?acc[l]/al:0.5f;
      img[k+5]=al*ss(1.f,0.85f,fabsf(u));
    }
  }
  savef(out,img); return 0;
}

int main(int argc,char**argv){
  string m=argv[1];
  if(m=="nebula")return doNebula(argc,argv);
  if(m=="blast")return doBlast(argc,argv);
  if(m=="plume")return doPlume(argc,argv);
  if(m=="dome")return doDome(argc,argv);
  if(m=="puff")return doPuff(argc,argv);
  return 1;
}
