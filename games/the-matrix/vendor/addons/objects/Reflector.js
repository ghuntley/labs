import{Color as R,Matrix4 as U,Mesh as V,PerspectiveCamera as k,Plane as z,ShaderMaterial as B,UniformsUtils as H,Vector3 as c,Vector4 as W,WebGLRenderTarget as I,HalfFloatType as q}from"../../three.module.min.js";class w extends V{constructor(P,o={}){super(P),this.isReflector=!0,this.type="Reflector",this.forceUpdate=!1,this.camera=new k;const l=this,S=o.color!==void 0?new R(o.color):new R(8355711),F=o.textureWidth||512,_=o.textureHeight||512,T=o.clipBias||0,d=o.shader||w.ReflectorShader,j=o.multisample!==void 0?o.multisample:4,i=new z,n=new c,s=new c,M=new c,u=new U,v=new c(0,0,-1),r=new W,m=new c,b=new c,f=new W,p=new U,t=this.camera,h=new I(F,_,{samples:j,type:q}),g=new B({name:d.name!==void 0?d.name:"unspecified",uniforms:H.clone(d.uniforms),fragmentShader:d.fragmentShader,vertexShader:d.vertexShader});g.uniforms.tDiffuse.value=h.texture,g.uniforms.color.value=S,g.uniforms.textureMatrix.value=p,this.material=g,this.onBeforeRender=function(e,A,x){if(s.setFromMatrixPosition(l.matrixWorld),M.setFromMatrixPosition(x.matrixWorld),u.extractRotation(l.matrixWorld),n.set(0,0,1),n.applyMatrix4(u),m.subVectors(s,M),m.dot(n)>0===!0&&this.forceUpdate===!1)return;m.reflect(n).negate(),m.add(s),u.extractRotation(x.matrixWorld),v.set(0,0,-1),v.applyMatrix4(u),v.add(M),b.subVectors(s,v),b.reflect(n).negate(),b.add(s),t.position.copy(m),t.up.set(0,1,0),t.up.applyMatrix4(u),t.up.reflect(n),t.lookAt(b),t.far=x.far,t.updateMatrixWorld(),t.projectionMatrix.copy(x.projectionMatrix),p.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),p.multiply(t.projectionMatrix),p.multiply(t.matrixWorldInverse),p.multiply(l.matrixWorld),i.setFromNormalAndCoplanarPoint(n,s),i.applyMatrix4(t.matrixWorldInverse),r.set(i.normal.x,i.normal.y,i.normal.z,i.constant);const a=t.projectionMatrix;f.x=(Math.sign(r.x)+a.elements[8])/a.elements[0],f.y=(Math.sign(r.y)+a.elements[9])/a.elements[5],f.z=-1,f.w=(1+a.elements[10])/a.elements[14],r.multiplyScalar(2/r.dot(f)),a.elements[2]=r.x,a.elements[6]=r.y,a.elements[10]=r.z+1-T,a.elements[14]=r.w,l.visible=!1;const C=e.getRenderTarget(),D=e.xr.enabled,O=e.shadowMap.autoUpdate;e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.setRenderTarget(h),e.state.buffers.depth.setMask(!0),e.autoClear===!1&&e.clear(),e.render(A,t),e.xr.enabled=D,e.shadowMap.autoUpdate=O,e.setRenderTarget(C);const y=x.viewport;y!==void 0&&e.state.viewport(y),l.visible=!0,this.forceUpdate=!1},this.getRenderTarget=function(){return h},this.dispose=function(){h.dispose(),l.material.dispose()}}}w.ReflectorShader={name:"ReflectorShader",uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:`
		uniform mat4 textureMatrix;
		varying vec4 vUv;

		#include <common>
		#include <logdepthbuf_pars_vertex>

		void main() {

			vUv = textureMatrix * vec4( position, 1.0 );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

			#include <logdepthbuf_vertex>

		}`,fragmentShader:`
		uniform vec3 color;
		uniform sampler2D tDiffuse;
		varying vec4 vUv;

		#include <logdepthbuf_pars_fragment>

		float blendOverlay( float base, float blend ) {

			return( base < 0.5 ? ( 2.0 * base * blend ) : ( 1.0 - 2.0 * ( 1.0 - base ) * ( 1.0 - blend ) ) );

		}

		vec3 blendOverlay( vec3 base, vec3 blend ) {

			return vec3( blendOverlay( base.r, blend.r ), blendOverlay( base.g, blend.g ), blendOverlay( base.b, blend.b ) );

		}

		void main() {

			#include <logdepthbuf_fragment>

			vec4 base = texture2DProj( tDiffuse, vUv );
			gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};export{w as Reflector};
