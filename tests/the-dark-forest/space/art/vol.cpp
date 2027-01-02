// Offline volumetric renderer for the flipbooks of the Doomsday Battle. Noise helpers adapted from tests/xwing/art/vol.cpp.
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

static float worley(V p,uint32_t seed){
  int X=floorf(p.x),Y=floorf(p.y),Z=floorf(p.z); float best=9;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
    int a=X+i,b=Y+j,c=Z+k; uint32_t h=hsh(a*73856093u^b*19349663u^c*83492791u^seed);
    V q(a+rnd(h),b+rnd(h+1),c+rnd(h+2)); best=min(best,len(q-p));}
  return best;
}
struct Blob{V d;float sp,r,ph;};

// A fireball in vacuum. Output per pixel: temperature, light on the soot, alpha.
// kind 0: fusion fireball, a hard bright sphere that boils and tears open.
// kind 1: the bloom of molten metal, petals and streamers thrown outward around a hollow heart.
// kind 2: a conventional blast, lumpy and sooty. kind 3: a fuel blast in air, full and slow to cool.
static int doBlast(int argc,char**argv){
  int n=atoi(argv[2]),F=atoi(argv[3]); string out=argv[4]; int kind=atoi(argv[5]), seed=atoi(argv[6]);
  initNoise(seed); mt19937 R(seed); normal_distribution<float> nd; uniform_real_distribution<float> ud(0,1);
  vector<Blob> B; int nb=kind==0?18:kind==1?15:12;
  for(int i=0;i<nb;i++){V d=nrm({nd(R),nd(R),nd(R)*0.7f}); if(kind==1){float a=(i+ud(R)*0.8f)/nb*6.2832f; d=nrm({cosf(a),sinf(a),(ud(R)-0.5f)*1.8f});}B.push_back({d,0.35f+0.5f*ud(R),0.16f+0.2f*ud(R),ud(R)*10});}
  vector<float> img((size_t)F*n*n*3);
  V L=nrm({-0.5f,0.7f,0.5f});
  #pragma omp parallel for schedule(dynamic,1)
  for(int fr=0;fr<F;fr++){
    float t=(fr+0.5f)/F;
    float grow=1-expf(-t*(kind==0?7.f:4.5f));
    float rad=kind==0?0.18f+0.52f*grow+0.1f*t:kind==1?0.2f+0.45f*grow+0.18f*t:0.2f+0.55f*grow+0.15f*t;
    auto field=[&](V p,float&temp,bool fine)->float{
      temp=0; float r=len(p); if(r>rad*1.75f) return 0;
      V dir=p*(1/max(r,1e-4f));
      V q=p*(2.6f/(0.4f+rad))+V(seed*1.3f,t*0.6f,t*0.8f);
      float w1=fbm(q*0.8f,3), w2=fbm(q*0.8f+V(4,4,4),2);
      V qq=q+V(w1,w2,-w1)*(0.5f+0.6f*t);
      int oct=fine?6:3;
      if(kind==0){
        float best=1-r/(rad*0.85f);
        for(auto&b:B){V c=b.d*(b.sp*rad*(0.6f+0.7f*t));float rr=b.r*rad*1.5f;best=max(best,(1-len(p-c)/rr)*0.8f);}
        if(best<-0.6f) return 0;
        float bl=billow(qq*1.5f,oct), cell=fine?1-worley(qq*2.2f,seed):0.5f;
        float amp=0.5f+2.2f*ss(0.f,0.5f,t);
        float d=best+min((bl-0.27f)*amp+(cell-0.5f)*0.25f*t,0.5f)-0.9f*ss(0.45f,1.05f,t)*(0.5f+bl*1.6f);
        float dens=sat(d*5.f);
        if(!fine) return dens;
        float tn=fbm(qq*1.8f+V(3,1,t*2.f),4);
        float inner=sat(best*1.5f+0.3f), crev=sat(1.f-bl*3.f);
        float cool=1.25f-t*1.7f;
        temp=sat(cool*(0.45f+inner*0.7f)+tn*0.7f*ss(0.f,0.3f,t)+crev*0.45f*inner*(1-t)-0.1f+(0.5f-cell)*0.3f*t);
        temp*=ss(-0.3f,0.2f,best+0.3f-t*0.5f);
        return dens*(1-0.85f*ss(0.55f,1.f,t));
      }
      if(kind==1){
        // petals of molten metal flung outward, each a tapering streamer with a swollen head
        V pw=p+V(w1,w2,-w1)*0.3f*rad;
        float best=(1-r/(rad*0.6f))*(1-ss(0.2f,0.8f,t))-ss(0.4f,0.9f,t);
        float along=0;
        for(auto&b:B){
          float reach=(0.5f+b.sp*0.85f)*rad; float s=dot(pw,b.d)/reach; float sc=min(max(s,0.25f),1.f);
          V c=b.d*(sc*reach); float rr=b.r*rad*(0.4f+0.75f*sc*sc);
          float v=1-len(pw-c)/rr; if(v>best){best=v;along=sc;}
        }
        if(best<-0.6f) return 0;
        float bl=billow(qq*1.8f,oct);
        float rg=ridged(dir*3.f+V(r*1.5f,seed,0),fine?4:2);
        float d=best+min((bl-0.28f)*2.6f,0.5f)+(rg-0.45f)*0.6f-0.65f*ss(0.35f,1.f,t)*(0.5f+bl*1.5f);
        float dens=sat(d*4.f);
        if(!fine) return dens;
        float tn=fbm(qq*2.2f+V(1,7,t),4);
        float crev=sat(1.f-bl*3.f);
        temp=sat((1.0f-t*1.1f)*(0.35f+0.75f*sat(best*1.3f+0.2f))*(1.1f-0.4f*along)+tn*0.8f+crev*0.5f*(1-t*0.6f)-0.15f);
        return dens*(1-0.75f*ss(0.55f,1.f,t));
      }
      bool full=kind==3; float best=1-r/(rad*(full?0.85f:0.6f));
      for(auto&b:B){V c=b.d*(b.sp*rad*(full?0.95f:1.2f));float rr=b.r*rad*(full?1.9f:1.5f)+0.04f;best=max(best,1-len(p-c)/rr);}
      if(best<-0.5f) return 0;
      float bl=billow(qq*1.5f,oct);
      float d=best+min((bl-0.27f)*(full?2.0f:2.8f),0.45f)-(full?0.5f:0.75f)*ss(full?0.6f:0.35f,1.05f,t)*(0.6f+bl*1.5f);
      float dens=sat(d*4.f);
      if(!fine) return dens;
      float inner=sat(best*1.4f+0.25f), tn=fbm(qq*1.6f+V(3,1,t*2.f),4), crev=sat(1.f-bl*3.2f);
      if(full){ temp=sat(((1.2f-t*1.5f)*(0.35f+inner*0.7f)+tn*0.7f+crev*0.4f*(1-t)*inner-0.12f)*ss(-0.3f,0.2f,best+0.35f-t*0.6f)); return dens*(1-0.7f*ss(0.65f,1.f,t)); }
      temp=sat(((1.15f-t*2.1f)*(0.3f+inner*0.75f)+tn*0.8f+crev*0.5f*(1-t)*inner-0.12f)*ss(-0.25f,0.25f,best+0.25f-t*0.6f));
      return dens*(1-0.8f*ss(0.5f,1.f,t));
    };
    for(int y=0;y<n;y++)for(int x=0;x<n;x++){
      float u=(x+.5f)/n*2-1,v=1-(y+.5f)/n*2;
      float T=1,E=0,Li=0; const int S=64; float dz=2.6f/S; float j=rnd(x*7919+y*104729+fr*31);
      float ext=kind==1?11.f:16.f;
      for(int i=0;i<S&&T>0.02f;i++){
        V p(u*1.2f,v*1.2f,1.3f-(i+j)*dz); float temp; float d=field(p,temp,true); if(d<=0.002f)continue;
        float a=1-expf(-d*dz*ext);
        float sh=0,st=0.04f; V q=p; for(int k=0;k<5;k++){float tt;q+=L*st;sh+=field(q,tt,false)*st;st*=1.7f;}
        float l=expf(-sh*ext*0.6f);
        E+=T*a*temp; Li+=T*a*l; T*=1-a;
      }
      float edge=ss(1.0f,0.82f,sqrtf(u*u+v*v));
      size_t k=(((size_t)fr*n+y)*n+x)*3; float al=1-T;
      img[k]=al>1e-3f?E/al:0; img[k+1]=al>1e-3f?Li/al:0; img[k+2]=al*edge;
    }
  }
  savef(out,img); return 0;
}

