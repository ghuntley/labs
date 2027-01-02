// Refinements for act 1. See tests/dark-city/ACTS.md.
import hotel from './hotel.js';
import automat from './automat.js';
import club from './club.js';
import lobby from './lobby.js';
import office from './office.js';
import precinct from './precinct.js';
import automatScenes from './scenes/automat.js';
import clubScenes from './scenes/club.js';
import hotelScenes from './scenes/hotel.js';
import lobbyScenes from './scenes/lobby.js';
import officeScenes from './scenes/office.js';
import precinctScenes from './scenes/precinct.js';

export default {
  sets: { hotel, automat, club, lobby, office, precinct },
  dress: {},
  scenes: { ...automatScenes, ...clubScenes, ...hotelScenes, ...lobbyScenes, ...officeScenes, ...precinctScenes },
  images: {},
  extra: [],
};
