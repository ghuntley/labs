// Davo rides shotgun. Truckies chime in on UHF channel 40.
const LINES = {
  start: ["Righto. Perth's that way. Don't hit anything.", "Tank's full, esky's full, let's go.", "Eyre Highway, midnight. What could go wrong?"],
  roo: ["SKIPPY! Bloody hell!", "Roo! Roo! ROO!", "That roo's got a death wish, mate."],
  bar: ["Roo bar earned its keep. She'll be right.", "Bent the bull bar. Worth every cent."],
  hurt: ["That'll buff out.", "Ute's making a new noise now.", "Mate. The panel beater in Ceduna's gonna love us."],
  wombat: ["WOMBAT. It's like hitting a besser block.", "The wombat's fine. The ute is not."],
  camel: ["A CAMEL?! In Australia?!", "Feral camel. Two tonnes of nope."],
  emu: ["Emu's racing us! Floor it!", "Look at him go. Dumb as a box of hair."],
  miss: ["Too close, mate. Too close.", "Missed it by a whisker!", "My life flashed before my eyes. It was mostly servos."],
  train: ["Road train! Keep left!", "Fifty-three metres of truck coming at us."],
  cb: ["CB: \"Breaker, ute heading west, road train comin' through, keep her left.\"", "CB: \"Channel 40, big fella eastbound, watch the roos at the 90 mile.\"", "CB: \"Who's playing that Barnesy on channel 40?\""],
  fuel: ["Fuel light's on. Davo's nervous.", "Running on fumes and optimism."],
  servoSoon: ["Roadhouse ahead. Pull in on the left and stop.", "Servo lights! Pull in, I need a pie."],
  servo: ["Filled her up. Two pies and a Chiko roll, cheers.", "Fuel, pies, and a new roo bar. Living the dream."],
  chiko: ["Chiko roll power! Hold on!", "That's the Chiko kicking in."],
  offroad: ["Back on the bitumen, champ.", "You're in the saltbush, mate."],
  radio: ["Davo's changed the station. Again.", "Only two stations out here and both are rock."],
  beam: ["Dip your lights, there's a truck!", "High beam. See everything. Regret everything."],
  drift: ["Handbrake skid on the Nullarbor. Iconic.", "Sideways! Davo spilled his VB."],
  km: ["{n} km down. Only a thousand to go.", "{n} km. The road is still straight. It's always straight."],
  over: ["That's the end of the road trip.", "Call the RAC. Tell them it's a long one."],
  empty: ["Out of fuel. It's a long walk to Eucla."],
};

export function pick(key, vars = {}) {
  const pool = LINES[key];
  return pool[Math.floor(Math.random() * pool.length)].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}
