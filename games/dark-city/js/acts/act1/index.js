// Refinements for act 1. See tests/dark-city/ACTS.md.
import hotel from './hotel.js';
import automat from './automat.js';
import club from './club.js';
import lobby from './lobby.js';
import office from './office.js';
import precinct from './precinct.js';
import billboard from './billboard.js';
import may from './may.js';
import street from './street.js';
import automatScenes from './scenes/automat.js';
import billboardScenes from './scenes/billboard.js';
import clubScenes from './scenes/club.js';
import hotelScenes from './scenes/hotel.js';
import lobbyScenes from './scenes/lobby.js';
import mayScenes from './scenes/may.js';
import officeScenes from './scenes/office.js';
import precinctScenes from './scenes/precinct.js';
import streetScenes from './scenes/street.js';
import images from './images.js';

export default {
  sets: { hotel, automat, club, lobby, office, precinct, billboard, may, street },
  dress: {},
  scenes: { ...automatScenes, ...billboardScenes, ...clubScenes, ...hotelScenes, ...lobbyScenes, ...mayScenes, ...officeScenes, ...precinctScenes, ...streetScenes },
  images,
  extra: [],
};
