// Refinements for act 1. See tests/dark-city/ACTS.md.
import hotel from './hotel.js';
import automat from './automat.js';
import club from './club.js';
import lobby from './lobby.js';
import automatScenes from './scenes/automat.js';
import clubScenes from './scenes/club.js';
import hotelScenes from './scenes/hotel.js';
import lobbyScenes from './scenes/lobby.js';

export default {
  sets: { hotel, automat, club, lobby },
  dress: {},
  scenes: { ...automatScenes, ...clubScenes, ...hotelScenes, ...lobbyScenes },
  images: {},
  extra: [],
};
