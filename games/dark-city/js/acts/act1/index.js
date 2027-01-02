// Refinements for act 1. See tests/dark-city/ACTS.md.
import hotel from './hotel.js';
import automat from './automat.js';
import hotelScenes from './scenes/hotel.js';
import automatScenes from './scenes/automat.js';

export default {
  sets: { hotel, automat },
  dress: {},
  scenes: { ...hotelScenes, ...automatScenes },
  images: {},
  extra: [],
};
