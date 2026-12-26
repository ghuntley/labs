import { tuning } from "./tuning.js";

// Signed time remaining as a fraction of the song's approach time. Beat lines,
// heads and both ends of a sustain must all use the same projection.
export function travelRatio(d) {
  const travel = tuning.steadyTravel;
  if (!travel.enabled) {
    const p = travel.perspectiveRatio;
    return d < 0 ? d * travel.pastLineSpeedRatio : (1 + p) * d / (1 + p * d);
  }
  // Ease from the vanishing point into a straight run *through* the pads.
  // The quadratic term and its slope vanish together at the join. f(1) = 1.
  const far = Math.max(0, d - travel.straightZoneRatio) / (1 - travel.straightZoneRatio);
  return travel.hitSpeedRatio * d - (travel.hitSpeedRatio - 1) * far * far;
}

// The visual answer is never throttled. Only repeated muted strums share a cooldown.
export function laneCall(grade, errorSec, nowSec, lastDampSec) {
  const { enabled, callSec, refusalSec, soundCooldownSec } = tuning.timingCalls;
  const stray = grade === "stray";
  return {
    text: callText(grade, errorSec),
    untilSec: nowSec + (stray ? refusalSec : callSec),
    damp: enabled && stray && nowSec >= lastDampSec + soundCooldownSec,
  };
}

export function callText(grade, errorSec) {
  const hints = tuning.timingCalls.enabled;
  switch (grade) {
    case "good": return hints ? `GOOD\n${Math.round(Math.abs(errorSec) * 1000)} ms ${errorSec < 0 ? "early" : "late"}` : "GOOD";
    case "stray": return !hints ? "" : errorSec == null ? "OFF BEAT" : errorSec < 0 ? "EARLY" : "LATE";
    case "drop": return hints ? "DROPPED" : "";
    case "held": return "HELD!";
    default: return grade.toUpperCase();
  }
}
