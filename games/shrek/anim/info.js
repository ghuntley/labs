// Clips added by the animator, in the shape of CLIPS in engine/vocab.js.
export const CLIP_INFO = {};
const add = (flags, s) => { for (const e of s.split(' ')) { const [n, d, hit] = e.split(/[:,]/); CLIP_INFO[n] = { dur: +d, loop: flags.includes('l'), hold: flags.includes('h'), upper: flags.includes('u'), hit: hit ? +hit : +d * 0.45 }; } };
add('l', 'carry_shoulder:2 hoisted:1 stargaze:4 sad:4 angry:3 nervous:3 wait:4 read:4 work:3 squat:3 eavesdrop:3 chop_wood:1 cast:2 trudge:1.5 limp:2.5 reel:2.5 scamper:0.7 skip:1');
add('', 'flourish:2.4 cough:1.8 brush_off:2 dash:0.45 uppercut:0.7,0.3 axe_kick:0.9,0.45');
