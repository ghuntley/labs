// Scene-linear fire colours, chosen for how they land after ACES tone mapping.
export const FIRE_GLSL = `vec3 fireRamp(float h){
  h = clamp(h, 0., 1.2);
  vec3 c = mix(vec3(.25, .008, 0.), vec3(.9, .06, 0.), smoothstep(0., .3, h));
  c = mix(c, vec3(1.7, .17, 0.), smoothstep(.25, .6, h));
  c = mix(c, vec3(2.6, .5, .005), smoothstep(.55, .9, h));
  return mix(c, vec3(4., 1.7, .08), smoothstep(.85, 1.2, h));
}
`;
