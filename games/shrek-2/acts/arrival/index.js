// Act registry. Stages load eagerly (pure data); chapters load on demand.
import swamp from './stages/swamp.js';
import swamp_house from './stages/swamp-house.js';
import city from './stages/city.js';
import palace_front from './stages/palace-front.js';
import fiona_room from './stages/fiona-room.js';
import tavern from './stages/tavern.js';
export const stages = { 'swamp': swamp, 'swamp-house': swamp_house, 'city': city, 'palace-front': palace_front, 'fiona-room': fiona_room, 'tavern': tavern };
export const models = {};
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