// Lingering clouds of vapour and dust. Output: light from +x, -x, +y, -y, +z, -z, alpha.
// kind 0 billowing, kind 1 torn wisps.
static int doCloud(int argc,char**argv){
  int n=atoi(argv[2]),F=atoi(argv[3]); string out=argv[4]; int kind=atoi(argv[5]);
  vector<float> img((size_t)F*n*n*7);
  for(int fr=0;fr<F;fr++){
    initNoise(100+fr*7+kind*31); mt19937 R(fr*13+kind); normal_distribution<float> nd; uniform_real_distribution<float> ud(0,1);
    vector<Blob> B; for(int i=0;i<10;i++){V c=V(nd(R)*0.3f,nd(R)*0.22f,nd(R)*0.15f); if(len(c)>0.45f)c=nrm(c)*0.45f; B.push_back({c,0,0.25f+0.2f*ud(R),0});}
    auto field=[&](V p,int oct)->float{
      float best=-1;for(auto&b:B)best=max(best,1-len(p-b.d)/b.r);
      if(best<-0.9f)return 0;
      V q=p*2.4f+V(fr*5.f,0,0);
      V w(fbm(q*0.7f,3),fbm(q*0.7f+V(3,3,3),3),fbm(q*0.7f+V(7,1,3),2)); V qq=q+w*(kind?1.6f:0.9f);
      float d;
      if(kind==0) d=best+(billow(qq*1.3f,oct)-0.28f)*2.6f+fbm(qq,3)*0.6f-0.05f;
      else d=best*0.8f+fbm(qq*1.2f,oct,0.58f)*1.6f+(ridged(qq,oct)-0.45f)*0.8f-0.15f;
      d=min(d,(best+0.9f)*1.2f);
      return sat(d*(kind?1.6f:2.6f));
    };
    float ext=kind?5.f:8.f;
    V Ls[6]={{1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1}};
    #pragma omp parallel for schedule(dynamic,2)
    for(int y=0;y<n;y++)for(int x=0;x<n;x++){
      float u=(x+.5f)/n*2-1,v=1-(y+.5f)/n*2; float T=1; float acc[6]={0}; const int S=48; float dz=2.f/S; float j=rnd(x*31+y*7717);
      for(int i=0;i<S&&T>0.02f;i++){
        V p(u,v,1-(i+j)*dz); float d=field(p,6); if(d<0.003f)continue; float a=1-expf(-d*dz*ext);
        for(int l=0;l<6;l++){float sh=0;float st=0.05f;V q=p;for(int k=0;k<5;k++){q+=Ls[l]*st;sh+=field(q,3)*st;st*=1.6f;}
          acc[l]+=T*a*(expf(-sh*ext*0.6f)*0.75f+expf(-sh*ext*0.15f)*0.25f);}
        T*=1-a;
      }
      float al=1-T; float edge=ss(1.f,0.75f,sqrtf(u*u+v*v));
      size_t k=(((size_t)fr*n+y)*n+x)*7;
      for(int l=0;l<6;l++)img[k+l]=al>1e-3f?acc[l]/al:0.5f; img[k+6]=al*edge;
    }
  }
  savef(out,img); return 0;
}

