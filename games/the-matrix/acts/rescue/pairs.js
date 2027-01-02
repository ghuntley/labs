// Layout of the two-person moments that view/pairs.js poses by hand. Pure data shared with the staging.
// Points are [right, up, forward] from the leading actor's origin, as actor.at() takes them.

// Neo hangs from the rope by his right hand and holds Morpheus below him by the wrist.
export const HANG = {
  rope: [0.1, 2.1, 0.24],
  clasp: [-0.42, 0.84, 0.18],
  neo: [-0.25, 1.53, 0.33],         // his face
  morpheus: [-0.68, 0.43, 0.45],    // Morpheus's face
  below: [-0.49, -1.32, 0.38],      // where Morpheus's origin sits
  turn: -0.7,                       // Morpheus's facing relative to Neo's
};

// Neo and Trinity after the haul: held close, then a step apart.
export const HOLD = { close: 0.25, apart: 0.56 };

// Smith bent over the seated prisoner with both hands on his head. Points in the prisoner's frame.
export const GRIP = {
  stand: [-0.3, 0, 0.62],           // where Smith's origin sits
  smith: [-0.15, 1.43, 0.33],        // his face
  morpheus: [0, 1.35, 0.18],        // Morpheus's face
};

// The cuffed wrists of the seated prisoner, behind the chair and just under its rails.
export const BOUND = { mid: [0, 0.6, -0.3], gap: 0.2 };

// Smith stoops behind the prisoner to speak beside his ear. Points in the prisoner's frame.
export const OVER = {
  stand: [-0.32, 0, -0.6],
  smith: [-0.23, 1.42, 0.04],
  look: [-0.1, 1.3, 1.6],
};

// An Agent at the prisoner's right drives a syringe into the side of his neck.
export const INJECT = {
  stand: [0.74, 0, -0.1],
  neck: [0.07, 1.19, 0.1],          // where the needle enters
  dir: [-0.95, 0.05, 0.3],          // the way the needle points
  length: 0.24,
};
