// How much of the body each move leaves to the acting layer.
// full: the whole standing body. torso, head, arms: weights. one: a single arm gestures. keep: hands stay where the move put them.
// talk: the move itself means talking, in this mood when no line is given. bed: the listening or idling group beneath.
// lean: a style the move colours mild lines with. hot: arms join in only above this strength of delivery.
// fidget: the group of small business allowed. turn: share of the turn toward a partner. level: see graft().
const R = {};
const set = (names, r) => { for (const n of names.split(' ')) R[n] = { torso: 1, head: 1, arms: [0, 0], ...r }; };

const FULL = { full: true, arms: [1, 1], fidget: 'stand' };
set('idle idle2', FULL);
set('listen', { ...FULL, bed: 'hear.calm' });
set('nervous', { ...FULL, bed: 'idle.nervous', lean: 'nervous', fidget: null });
set('angry', { ...FULL, bed: 'idle.angry', lean: 'angry', fidget: null });
set('talk', { ...FULL, talk: true, fidget: null });
set('talk2', { ...FULL, talk: 'warm', fidget: null });
set('talkAngry', { ...FULL, talk: 'angry', fidget: null });
set('rant', { ...FULL, talk: 'furious', fidget: null });
set('talkSad', { ...FULL, talk: 'sad', fidget: null });
set('talkNervous', { ...FULL, talk: 'anxious', fidget: null });
set('proud', { ...FULL, bed: 'hear.proud', lean: 'proud', fidget: null });

// attitudes held while standing
set('slouch', { full: true, arms: [1, 1], one: true, bed: 'hear.easy' });
set('arms', { full: true, torso: 0.8, head: 1, arms: [0.9, 0.9], one: true, hot: 0.75 });
set('clasped guard', { full: true, torso: 0.7, head: 1, arms: [0.9, 0.9], one: true, hot: 0.7 });
set('hips pockets', { full: true, torso: 0.8, head: 1, arms: [1, 1], one: true, hot: 0.6 });
set('think', { torso: 0.6, head: 0.8, arms: [0.8, 0.8], one: true, hot: 0.8 });
set('look sad', { torso: 0.8, head: 0.8, arms: [0.9, 0.9], one: true, hot: 0.6 });
set('menace', { full: true, torso: 0.8, head: 0.9, arms: [0.8, 0.8], one: true, hot: 0.85, bed: 'idle.angry' });
set('plead', { torso: 0.6, head: 0.9 });
set('whisper', { torso: 0.4, head: 0.4, turn: 0 });
set('phone phoneHold', { torso: 0.8, head: 0.8, arms: [1, 0] });
set('drinkHold smoke reach offer raise feel showHold wandHold foodHold hangHold staffHold trayHold backHold', { torso: 0.6, head: 0.9, arms: [0.9, 0] });
set('belly clutch', { torso: 0.5, head: 0.8 });
set('handsUp carry hold bowlHold boxHold cradleHold pageHold hands read inspect', { torso: 0.35, head: 0.7, turn: 0.4 });
set('rail lean', { torso: 0.4, head: 0.8, keep: true, turn: 0.5 });
set('cradle aim', { torso: 0.15, head: 0.5, keep: true, turn: 0 });
set('work table pour stir polish type cook write count search', { torso: 0.25, head: 0.6, keep: true, turn: 0.3 });
set('laugh', { torso: 0, head: 0.3, turn: 0 });

