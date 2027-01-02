// Carries shot lighting and the skin controls into the light probe of cast/skinlight.js when that
// probe does not read them itself. A probe that calls mxShotBegin is left alone.

const Q = 'vec3 Q = P + F * 0.08;';
const AMB = 'amb *= 0.3183;';
const SUN = 'vec3 L = MX_SUN.xyz, c = MX_SUNC.rgb;';
const SUMS = 'float aL = cLum(amb), dL = cLum(dir);';
const FILL = /vec3 fill = MX_KEY1\.rgb \* lvl \* ([\d.]+);/;
const SHAPE = /(float shapeK = [^;]+;)/;
const BAL = 'vec3 bal = cBalance(ref);';
const LV = 'float lv = cLevel(x);';
const VIS = 'if (fl >= 16) att *= cVis(';

export function bridgeProbe(vs) {
  if (!vs.includes('#define C_PROBE') || !vs.includes(Q) || !vs.includes('#define MX_SHOTRIG')) return vs;
  const main = vs.indexOf(Q);
  if (vs.indexOf('mxShotBegin(', main - 400) >= 0 || vs.includes('mxSkinKeep()') && /=\s*mxSkinKeep\(/.test(vs)) return vs;
  if (![AMB, SUN, SUMS, BAL, LV].every(s => vs.includes(s))) return vs;
  return vs
    .replace(Q, Q + ' mxShotBegin(P); vec3 mxKeep = mxSkinKeep();')
    .replace(AMB, 'amb = mxShotAmb(amb, F); dom *= mix(1.0, MX_SHOT2.z, mxShotW); ' + AMB)
    .replace(SUN, SUN + ' c *= mxShotSun();')
    .replace(VIS, 'if (fl >= 16 && !mxShotOwn(li)) att *= cVis(')
    .replace(SUMS, `if (mxShotW > 0.0) { float rl = cLum(MX_SHOT6.rgb) * 0.5 * mxShotW; bsum += MX_SHOT5.xyz * rl; bL += rl; }\n  ${SUMS}`)
    .replace(FILL, 'vec3 fill = MX_KEY1.rgb * lvl * $1 * mix(1.0, MX_SHOT3.w, mxShotW);')
    .replace(SHAPE, '$1 shapeK *= mxKeep.z;')
    .replace(BAL, 'vec3 bal = mix(vec3(1.0), cBalance(ref), mxKeep.x);')
    .replace(LV, 'float lv = pow(max(cLevel(x), 1e-3), mxKeep.y); if (lv > 1.0) lv = pow(lv, 1.0 - MX_SKIN2.z);')
    .replace('vec3 g = bal * uSkinC.rgb * lv * even;', 'vec3 g = bal * mix(vec3(1.0), uSkinC.rgb, mxKeep.x) * lv * even;')
    .replace('vec3 g = bal * uEyeG.rgb * lv', 'vec3 g = bal * mix(vec3(1.0), uEyeG.rgb, mxKeep.x) * lv');
}

const THRU = /cThru \+= cThrough\(rimD, V, cNg, cThin\) \* cLum\(MX_RIM\.rgb\) \* vLKey\.w \* 1\.2;/;
const SAT = 'float k = mix(1.0, cap / sat, uSkinG.z * cGuard);';
export function bridgeSkin(fs) {
  if (!fs.includes('#define C_PROBE') || fs.includes('mxSkinKeep()')) return fs;
  return fs
    .replace(THRU, m => m.replace('1.2;', '1.2 * mix(1.0, MX_SHOT3.w, mxShotW);'))
    .replace(SAT, 'float k = mix(1.0, cap / sat, uSkinG.z * cGuard * mix(0.4, 1.0, mxSkinKeep().x) * (1.0 - 0.5 * mxShotW));');
}

// The fixed dither of the first release's hair moves from frame to frame under temporal antialiasing.
const DITH = 'float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));';
export function bridgeHair(fs) {
  return fs.includes(DITH) ? fs.replace(DITH, 'float dith = mxDither(gl_FragCoord.xy);') : fs;
}