// A looping tongue of flame, rising and tearing into licks. Output: temperature, density, alpha.
static int doFlame(int argc,char**argv){
  int n=atoi(argv[2]),F=atoi(argv[3]); string out=argv[4]; int seed=atoi(argv[5]); float wide=atof(argv[6]);
  initNoise(seed);
  vector<float> img((size_t)F*n*n*3);
  #pragma omp parallel for schedule(dynamic,1)
  for(int fr=0;fr<F;fr++){
    float t=(float)fr/F;
    auto turb=[&](V q,float tt)->float{
      V a=q+V(0,-tt*3.2f,tt*0.6f);
      V w(noise(a*0.8f),noise(a*0.8f+V(5,1,2)),noise(a*0.8f+V(1,8,3)));
      V b=a+w*1.3f;
      return fbm(b,4,0.55f)*1.5f+(ridged(b*1.3f,3)-0.45f)*0.9f;
    };
    auto field=[&](V p)->float{ // p.y 0..1
      float y=p.y; if(y<0||y>1) return 0;
      float rad=wide*powf(1-y,0.75f)*ss(-0.05f,0.18f,y)*1.25f+0.02f;
      V q(p.x*3.2f,y*3.0f,p.z*3.2f);
      float w1=t, w2=1-t; float n1=turb(q,t), n2=turb(q,t-1);
      float nz=(n1*w2+n2*w1)/sqrtf(w1*w1+w2*w2);
      float sw=noise(V(y*2-t*2,3.3f,1))*w2+noise(V(y*2-(t-1)*2,3.3f,1))*w1;
      float r=sqrtf((p.x-sw*0.5f*y)*(p.x-sw*0.5f*y)+p.z*p.z);
      float base=1-r/rad;
      float d=base*0.9f+nz*(0.5f+1.3f*y)-y*0.55f+0.1f;
      return sat(d*2.2f)*ss(0.f,0.06f,y);
    };
    for(int y=0;y<n;y++)for(int x=0;x<n;x++){
      float u=(x+.5f)/n*2-1,v=1-(y+.5f)/n; float E=0,D=0; const int S=28; float dz=1.4f/S;
      for(int i=0;i<S;i++){ V p(u,v,-0.7f+(i+.5f)*dz); float d=field(p); if(d<=0)continue; E+=d*d*dz; D+=d*dz; }
      float edge=ss(1.f,0.8f,fabsf(u))*ss(1.f,0.85f,v);
      size_t k=(((size_t)fr*n+y)*n+x)*3;
      float al=1-expf(-D*5.f);
      img[k]=sat(powf(1-expf(-E*3.2f),1.2f)*(1.1f-v*0.6f))*edge; img[k+1]=sat(D*2); img[k+2]=al*edge;
    }
  }
  savef(out,img); return 0;
}

int main(int argc,char**argv){
  if(string(argv[1])=="flame")return doFlame(argc,argv);
  string m=argv[1];
  if(m=="blast")return doBlast(argc,argv);
  if(m=="cloud")return doCloud(argc,argv);
  return 1;
}
