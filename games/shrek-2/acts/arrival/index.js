// Act registry. Stages load eagerly (pure data); chapters load on demand.
import swamp from './stages/swamp.js';
import swamp_house from './stages/swamp-house.js';
import city from './stages/city.js';
import palace_front from './stages/palace-front.js';
import fiona_room from './stages/fiona-room.js';
import tavern from './stages/tavern.js';
import book from './stages/arr-book.js';
import ride from './stages/arr-ride.js';
import keep from './stages/arr-keep.js';
import chamber from './stages/arr-chamber.js';
import cottage from './stages/arr-cottage.js';
import beach from './stages/arr-beach.js';
import glade from './stages/arr-glade.js';
import road from './stages/arr-road.js';
import cabin from './stages/arr-cabin.js';
import dining from './stages/arr-dining.js';
import show from './stages/arr-show.js';
import royal from './stages/arr-royal.js';
import sky from './stages/arr-sky.js';
import coach from './stages/arr-coach.js';
import { MODEL_NAMES } from './lib/models.js';
export const stages = { 'arr-book': book, 'arr-ride': ride, 'arr-keep': keep, 'arr-chamber': chamber, 'arr-cottage': cottage, 'arr-beach': beach, 'arr-glade': glade, 'arr-road': road, 'arr-cabin': cabin, 'arr-dining': dining, 'arr-show': show, 'arr-royal': royal, 'arr-sky': sky, 'arr-coach': coach,
  'swamp': swamp, 'swamp-house': swamp_house, 'city': city, 'palace-front': palace_front, 'fiona-room': fiona_room, 'tavern': tavern };
export const models = Object.fromEntries(MODEL_NAMES.map(n => ['arr-' + n, () => import('./art/models.js').then(m => (V, p) => m.make(n, V, p))]));
export const chapters = {
  'prologue': () => import('./prologue.js'),
  'honeymoon': () => import('./honeymoon.js'),
  'homecoming': () => import('./homecoming.js'),
  'invitation': () => import('./invitation.js'),
  'journey': () => import('./journey.js'),
  'arrival': () => import('./arrival.js'),
  'dinner': () => import('./dinner.js'),
  'godmother': () => import('./godmother.js'),
  'deal': () => import('./deal.js'),
  'poison-apple': () => import('./poison-apple.js'),
};