// seated
const SIT = { seat: true, arms: [1, 1], keep: true, fidget: 'sit', level: 0.6 };
set('sit', SIT);
set('sitTalk', { ...SIT, talk: true, fidget: null });
set('sitAngry', { ...SIT, talk: 'angry', fidget: null, level: 0.7 });
set('sitSlouch', { ...SIT, torso: 0.8, one: true, level: 0.75 });
set('sitForward', { ...SIT, torso: 0.8, level: 0.7 });
set('sitTable', { ...SIT, table: true, fidget: 'table', one: true, level: 0.7 });
set('sitStool', { ...SIT, table: true, fidget: 'table', one: true, level: 0.7 });
set('sitChair', { ...SIT, torso: 0.8, arms: [1, 0.7], one: true, fidget: null });
set('sitCar', { ...SIT, torso: 0.6, arms: [0.85, 0.85], one: true, level: 0.6, turn: 0.8 });
set('drive', { ...SIT, torso: 0.45, arms: [0.8, 0.8], one: true, hot: 0.8, fidget: null, turn: 0.6 });
set('sitThink', { ...SIT, torso: 0.5, head: 0.6, arms: [0.8, 0], fidget: null });
set('sitPhone', { ...SIT, torso: 0.7, head: 0.8, arms: [1, 0], fidget: null });
set('sitArms', { ...SIT, torso: 0.8, arms: [0.9, 0.9], one: true, hot: 0.8, fidget: null });
set('sitSprawl', { ...SIT, torso: 0.7, one: true, level: 0.8, fidget: null });
set('sitBall', { seat: true, torso: 0.4, head: 0.9, keep: true, turn: 0.5 });
set('sitPolish', { seat: true, torso: 0.2, head: 0.5, keep: true, turn: 0.3 });
set('sitHunch', { ...SIT, table: true, torso: 0.6, arms: [0.8, 0], one: true, hot: 0.7, fidget: null, level: 0.7 });
set('sitDespair', { seat: true, torso: 0.2, head: 0.2, keep: true, turn: 0 });
set('sitTurned', { ...SIT, table: true, one: true, fidget: null, level: 0.7, turn: 0.6 });
set('sitStoolPhone sitCarPhone', { ...SIT, torso: 0.6, head: 0.8, arms: [1, 0], one: true, fidget: null });
set('sitRead', { seat: true, torso: 0.3, head: 0.6, turn: 0.3 });
set('sitLaugh', { seat: true, torso: 0, head: 0.3, turn: 0 });
set('sitBed sitGround', { ...SIT, torso: 0.7, one: true, fidget: null });
set('lounge', { seat: true, torso: 0.3, head: 0.8, arms: [0, 0.7], keep: true, level: 0.5, turn: 0.4 });
set('recline bath', { seat: true, torso: 0.25, head: 0.8, arms: [0.6, 0.6], one: true, hot: 0.8, keep: true, level: 0.5, turn: 0.4 });
set('float', { torso: 0.15, head: 0.6, turn: 0 });
set('kneelUp kneel crouch', { seat: true, torso: 0.6, head: 0.9, arms: [0.8, 0.8], one: true });
set('kneelHold kneelReach', { seat: true, torso: 0.3, head: 0.7, keep: true });

export const NONE = { torso: 0, head: 0, arms: [0, 0], none: true };
export const WALK = { torso: 0.4, head: 0.8, arms: [0.7, 0.7], one: true, turn: 0.3 };
export const GESTURE = { torso: 0.3, head: 0.3, arms: [0, 0], turn: 0.5 };
const OTHER = { torso: 0.25, head: 0.6, arms: [0, 0], keep: true, turn: 0.3 };
const OTHER_SEAT = { ...OTHER, seat: true };

/** The room a move leaves. A move may carry its own as `room` (an object, a move name to copy, or false). */
export function roomFor(mv) {
  if (!mv) return NONE;
  if (mv.room === false) return NONE;
  if (mv.room) return typeof mv.room === 'string' ? R[mv.room] || OTHER : (mv._room ||= { torso: 0.6, head: 0.8, arms: [0, 0], seat: !!mv.seat, ...mv.room });
  if (mv.lie || mv.full || (mv.air && !R[mv.name])) return NONE;
  if (!mv.loop) return GESTURE;
  if (R[mv.name] && !mv.custom && !mv.legacy) return R[mv.name];
  if (mv.legacy && mv.def?.full) return NONE;
  if (/dance|jig|cheer|strut|modern|chorus|waltz|kickline|grapple|cower|flail|embrace|grab|bow|lift|hoist|sweep|hammer|brace|push|windUp|shoo|conduct|peekOver|slump|sitCry|kneelDunk/.test(mv.name) && !mv.custom) return NONE;
  return mv.seat ? OTHER_SEAT : OTHER;
}
export const handled = name => !!R[name];
export { R as ROOMS };
