// Conversation coverage for tests/project-hail-mary/shots.mjs (LIST=...).
const one = (name, set, cast, say, o = {}) => [name, set, cast, { say, cover: 1, ...o }];
const W = 'stratt@head grace=yellow@side leclerc@t1 dimitri@t2';
export const SHOTS = [
  one('lab-g', 'lab+rocky', 'grace@table rocky@tube', 'grace'), one('lab-r', 'lab+rocky', 'grace@table rocky@tube', 'rocky'),
  one('pit-g', 'cockpit+rocky+adrian', 'grace@seat rocky@bulb', 'grace', { mood: 'shock' }), one('pit-r', 'cockpit+rocky+adrian', 'grace@seat rocky@bulb', 'rocky'),
  one('tun-g', 'tunnel+lock+laptops', 'grace@near rocky@far', 'grace', { poses: { grace: 'float' } }), one('tun-r', 'tunnel+lock+laptops', 'grace@near rocky@far', 'rocky', { poses: { grace: 'float' } }),
  one('ward-s', 'wardroom', W, 'stratt', { mood: 'cold' }), one('ward-l', 'wardroom', W, 'leclerc', { mood: 'despair' }), one('ward-g', 'wardroom', W, 'grace', { cover: 5 }),
  one('earth-s', 'earthlab', 'grace=teacher@left stratt@right', 'stratt'), one('earth-g', 'earthlab', 'grace=teacher@left stratt@right', 'grace', { cover: 5 }),
  one('office-s', 'office+baikonur+dusk', 'grace=teacher@left stratt@right guard@door', 'stratt', { poses: { stratt: 'sit' }, mood: 'cold' }),
  one('class-a', 'classroom', 'grace=teacher@front abby@d1 larry@d2 jeff@d3', 'abby'), one('solo', 'lab', 'grace@table', 'grace'),
  one('dome-g', 'dome+meet', 'grace=old@left rocky@right', 'grace', { mood: 'fond' }), one('dorm-r', 'dorm+rocky', 'grace=hurt@left rocky@right', 'rocky'),
];
