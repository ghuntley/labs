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
import corridor from './corridor.js';
import flat from './flat.js';
import bridge from './bridge.js';
import automatScenes from './scenes/automat.js';
import billboardScenes from './scenes/billboard.js';
import bridgeScenes from './scenes/bridge.js';
import clockScenes from './scenes/clock.js';
import clubScenes from './scenes/club.js';
import corridorScenes from './scenes/corridor.js';
import flatScenes from './scenes/flat.js';
import hotelScenes from './scenes/hotel.js';
import lobbyScenes from './scenes/lobby.js';
import mayScenes from './scenes/may.js';
import officeScenes from './scenes/office.js';
import precinctScenes from './scenes/precinct.js';
import streetScenes from './scenes/street.js';
import images from './images.js';

export default {
  sets: { hotel, automat, club, lobby, office, precinct, billboard, may, street, corridor, flat, bridge },
  dress: {},
  scenes: { ...automatScenes, ...billboardScenes, ...bridgeScenes, ...clockScenes, ...clubScenes, ...corridorScenes, ...flatScenes, ...hotelScenes, ...lobbyScenes, ...mayScenes, ...officeScenes, ...precinctScenes, ...streetScenes },
  images,
  extra: [],
};
