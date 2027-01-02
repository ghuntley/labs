// Which scene of the story a set is standing in for, so that one layout can dress differently.
import { hash } from '../../../core/util.js';

// [env, scene title, tag]
const LIST = [
  ['study', 'Marine Barracks, Washington', 'barracks'], ['study', "Colonel Chattan's office", 'chattan'], ['study', 'Above the tobacconist', 'tobacconist'],
  ['study', "Mr. Calagua's study", 'calagua'], ['study', "Colonel Comstock's office", 'comstock'], ['study', 'The Pontifex table', 'pontifex'],
  ['study', 'The meeting room', 'ultra'], ['study', "Comstock's briefing room", 'briefing'], ['study', 'Qwghlm House', 'qwghlm'], ['study', 'The mansion library', 'mansion'],
  ['hut', 'The huts of Bletchley Park', 'bletchley'], ['hut', 'Hut 6', 'hut6'],
  ['hotel', 'The Manila Hotel', 'manila'], ['hotel', 'The elevator lobby', 'elevator'], ['hotel', 'A Tokyo hotel lobby', 'tokyo'],
  ['hotel', 'Morning in the Manila Hotel', 'manila'], ['hotel', "Randy's room", 'foote'],
  ['bar', 'The Night in Question', 'campus'], ['bar', 'The Bomb and Grapnel', 'pirate'],
  ['airport', 'Tokyo airport', 'tokyo'], ['airport', 'Ninoy Aquino International Airport', 'naia'], ['airport', 'Customs at NAIA', 'naia'], ['airport', 'Kinakuta airport', 'kinakuta'],
  ['airport', 'Kinakuta at dusk', 'kinakuta'], ['airport', 'SFO arrivals', 'sfo'], ['airport', 'The international concourse', 'sfo'],
  ['brisbane', "Mrs. McTeague's boardinghouse", 'lodging'], ['brisbane', 'The parlor', 'parlor'], ['brisbane', "Mrs. McTeague's", 'lodging'], ['brisbane', 'Sunday dawn', 'bedroom'],
  ['house', "Avi's house in Pacifica", 'avi'], ['house', "Avi's house", 'avi'],
  ['cabinwood', "Otto's cabin", 'otto'], ['cabinwood', "Bischoff's room above the pub", 'bischoff'],
  ['plane', 'Over the Solomon Sea', 'bomber'], ['jail', 'Weeks in the cell', 'late'], ['vault', 'The Hall of Glory', 'glory'],
  ['cellar', 'The conspiracy', 'plot'], ['hold', 'Aground in Norway', 'aground'],
];
let table;
export function placeOf(S) {
  if (S.v.place) return S.v.place;
  table ||= new Map(LIST.map(([e, t, k]) => [hash(e + t) % 100000, k]));
  return table.get(S.seed) || '';
}
export const PLACES = LIST;
