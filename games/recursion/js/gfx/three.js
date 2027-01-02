import { ShaderChunk as C } from '../../../skyspine/vendor/three.module.min.js';
export * from '../../../skyspine/vendor/three.module.min.js';

// One invalid pixel would spread through the mips of a reflection into white blocks.
// Degenerate normals and tangent frames fall back to something finite, and no lit surface writes NaN.
C.normal_fragment_begin = C.normal_fragment_begin.replace('vec3 normal = normalize( vNormal );', 'vec3 normal = dot( vNormal, vNormal ) > 1e-8 ? normalize( vNormal ) : vec3( 0.0, 0.0, 1.0 );');
C.normalmap_pars_fragment = C.normalmap_pars_fragment.replace('( det == 0.0 ) ? 0.0 : inversesqrt( det )', '( det > 1e-30 ) ? inversesqrt( det ) : 0.0');
C.opaque_fragment = `{ uvec3 ex = floatBitsToUint( outgoingLight ) & uvec3( 0x7f800000u ); if ( any( equal( ex, uvec3( 0x7f800000u ) ) ) ) outgoingLight = vec3( 0.0 ); outgoingLight = clamp( outgoingLight, 0.0, 200.0 ); }\n` + C.opaque_fragment;
