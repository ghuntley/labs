// Refinements for act 1. See tests/dark-city/ACTS.md.
import hotel from './hotel.js';
import automat from './automat.js';
import club from './club.js';
import lobby from './lobby.js';
import office from './office.js';
import automatScenes from './scenes/automat.js';
import clubScenes from './scenes/club.js';
import hotelScenes from './scenes/hotel.js';
import lobbyScenes from './scenes/lobby.js';
import officeScenes from './scenes/office.js';

export default {
  sets: { hotel, automat, club, lobby, office },
  dress: {},
  scenes: { ...automatScenes, ...clubScenes, ...hotelScenes, ...lobbyScenes, ...officeScenes },
  images: {},
  extra: [],
};
