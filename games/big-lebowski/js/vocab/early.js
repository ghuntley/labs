// Names added by the `early` part of the production. Pure data: no imports.
export default {
  models: {},  // { name: role } extra bodies or costumes (cast builds them)
  moves: { kneelBowl: 'kneelDunk', stoopHold: 'grab', hauled: 'flail', hauling: 'grab', sitSlumped: 'sitGround', kneelFish: 'kneelReach', backTurned: 'idle', sitBike: 'drive', sniffing: 'inspect',
    sitCarPhone: 'sitPhone', sitCarLap: 'sitRead', shush: 'shoo', sitLunge: 'drive', sitBail: 'sitForward', waveCase: 'cheer', lieRoll: 'lieSide', deflated: 'sad', signCheque: 'write' },   // { name: fallback move } extra poses; start seated ones with sit, lie, kneel...
  once: {},    // { name: fallback move } extra gestures
  sfx: [],     // extra sound names; the lead provides them
};
