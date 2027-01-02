import { randomInt } from 'node:crypto';
import { coalGame } from './coal-mine.mjs';
import { skate1997 } from './skate-1997.mjs';
import { act, battle, forfeit, validCommand, view } from '../../games/raccoon-sudoku/js/battle.js';
import { rules as paw } from '../../games/raccoon-sudoku/js/tuning.js';
import { openCourse, privateMatch } from './event-horizon-golf.mjs';
import * as keys from '../../games/grand-theft-raccoon/rules.js';
import { chronoFantasy } from './chrono-fantasy.mjs';
import { earthRoom, earthSave } from './earth.mjs';
import { lanternRoom } from './lantern-pop.mjs';
import { overcookedDuo } from './overcooked-duo.mjs';
import { youAreThePet } from './you-are-the-pet.mjs';
import { aiShowdown } from './ai-showdown.mjs';
import { violinHero } from './violin-hero.mjs';
import { rtsRevival } from './rts-revival.mjs';
import { afterburner } from './afterburner.mjs';
import { foreverWar } from './forever-war.mjs';
import { xwing } from './xwing.mjs';
import { feed } from './feed.mjs';
import { electricSheep } from './electric-sheep.mjs';
import { snowCrash } from './snow-crash.mjs';
import { hyperion } from './hyperion.mjs';
import { spaceballs } from './spaceballs.mjs';
import { redRising } from './red-rising.mjs';
import { leftHandOfDarkness } from './left-hand-of-darkness.mjs';
import { antimemetics } from './antimemetics.mjs';
import { threeBodyProblem } from './three-body-problem.mjs';
import { rendezvousWithRama } from './rendezvous-with-rama.mjs';
import { templeos } from './templeos.mjs';
import { endersGame } from './enders-game.mjs';
import { wrinkleInTime } from './wrinkle-in-time.mjs';
import { liveFreeOrDie } from './live-free-or-die.mjs';
import { blindsight } from './blindsight.mjs';
import { tombOfAnnihilation } from './tomb-of-annihilation.mjs';
import { hitchhikersGuide } from './hitchhikers-guide.mjs';
import { neuromancer } from './neuromancer.mjs';
import { recursion } from './recursion.mjs';
import { hammersSlammers } from './hammers-slammers.mjs';
import { integralTrees } from './integral-trees.mjs';
import { readyPlayerOne } from './ready-player-one.mjs';
import { howlingDark } from './howling-dark.mjs';
import { playerOfGames } from './player-of-games.mjs';
import { slaughterhouseFive } from './slaughterhouse-five.mjs';
import { eisenhorn } from './eisenhorn.mjs';
import { anathem } from './anathem.mjs';
import { azad } from './azad.mjs';
import { childrenOfMen } from './children-of-men.mjs';
import { darkCity } from './dark-city.mjs';
import { childrenOfTime } from './children-of-time.mjs';
import { diaspora } from './diaspora.mjs';
import { theMatrix } from './the-matrix.mjs';
import { jumper } from './jumper.mjs';
import { serviceModel } from './service-model.mjs';
import { timeEnoughForLove } from './time-enough-for-love.mjs';
import { houseOfLeaves } from './house-of-leaves.mjs';
import { theMartian } from './the-martian.mjs';
import { electricSheepFps } from './electric-sheep-fps.mjs';
import { adolescenceOfP1 } from './adolescence-of-p1.mjs';
import { cryptonomicon } from './cryptonomicon.mjs';
import { shrekTheThird } from './shrek-the-third.mjs';
import { justSendIt } from './just-send-it.mjs';
import { dungeonCrawlerCarl } from './dungeon-crawler-carl.mjs';
import { ghostDriver } from './ghost-driver.mjs';
import { flickerbeams } from './flickerbeams.mjs';
import { foundation } from './foundation.mjs';
import { bendingSim } from './bending-sim.mjs';
import { inception } from './inception.mjs';
import { orcGladiators } from './orc-gladiators.mjs';
import { htmlFishgame } from './html-fishgame.mjs';
import { rocketRoom } from './rocket-factory.mjs';
import { asiFactory } from './asi-factory.mjs';
import { validSave as rocketSave } from '../../games/rocket-factory/js/save.js';
import { handsOnRoom } from './hands-on.mjs';
import { musicScene } from './music-tycoon.mjs';
import { timePilot } from './time-pilot.mjs';
import { askTheAi } from './ask-the-ai.mjs';
import { oauth2 } from './oauth2.mjs';
import { cockroachSim } from './cockroach-sim.mjs';
import { chessDota } from './chess-dota.mjs';
import { freeflow } from './freeflow.mjs';
import { golemDuel } from './golem-duel.mjs';
import { enterpriseHell } from './enterprise-hell.mjs';
import { indiaTraffic } from './india-traffic.mjs';
import { stemAction } from './stem-action.mjs';
import { liveArena, partyRoom } from './atomic-bomberman.mjs';
import { fireSeason } from './fire-season.mjs';
import { trenchDawn } from './trench-dawn.mjs';
import { swoopyRules } from './swoopy.mjs';
import { barkingBestie } from './barking-bestie.mjs';
import { coveRoom } from './monkey-island.mjs';
import { medievalBattlebit } from './medieval-battlebit.mjs';
import { bloodcraftRealm, validRoster } from './bloodcraft.mjs';
import { bunkerCrawlRules } from './bunker-crawl.mjs';
import { lifeOfZeus } from './life-of-zeus.mjs';
import { firmRoom } from './tax-advisor.mjs';
import { flockRoom } from './farty-bird.mjs';
import { ndJourney } from './nd-journey.mjs';
import { rallyRoom, validSave as rallySave, validScore as rallyScore } from './frog-crossing.mjs';

export const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
export const exact = (value, ...keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));

// Closed documents throughout, including nested purchases and score metadata.
const shape = fields => data => exact(data, ...Object.keys(fields)) &&
  Object.entries(fields).every(([key, validate]) => validate(data[key]));
const count = (max, min = 0, step = 1) => n => integer(n, min, max) && n % step === 0;
const flag = value => typeof value === 'boolean';
const board = validate => ({ score, stats }) => validate(score) && exact(stats);
const game = (boards, validate) => ({ boards, slots: { auto: { 1: validate } } });
const points = count(20_000_000), yard = count(20_000_000, 0, 5), haul = count(1_000_000);
const metres = count(1_000_000), song = count(100_000), punches = board(count(1_000));
const songBest = shape({ score: song, stars: count(5, 1) });
const songs = ['stomp', 'tamworth', 'bondi'];
const setList = data => data !== null && typeof data === 'object' && !Array.isArray(data) &&
  Object.keys(data).length > 0 && Object.keys(data).every(id => songs.includes(id) && songBest(data[id]));

const lengths = { straight: 40, curve: 50, bend: 60 };
const rail = shape({
  best: count(15_480), pipe: count(100_000_000), wax: flag, runway: flag,
  extensions: ids => Array.isArray(ids) && ids.length <= 256 &&
    ids.every(id => typeof id === 'string' && Object.hasOwn(lengths, id)),
});
const drop = count(1_000_000_000), level4 = count(4), level3 = count(3);
const skycat = shape({
  bestScore: drop, bestCombo: drop, bucks: count(10_000_000_000), runs: count(1_000_000), pityCounter: count(6),
  upgrades: shape({ harness: level4, canopy: level4, magnet: level4, plush: level3 }),
  consumables: shape({ catnip: count(9) }), canopyIdx: level3,
});
const groove = count(1_000_000);
const loot = count(40_000);
const den = shape({
  best: loot, night: count(100_000, 1), total: count(10_000_000), caps: count(50_000_000),
  upgrades: shape({ paws: level3, pouch: level4, claws: level3, cans: level3, fur: level3 }),
});

// Checkpoint the workshop, not replay images, video titles or user settings.
// Knowledge determines level and perks. Altitude in dm, quality and fin position in hundredths.
const catalog = {
  nose: ['cap', 'paper', 'aero', 'fiberglass', 'titanium'],
  body: ['soda500', 'fizz2l', 'tandem', 'alutube', 'composite', 'orbital'],
  fins: ['cardboard', 'balsa', 'plastic', 'carbon', 'gimbal'],
  fuel: ['water', 'fizzy', 'solid_s', 'solid_l', 'cryo', 'hyper'],
  nozzle: ['cork', 'garden', 'chute_noz', 'delaval', 'vacbell'],
};
const parts = Object.keys(catalog);
const validKit = kit => exact(kit, ...parts) && parts.every(key => {
  const list = kit[key], ids = catalog[key];
  return Array.isArray(list) && list.length <= ids.length && list.includes(ids[0]) &&
    new Set(list).size === list.length && list.every(id => ids.includes(id));
});
const altitude = count(5_000_000), quality = count(135, 100), events = count(1_000_000);
const workshop = shape({
  cash: count(1_000_000_000), energy: count(100), knowledgeXp: count(100_000_000), bestDm: altitude,
  flights: events, choresDone: events, mealsCooked: events, fuelCrafted: events, mytubeUploads: events,
  subscribers: count(100_000_000_000), totalViews: count(1_000_000_000_000), ownedParts: validKit,
  rocket: r => exact(r, ...parts, 'finCount', 'finPos') && integer(r.finCount, 1, 4) && integer(r.finPos, 8, 45),
  fuelQuality: shape({ solid_s: quality, solid_l: quality, cryo: quality, hyper: quality }),
  modules: shape({ camera: flag, ejection: flag, wings: flag, autostage: flag }),
});

// Atomic Bomberman v1: client-reported poses from cached clients, kept apart
// from the refereed v2 arenas.
const bomberArena = {
  max: 8,
  validate(s, prev) {
    if (!exact(s, 'x', 'y', 'd', 'hp', 'k', 'w', 'b', 'f', 'p', 's', 'n', 'r')) return false;
    if (!integer(s.x, 0, 1500) || !integer(s.y, 0, 1100) || !integer(s.d, 0, 3) ||
        !integer(s.hp, 0, 2) || !integer(s.k, prev?.k ?? 0, 99) || !integer(s.w, prev?.w ?? 0, 9) ||
        !integer(s.b, 1, 8) || !integer(s.f, 1, 12) || !integer(s.p, 0, 255) ||
        !integer(s.s, 0, 7) || !integer(s.n, 0, 8) || !integer(s.r, 1, 30)) return false;
    return true;
  },
  validateEvent(e, prev) {
    return exact(e, 'n', 'k', 'x', 'y', 'f') && integer(e.n, (prev?.n ?? 0) + 1, 9999) &&
      integer(e.k, 1, 6) && integer(e.x, 0, 14) && integer(e.y, 0, 10) && integer(e.f, 1, 12);
  },
};

// Live combat is client-reported. A victim confirms the killing shot in its
// own state; keep that verdict immutable until the next death, even on respawn.
const yardLimit = 99_999_999;
const verdict = shape({ by: count(yardLimit), shot: count(yardLimit), cm: count(6000), w: count(2), head: flag });
const fighter = ['x', 'z', 'yaw', 'w', 'hp', 'k', 'd', 's', 'f', 'p', 'death'];
const bloodYard = {
  max: 8,
  validate(s, prev) {
    if (!exact(s, ...fighter, 'shield', 'rev') ||
        !integer(s.x, -2000, 2000) || !integer(s.z, -1700, 1700) || !integer(s.yaw, -3142, 3142) ||
        !integer(s.w, 0, 2) || !integer(s.hp, 0, 100) || !integer(s.s, prev?.s ?? 0, 9_999_999) ||
        !['k', 'd', 'f', 'p'].every(key => integer(s[key], prev?.[key] ?? 0, yardLimit))) return false;
    // Death increments d before the respawn. A living seat cannot turn its
    // shield back on, extend it or fire under it. Time left is in ms.
    if (!integer(s.shield, 0, 2800) || !flag(s.rev) || (s.rev && (s.w !== 2 || !s.hp || !s.f))) return false;
    if (s.shield && (s.hp !== 100 || s.rev || (!s.d && s.f) ||
        (prev?.d === s.d && (s.f !== prev.f || (prev.hp && s.shield > prev.shield))))) return false;
    if (!s.d) return s.hp > 0 && s.death === null;
    const v = s.death;
    return verdict(v) && (v.w !== 2 || (v.cm <= 225 && !v.head && !!v.by)) && !!v.by === !!v.shot && (s.d !== prev?.d ||
      Object.keys(v).every(key => v[key] === prev.death[key]) && (s.hp > 0 || !prev.hp));
  },
  // One event per trigger pull or saw tick, including every victim. Tuple fields:
  // target seat, target life (death count), damage, range in cm, headshot.
  validateEvent(e, prev) {
    if (!exact(e, 'shot', 'w', 'hits') || !integer(e.shot, (prev?.shot ?? 0) + 1, yardLimit) ||
        !integer(e.w, 0, 2) || !Array.isArray(e.hits) || !integer(e.hits.length, 1, e.w ? 7 : 1)) return false;
    const targets = new Set();
    for (const hit of e.hits) {
      if (!Array.isArray(hit) || hit.length !== 5) return false;
      const [id, life, damage, cm, head] = hit;
      if (targets.has(id) || !integer(id, 1, yardLimit) || !integer(life, 0, yardLimit) ||
          !integer(damage, 1, e.w || head ? 100 : 56) || !integer(cm, 0, 6000) || !integer(head, 0, 1)) return false;
      // 2.25 m sweep, body only, at most ceil(28 × Swagger) per tick.
      if (e.w === 2 && (cm > 225 || head || damage > 44)) return false;
      targets.add(id);
    }
    return true;
  },
};

// Val d’Acier: cm, milliradians. The victim retains the last verdict through
// respawn. No identities, clocks, arbitrary damage or free text on the wire.
const shotId = count(99_999_999), range = count(400), zone = count(5);
const fallen = shape({ by: shotId, shot: shotId, zone, m: range });
const pose = shape({ x: count(12000, -12000), y: count(4000, -2000), z: count(13000, -13000),
  yaw: count(3142, -3142), pitch: count(1450, -1450), hp: count(100), crouch: flag, scope: flag,
  shield: flag, kills: shotId, life: shotId, death: d => d === null || fallen(d) });
const bullet = shape({ shot: shotId, target: shotId, life: shotId, zone, m: count(400, 1) });
const valley = {
  max: 8,
  validate(s, prev) {
    if (!pose(s) || s.kills < (prev?.kills ?? 0) || s.life < (prev?.life ?? 0) ||
        (!s.hp && (s.scope || s.shield))) return false;
    // After deployment, only a new kill can start a protected camera cut.
    // A respawn or a coalesced death + respawn may also restore protection.
    if (s.shield && prev?.hp && prev.life === s.life && !prev.shield && s.kills === prev.kills) return false;
    if (!s.life) return s.hp > 0 && s.death === null;
    const v = s.death;
    if (!v || (v.by ? !v.shot || !v.zone || !v.m : v.shot || v.zone || v.m)) return false;
    return s.life !== prev?.life || (s.hp > 0 || !prev.hp) && Object.keys(v).every(k => v[k] === prev.death[k]);
  },
  validateEvent(e, prev) {
    return bullet(e) && e.shot > (prev?.shot ?? 0) && (e.target ? e.zone > 0 : !e.zone && !e.life);
  },
};

// Skyspine: world chainage in cm, air in cm above the seeded surface (not
// absolute altitude). Only a newer run in the same seat may rewind chainage.
const endless = count(Number.MAX_SAFE_INTEGER);
const classicRide = shape({ bestMs: count(600_000), bestScore: points, runs: count(1_000_000) });
const ride = { run: count(99_999_999, 1), s: endless, x: count(800, -800), v: count(3000),
  air: count(2500), lean: count(100, -100), pitch: count(80, -80), crash: count(112), steer: count(100, -100),
  dust: count(100), tuck: flag };
// Each airborne animation travels with its phase in thousandths. Keep the
// two original closed shapes for cached ridge-v1 clients during rollout.
const classicMoves = ['tailwhip', 'barspin', 'tabletop', 'superman'];
const legacyRide = { ...ride, drift: flag };
const legacyRider = shape(legacyRide), legacyStunt = shape({ ...legacyRide, phase: count(1000),
  trick: id => ['backflip', 'frontflip', 'spinLeft', 'spinRight', ...classicMoves].includes(id) });
const flipPose = { flip: id => ['backflip', 'frontflip', 'corkLeft', 'corkRight'].includes(id), flipPhase: count(1000) };
const trickPose = { trick: id => [...classicMoves, 'noHander', 'nacNac'].includes(id), phase: count(1000) };
const rider = shape(ride), flipping = shape({ ...ride, ...flipPose }), stunt = shape({ ...ride, ...trickPose });
const combined = shape({ ...ride, ...flipPose, ...trickPose });
const ridge = {
  max: 8,
  validate: (s, prev) => (rider(s) || legacyRider(s) ||
    ((flipping(s) || stunt(s) || combined(s) || legacyStunt(s)) && s.air > 0)) && (!s.crash || (!s.v && !s.air)) &&
    (!prev || s.run > prev.run || (s.run === prev.run && s.s >= prev.s)),
};

// Gapshift shares the current two-channel rider codec, not the legacy shapes.
// The convoy is clock-driven; clients never publish truck positions or times.
const convoy = {
  max: 8,
  validate: (s, prev) => (rider(s) || ((flipping(s) || stunt(s) || combined(s)) && s.air > 0)) &&
    (!s.crash || (!s.v && !s.air)) && (!prev || s.run > prev.run || (s.run === prev.run && s.s >= prev.s)),
};

// Maker Drift: decimetres, milliradians, clearance, action bits, ring count,
// points, deaths, last cutter (negative = bot), cutter life, breach count.
// The pilot can change on any snapshot; only the sender's own tuple has a
// persistent history. Keep the last verdict through respawn.
function worm(p, radius) {
  return Array.isArray(p) && p.length === 11 && integer(p[0], -radius, radius) && integer(p[1], -radius, radius) &&
    p[0] ** 2 + p[1] ** 2 <= radius ** 2 && integer(p[2], -3142, 3142) && integer(p[3], 0, 500) &&
    [0, 1, 2, 4, 8, 10, 12].includes(p[4]) && (!(p[4] & 3) || !p[3]) &&
    integer(p[5], 24, 40) && integer(p[6], 0, 999999) && integer(p[7], 0, 9999) &&
    integer(p[8], -7, 999999) && integer(p[9], 0, 9999) && integer(p[10], 0, 9999) &&
    (!!p[7] || (!p[8] && p[4] !== 1)) && (!!p[8] || !p[9]);
}
const erg = radius => ({
  max: 8,
  validate(s, prev) {
    if (!exact(s, 'p', 'g', 'b') || !integer(s.g, 0, 1) || !worm(s.p, radius) ||
        !Array.isArray(s.b) || s.b.length > 3 || !s.b.every(p => worm(p, radius))) return false;
    const p = s.p, q = prev?.p;
    return !q || (p[6] >= q[6] && p[7] >= q[7] && p[10] >= q[10] &&
      (p[7] !== q[7] || (p[8] === q[8] && p[9] === q[9] && (q[4] === 1 || p[4] !== 1 && p[5] >= q[5]))));
  },
});

// Million Jump: centimetres and hundredths of a pose. Only a new run can
// rewind progress. Terminal poses keep animating on the same landing.
const skater = shape({ run: count(99_999_999), style: count(3), count: count(8),
  state: s => ['ready', 'roll', 'air', 'fall', 'win'].includes(s), x: count(1000, -1000),
  s: count(6500), y: count(400), lean: count(100, -100), air: count(100), charge: count(100),
  age: count(400), impact: count(100) });
const basin = {
  max: 8,
  validate: (s, prev) => skater(s) && (s.count === 8) === (s.state === 'win') &&
    (s.state !== 'ready' || !s.s && !s.count) && (s.state === 'air' || !s.air && !s.y) &&
    (!prev || s.run > prev.run || s.run === prev.run && s.count >= prev.count && s.s >= prev.s &&
      (prev.state === 'ready' || prev.style === s.style) &&
      (!['win', 'fall'].includes(prev.state) || s.state === prev.state && s.age >= prev.age)),
};

// Railwing: centimetres relative to the moving threshold, centimetres/sec
// and milliradians. Room startsAt is the sole origin of the train clock.
const pilot = shape({ run: count(99_999_999, 1), score: endless, passes: count(1_000_000),
  phase: v => ['air', 'roll', 'climb'].includes(v), s: count(20000, -4500), x: count(4000, -4000),
  h: count(4000), v: count(2700, -500), vx: count(1100, -1100), vy: count(1100, -600),
  pitch: count(500, -500), bank: count(700, -700) });
const strip = { max: 8, validate: (s, prev) => pilot(s) &&
  (s.phase !== 'roll' || (!s.h && integer(s.x, -69, 69) && integer(s.s, 0, 9600))) &&
  (!prev || s.run > prev.run || (s.run === prev.run && s.passes >= prev.passes && s.score >= prev.score)) };

// Mega Drop: signed arc length from the bowl, world position (cm),
// radians and animation fractions in hundredths. Only a new run rewinds.
const dropScore = count(100_000);
const dropFields = { run: count(99_999_999, 1), tier: count(3), phase: count(4),
  s: count(4700, -12000), x: count(1500, -1500), y: count(9000), d: count(8000, -6000),
  a: count(160, -160), v: count(5000), lean: count(100, -100), tuck: count(100),
  flip: count(100), spin: count(100), grab: count(100), slam: count(170),
  best: dropScore, score: dropScore, peak: count(180) };
// Keep carton clients on ramp-v1. Bowling retains the same pose/phase
// numbers (lane is the grounded part of phase 2), with one run per ball.
const dropPose = shape(dropFields), seriesScore = count(90);
const bowlPose = shape({ ...dropFields, d: count(10600, -6000), best: seriesScore, score: seriesScore,
  lane: count(1), frame: count(3, 1), strikes: count(5), pins: count(50) });
const megaRamp = {
  max: 8,
  validate(s, prev) {
    if (dropPose(s)) {
      if (s.phase < 3 && (s.score || s.slam)) return false;
    } else if (!bowlPose(s) || (s.lane && s.phase !== 2) || (s.phase < 3 && s.slam) ||
        s.strikes * 10 > s.pins || s.pins > (s.frame === 3 ? 50 : s.frame * 10)) return false;
    return !prev || s.run > prev.run || (s.run === prev.run && s.tier === prev.tier && s.frame === prev.frame &&
      s.phase >= prev.phase && s.s >= prev.s && (!s.frame || (s.pins >= prev.pins && s.score >= prev.score && s.strikes >= prev.strikes)));
  },
};

// Arch 600: last secure rung and interpolated body / hand locations in
// hundredths of a rung. A dyno can reach at most three bars ahead.
const hanging = shape({ bar: count(600, 1), p: count(60000, 100), l: count(60000, 100), r: count(60000, 100),
  a: count(1100, -1100), sway: count(100, -100), drop: count(600), left: count(100), right: count(100) });
const arch = {
  max: 8,
  validate: (s, prev) => hanging(s) && s.bar >= (prev?.bar ?? 1) &&
    [s.p, s.l, s.r].every(n => integer(n, s.bar * 100, s.bar * 100 + 300)),
};

// Keep the v2 packet, including one-way plunges from cached clients. Only a
// short drop on a roped bar can reverse. Samples may skip the entire re-grab.
// Mirror ROPE_BARS and ROPE_DROP (cm) from Arch 600's separately packaged race.js.
const archRopeBars = 30, archRopeDrop = 250;
const climber = shape({ bar: count(600), p: count(60040), l: count(60040), r: count(60040),
  a: count(1200, -1200), sway: count(100, -100), left: count(100), right: count(100),
  drop: count(21600), drift: count(800, -800) });
const crossing = {
  max: 8,
  validate: (s, prev) => climber(s) && s.bar >= (prev?.bar ?? 0) &&
    [s.p, s.l, s.r].every(n => integer(n, s.bar * 100, s.bar * 100 + 340)) &&
    (!prev?.drop || (prev.bar <= archRopeBars && prev.drop <= archRopeDrop) ||
      (s.bar === prev.bar && s.drop >= prev.drop)),
};
// Articulated crossing. Angles in centiradians, lengths in cm. The clip
// follows the secure bar, not the airborne position or either extending arm.
const jointAngle = count(260, -260);
const articulated = shape({ bar: count(600), p: count(60050), a: count(155, -155), pitch: count(250, -350),
  armL: jointAngle, armR: jointAngle, legL: jointAngle, legR: jointAngle, left: count(1), right: count(1),
  length: count(78, 62), lift: count(100, -100), sway: count(100, -100), drop: count(21600), drift: count(1200, -1200) });
const crossingV3 = {
  max: 8,
  validate: (s, prev) => articulated(s) && s.bar >= (prev?.bar ?? 0) &&
    integer(s.p, s.bar * 100, s.bar * 100 + 350) && (s.bar > archRopeBars || s.drop <= archRopeDrop) &&
    (!s.drop || (s.left === 1 && s.right === 1)) &&
    (!prev?.drop || prev.bar <= archRopeBars || (s.bar === prev.bar && s.drop >= prev.drop)),
};
const archTime = ({ score, stats }) => exact(stats, 'ms') && integer(stats.ms, 1, 86_400_000) && score === 86_400_000 - stats.ms;

// Wingline: centimetres, milliradians, tuck/canopy in hundredths. A new
// launch can rewind the course; skipped packets can span whole phases.
const flightScore = count(26840, 0, 10);
const wing = shape({ run: count(99_999_999, 1), phase: count(3), x: count(14000, -14000),
  h: count(120000), s: count(370000), bank: count(850, -850), pitch: count(1100, -1100),
  tuck: count(100), open: count(100), gates: count(18), score: flightScore });
const gulf = {
  max: 8,
  validate: (s, prev) => wing(s) &&
    (s.phase === 3 ? s.h === 0 && s.open === 100 : s.h > 0) &&
    (s.phase < 2 ? !s.open && s.s <= 310100 && Math.abs(s.x) <= 8500 : !s.tuck && s.s >= 291000 && s.h <= 20700) &&
    (s.phase !== 0 || (s.s <= 2400 && s.h === 120000 && !s.gates && !s.score)) &&
    (!prev || s.run > prev.run || (s.run === prev.run && s.phase >= prev.phase && s.s >= prev.s &&
      s.h <= prev.h && s.open >= prev.open && s.gates >= prev.gates && s.score >= prev.score)),
};

// Ping Zero: chart pixels, milliradians, px/s. A seat lasts at most one
// hunt. Launch events carry no target or damage; victims report their hull.
const trenchScore = count(20_000_000, 0, 50);
const chart = { x: count(400, -400), y: count(400, -400) };
const torpedo = { ...chart, vx: count(460, -460), vy: count(460, -460) };
const onChart = p => p.x ** 2 + p.y ** 2 <= 401 ** 2;
const underway = t => onChart(t) && Math.abs(Math.hypot(t.vx, t.vy) - 460) < 1;
const launch = shape({ shot: shotId, ...torpedo });
const sub = shape({ ...chart, heading: count(3142, -3142), pingAgeMs: count(9999), pingSeq: shotId,
  loud: flag, shot: shotId, torpedo: shape({ ...torpedo, active: flag }), score: trenchScore,
  hull: count(100), alive: flag, by: shotId, hit: shotId });
const trench = {
  max: 8,
  validate(s, prev) {
    if (!sub(s) || !onChart(s) || s.alive !== !!s.hull || !!s.by !== !!s.hit ||
        (!s.pingSeq && s.pingAgeMs !== 9999) || (prev && (!prev.alive || s.score < prev.score ||
          s.shot < prev.shot || s.pingSeq < prev.pingSeq || (s.pingSeq === prev.pingSeq && s.pingAgeMs < prev.pingAgeMs)))) return false;
    const t = s.torpedo;
    return t.active ? s.alive && s.shot > 0 && underway(t) : !t.x && !t.y && !t.vx && !t.vy;
  },
  validateEvent: (e, prev) => launch(e) && e.shot > (prev?.shot ?? 0) && underway(e),
};

// One More Hug: the perfect counter gives other cribs a spare star. Only
// retries reset the counters. No input times, identities or event replay.
const bedtime = shape({ run: count(99_999_999, 1), stars: count(20), perfect: count(20), hugging: flag });
const nursery = {
  max: 4,
  validate: (s, prev) => bedtime(s) && s.perfect <= s.stars && (!prev || s.run > prev.run ||
    s.run === prev.run && s.stars >= prev.stars && s.perfect >= prev.perfect &&
      s.perfect - prev.perfect <= s.stars - prev.stars),
};

// Chalk Walk: one walk per seat. The latest paver and short swatch survive
// coalescing. Recolouring changes the swatch but earns no extra bricks.
const pavement = {
  max: 8,
  validate(s, prev) {
    if (!exact(s, 'bricks', 'streak', 'stroke', 'tile', 'ink') ||
        !integer(s.stroke, prev?.stroke ?? 0, 99_999_999) || !integer(s.bricks, prev?.bricks ?? 0, s.stroke) ||
        !integer(s.streak, 0, s.bricks) || !integer(s.tile, -500, s.bricks + 500) ||
        typeof s.ink !== 'string' || s.ink.length !== Math.min(s.stroke, 12) || !/^[0-5]*$/.test(s.ink)) return false;
    return !prev || (s.stroke === prev.stroke ? s.bricks === prev.bricks && s.tile === prev.tile &&
      s.ink === prev.ink && s.streak <= prev.streak : s.bricks - prev.bricks <= s.stroke - prev.stroke);
  },
};

// Chalk Walk v2. The 200-character strip starts 20 five-paver rows behind
// front. Each mark is one of six colours × nine brush origins, '.' is bare.
// Never take the strip or the scroll position from a client. Match the codec
// in games/chalk-walk/js/walk.js (the two trees are packaged separately).
const pigments = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz01';
const sharedPavement = {
  max: 8,
  validate(s, prev) {
    const ack = prev?.n ?? 0;
    return exact(s, 'n', 'base', 'p', 'tip', 'bricks', 'ink') &&
      integer(s.base, -100, 999_999_999) && Array.isArray(s.p) && s.p.length <= 24 &&
      integer(s.n, ack, Math.min(99_999_999, ack + s.p.length)) && s.n >= s.p.length &&
      s.p.every(v => integer(v, 0, 199 * 64 + 53) && v % 64 < pigments.length) &&
      (s.tip === null || (Array.isArray(s.tip) && s.tip.length === 3 && integer(s.tip[0], 0, 352) &&
        integer(s.tip[1], -13_000_000_000, 1280) && integer(s.tip[2], 0, 11))) &&
      integer(s.bricks, prev?.bricks ?? 0, 99_999_999) && typeof s.ink === 'string' && /^[0-5]{0,12}$/.test(s.ink);
  },
  shared: {
    initial: () => ({ front: 0, paint: '.'.repeat(200) }),
    reduce(board, s, prev) {
      // A newer latest-only packet can repeat an unacknowledged prefix. Do
      // not replay it over a neighbour's subsequent stroke on the same tile.
      const count = s.n - (prev?.n ?? 0);
      if (!count) return board;
      let { front, paint } = board;
      const strip = paint.split('');
      for (let i = s.p.length - count; i < s.p.length; i++) {
        const word = s.p[i], index = s.base + (word >> 6) - front * 5 + 100;
        if (index >= 0 && index < strip.length) strip[index] = pigments[word % 64];
      }
      paint = strip.join('');
      while (!paint.slice(100, 105).includes('.')) {
        front++;
        paint = paint.slice(5) + '.....';
      }
      return { front, paint };
    },
  },
};

// Chalk Walk v3. Clients submit brush contacts, never ownership, clocks,
// scores or loot. Two extra pigments give all eight seats distinct chalk.
const powders = pigments + '23456789!$%&()*+,-';
const street = { width: 5, rows: 5, goal: 3, origin: 100, wardMs: 3200, blessedStrokes: 3,
  pigeonIntervalMs: 12000, peckDelayMs: 3000, logEntries: 6 };
const signatures = [0, 4, 2, 3, 5, 1, 6, 7];
const owner = mark => Math.floor(powders.indexOf(mark) / 9); // bare = -1
const offset = (b, id) => street.origin + id - b.front * street.width;
function scroll(b, rows) {
  const n = rows * street.width;
  b.front += rows;
  b.paint = b.paint.slice(n) + '.'.repeat(n);
}
function walkOn(b) {
  while (!b.paint.slice(street.origin, street.origin + street.width).includes('.')) scroll(b, 1);
}
function news(m, type, fields) {
  // A swipe through one enemy line is one message, not five identical ones.
  const last = m.log.at(-1);
  if (type === 'cut' && last?.type === type && last.line === fields.line &&
      last.colour === fields.colour && last.victim === fields.victim) m.log.pop();
  m.log.push({ seq: ++m.seq, type, ...fields });
  if (m.log.length > street.logEntries) m.log.shift();
}
function scatter(b) {
  const m = b.match;
  // Always leave a plain three-line route. Risk a detour uphill for loot.
  m.engraving = (b.front + 3) * street.width + 1;
  m.mystery = (b.front + 4) * street.width + 3;
}
function guarded(m, id, colour) {
  return m.ward?.colour === colour && m.ward.row === Math.floor(id / street.width);
}
function pigeonAway(m, now) {
  m.pigeon = null;
  m.visitAt = now + street.pigeonIntervalMs;
}
function streetClock(b, now) {
  const m = b.match;
  if (!m) return false;
  let changed = false;
  if (m.ward && now >= m.ward.until) {
    news(m, 'fade', { colour: m.ward.colour });
    m.ward = null;
    changed = true;
  }
  if (m.pigeon && now >= m.pigeon.at) {
    const { id } = m.pigeon, i = offset(b, id), colour = owner(b.paint[i]);
    if (colour >= 0 && !guarded(m, id, colour)) {
      b.paint = b.paint.slice(0, i) + '.' + b.paint.slice(i + 1);
      news(m, 'peck', { colour, id });
    }
    pigeonAway(m, now);
    changed = true;
  } else if (!m.pigeon && now >= m.visitAt) {
    // No invisible or catch-up strikes after an idle period or a slow tick.
    for (let j = 0; j < street.rows * street.width; j++) {
      const id = b.front * street.width + j, colour = owner(b.paint[street.origin + j]);
      if (colour < 0 || guarded(m, id, colour)) continue;
      m.pigeon = { id, at: now + street.peckDelayMs };
      news(m, 'pigeon', { colour, id });
      changed = true;
      break;
    }
  }
  return changed;
}
function streetPresence(b, seats, now) {
  const active = seats.filter(s => s.online).length >= 2;
  // Reserve colours and scores through transport grace. On actual release,
  // don't let a new owner inherit their predecessor's unfinished attack.
  for (const p of b.players) {
    if (!active || !b.match || seats.some(s => s.seatId === p.seatId)) continue;
    const i = street.origin;
    b.paint = b.paint.slice(0, i) + [...b.paint.slice(i)].map(c => owner(c) === p.colour ? '.' : c).join('');
    if (b.match.ward?.colour === p.colour) b.match.ward = null;
    const bird = b.match.pigeon;
    if (bird && b.paint[offset(b, bird.id)] === '.') pigeonAway(b.match, now);
  }
  b.players = b.players.filter(p => seats.some(s => s.seatId === p.seatId));
  for (const { seatId } of seats) if (!b.players.some(p => p.seatId === seatId)) {
    const colour = signatures.find(c => !b.players.some(p => p.colour === c));
    b.players.push({ seatId, colour, score: 0, blessed: 0 });
  }
  if (active === !!b.match) return;
  b.epoch++; // never reinterpret queued solo edits as competitive attacks or vice versa
  for (const p of b.players) p.blessed = 0;
  if (!active) {
    b.match = null;
    walkOn(b);
    return;
  }
  // Bank finished artwork, but nobody can pre-paint the arena in solo.
  b.paint = b.paint.slice(0, street.origin) + '.'.repeat(street.origin);
  b.match = { seq: 0, log: [], finds: 0, ward: null };
  scatter(b);
  pigeonAway(b.match, now);
  news(b.match, 'start');
}
function contest(b, player, id, groove, now) {
  const m = b.match, { colour } = player, { width, rows, origin, goal } = street;
  const row = Math.floor(id / width), line = row - b.front + 1;
  if (line < 1 || line > rows) return;
  const first = row * width, strip = [...b.paint];
  let victim = -1, hit;
  function dab(at, rub = 4) {
    const i = offset(b, at), old = owner(strip[i]);
    if (old !== colour && guarded(m, at, old)) return false;
    if (old >= 0 && old !== colour && victim < 0) { victim = old; hit = at; }
    strip[i] = powders[colour * 9 + rub];
    if (at === m.pigeon?.id) {
      news(m, 'shoo', { colour, id: at });
      pigeonAway(m, now);
    }
    return true;
  }
  if (!dab(id, groove)) return;
  if (player.blessed) {
    player.blessed--;
    dab(first + (id + 1) % width);
  }
  if (id === m.engraving) {
    m.engraving = null;
    m.ward = { row, colour, until: now + street.wardMs };
    news(m, 'ward', { colour, line, id });
  } else if (id === m.mystery) {
    m.mystery = null;
    // A two-item bag, one draw per frontier. No client-supplied roll.
    if (m.finds++ % 2) {
      player.blessed = street.blessedStrokes;
      news(m, 'bless', { colour, id });
    } else {
      for (let j = 0; j < width; j++) dab(first + j);
      news(m, 'bucket', { colour, line, id });
    }
  }
  if (victim >= 0) news(m, 'cut', { colour, victim, line, id: hit });
  b.paint = strip.join('');
  // Judge the actual strip after each contact, not a cached count of rows
  // ever completed. A single mismatched brick resets the contiguous run.
  let run = 0;
  for (let r = 0; r < rows; r++) {
    const i = origin + r * width;
    run = strip.slice(i, i + width).every(c => owner(c) === colour) ? run + 1 : 0;
    if (run !== goal) continue;
    player.score++;
    b.players.sort((a, b) => b.score - a.score || a.seatId - b.seatId);
    scroll(b, r + 1); // consume the whole triple, including any bypassed lower rows
    news(m, 'push', { colour, front: b.front });
    if (m.ward?.row < b.front) m.ward = null;
    if (m.pigeon?.id < b.front * width) pigeonAway(m, now);
    scatter(b);
    break;
  }
}
const competitivePavement = {
  max: signatures.length,
  validate(s, prev) {
    if (!exact(s, 'epoch', 'n', 'base', 'p', 'tip') || !integer(s.epoch, 0)) return false;
    const ack = prev?.epoch === s.epoch ? prev.n : 0;
    return integer(s.base, -100, 999_999_999) && Array.isArray(s.p) && s.p.length <= 24 &&
      integer(s.n, Math.max(ack, s.p.length), Math.min(99_999_999, ack + s.p.length)) &&
      s.p.every(v => integer(v, 0, 199 * 128 + 71) && v % 128 < powders.length) &&
      (s.tip === null || (Array.isArray(s.tip) && s.tip.length === 3 && integer(s.tip[0], 0, 352) &&
        integer(s.tip[1], -13_000_000_000, 1280) && integer(s.tip[2], 0, 15)));
  },
  shared: {
    initial: () => ({ ...sharedPavement.shared.initial(), epoch: 0, players: [], match: null }),
    presence: streetPresence, tick: streetClock,
    reduce(b, s, prev, { seatId, now, published = prev } = {}) {
      if (s.epoch !== b.epoch) return null;
      const count = s.n - (prev?.epoch === s.epoch ? prev.n : 0);
      const player = b.players.find(p => p.seatId === seatId);
      // Five contacts per published view, not per packet. Even a burst of
      // packets cannot build a triple before rivals see a single brick.
      const seen = published?.epoch === s.epoch ? published.n : 0;
      if (b.match && (!player || s.n - seen > street.width)) return null;
      for (const word of s.p.slice(s.p.length - count)) {
        const id = s.base + (word >> 7), i = offset(b, id);
        if (b.match) contest(b, player, id, word % 128 % 9, now);
        else if (i >= 0 && i < b.paint.length) b.paint = b.paint.slice(0, i) + powders[word % 128] + b.paint.slice(i + 1);
      }
      if (!b.match && count) walkOn(b);
      return b;
    },
  },
};

// Paw Pop Sudoku. The public room seed is NOT a puzzle seed. Draw the
// private problem and independent permutations only when play actually starts.
const pawSeed = () => randomInt(2 ** 32);
const pawBattle = {
  min: 2, max: 8, durationMs: paw.roundLimitMs, validate: validCommand,
  match: {
    initial: ids => battle(ids, pawSeed(), ids.map(pawSeed)),
    act, view, forfeit, finished: b => b.winner !== null,
  },
};

// Sunset Keys: absolute cm, milliradians, speed, ride and pose bits. The hub
// derives every pickup and job from its seed; no client wallet or world edits.
const coast = {
  max: 6,
  validate(s, prev) {
    return exact(s, 'x', 'z', 'y', 'a', 's', 'v', 'f', 'n', 'q') &&
      integer(s.x, -1e14, 1e14) && integer(s.z, -1e14, 1e14) && integer(s.y, 0, 800) &&
      integer(s.a, -3142, 3142) && integer(s.s, 0, 4000) && integer(s.v, 0, 4) && integer(s.f, 0, 31) &&
      Array.isArray(s.q) && s.q.length <= 3 && integer(s.n, Math.max(prev?.n ?? 0, s.q.length), (prev?.n ?? 0) + s.q.length) &&
      s.q.every(q => Array.isArray(q) && q.length === 3 && integer(q[0], -5, 23) &&
        integer(q[1], -2e8, 2e8) && integer(q[2], -2e8, 2e8) && (q[0] >= 0 || (!q[1] && !q[2])));
  },
  shared: { initial: keys.initial, presence: keys.presence, reduce: keys.reduce, tick: keys.tick },
};

// Public namespaces are opt-in. Keep old save decoders when adding schemas.
export const registry = new Map([
  ['bloodcraft', {
    liveModes: { 'vale-v2': bloodcraftRealm() },
    // 3600 minus whole seconds to fell Valdris; faster kills rank higher.
    boards: { 'valdris-v1': board(count(3590, 1)) },
    slots: { auto: { 2: validRoster, 1: data => {
      const keys = ['cls', 'lv', 'xp', 'gold', 'essence', 'hp', 'quest', 'qn', 'kills', 'harvests', 'boss', 'gear', 'infuse', 'x', 'z'];
      return exact(data, ...keys) && integer(data.cls, 0, 3) && integer(data.lv, 1, 10) &&
        integer(data.xp, 0, 20_000) && integer(data.gold, 0, 50_000) && integer(data.essence, 0, 12) &&
        integer(data.hp, 1, 218) && integer(data.quest, 0, 5) && integer(data.qn, 0, 12) &&
        integer(data.kills, 0, 100_000) && integer(data.harvests, 0, 100_000) && integer(data.boss, 0, 999) &&
        integer(data.infuse, 0, 1) && integer(data.x, -8000, 8000) && integer(data.z, -8000, 8000) &&
        Array.isArray(data.gear) && data.gear.length === 2 && data.gear.every(id => integer(id, 0, 7));
    } } },
  }],
  ['rts-revival', rtsRevival()],
  ['fire-season', fireSeason(exact, integer)],
  ['raccoon-sudoku', { modes: {
    'battle-v1': pawBattle,
    'quick-v1': { ...pawBattle, matchmaking: { waitMs: paw.searchMs, gatherMs: paw.gatherMs } },
  } }],
  ['grand-theft-raccoon', { liveModes: { 'keys-v1': coast } }],
  ['monkey-island', coveRoom(exact, integer)],
  ['medieval-battlebit', medievalBattlebit(exact, integer)],
  ['afterburner', afterburner(exact, integer)],
  ['forever-war', foreverWar(exact, integer)],
  ['xwing', xwing(exact, integer)],
  ['feed', feed(exact, integer)],
  ['electric-sheep', electricSheep(exact, integer)],
  ['snow-crash', snowCrash(exact, integer)],
  ['hyperion', hyperion(exact, integer)],
  ['spaceballs', spaceballs(exact, integer)],
  ['red-rising', redRising(exact, integer)],
  ['left-hand-of-darkness', leftHandOfDarkness(exact, integer)],
  ['antimemetics', antimemetics(exact, integer)],
  ['three-body-problem', threeBodyProblem(exact, integer)],
  ['rendezvous-with-rama', rendezvousWithRama(exact, integer)],
  ['templeos', templeos(exact, integer)],
  ['enders-game', endersGame(exact, integer)],
  ['wrinkle-in-time', wrinkleInTime(exact, integer)],
  ['live-free-or-die', liveFreeOrDie(exact, integer)],
  ['blindsight', blindsight(exact, integer)],
  ['tomb-of-annihilation', tombOfAnnihilation(exact, integer)],
  ['hitchhikers-guide', hitchhikersGuide(exact, integer)],
  ['neuromancer', neuromancer(exact, integer)],
  ['recursion', recursion(exact, integer)],
  ['hammers-slammers', hammersSlammers(exact, integer)],
  ['integral-trees', integralTrees(exact, integer)],
  ['ready-player-one', readyPlayerOne(exact, integer)],
  ['howling-dark', howlingDark(exact, integer)],
  ['player-of-games', playerOfGames(exact, integer)],
  ['slaughterhouse-five', slaughterhouseFive(exact, integer)],
  ['eisenhorn', eisenhorn()],
  ['anathem', anathem(exact, integer)],
  ['azad', azad()],
  ['children-of-men', childrenOfMen(exact, integer)],
  ['dark-city', darkCity(exact)],
  ['children-of-time', childrenOfTime(exact, integer)],
  ['diaspora', diaspora(exact, integer)],
  ['the-matrix', theMatrix(exact, integer)],
  ['jumper', jumper(exact, integer)],
  ['service-model', serviceModel(exact, integer)],
  ['time-enough-for-love', timeEnoughForLove(exact, integer)],
  ['house-of-leaves', houseOfLeaves(exact, integer)],
  ['the-martian', theMartian(exact, integer)],
  ['electric-sheep-fps', electricSheepFps(exact, integer)],
  ['adolescence-of-p1', adolescenceOfP1(exact, integer)],
  ['cryptonomicon', cryptonomicon(exact, integer)],
  ['shrek-the-third', shrekTheThird(exact, integer)],
  ['just-send-it', justSendIt(exact, integer)],
  ['dungeon-crawler-carl', dungeonCrawlerCarl(exact, integer)],
  ['chrono-fantasy', chronoFantasy(exact, integer)],
  ['ai-showdown', aiShowdown(exact, integer)],
  ['violin-hero', violinHero(exact, integer)],
  ['ghost-driver', ghostDriver(exact, integer)],
  ['flickerbeams', flickerbeams(exact, integer)],
  ['foundation', foundation(exact, integer)],
  ['bending-sim', bendingSim(exact, integer)],
  ['inception', inception(exact, integer)],
  ['skate-1997', skate1997(exact, integer)],
  ['overcooked-duo', overcookedDuo(exact, integer)],
  ['orc-gladiators', orcGladiators(exact, integer)],
  ['html-fishgame', htmlFishgame(exact, integer)],
  ['lantern-pop', { liveModes: { 'river-v1': lanternRoom(exact, integer) } }],
  // launch-v1: 100000 minus seconds of play to the first launch.
  ['rocket-factory', { liveModes: { 'yard-v1': rocketRoom() }, ...game({ 'launch-v1': board(count(99_940, 1)) }, rocketSave) }],
  ['asi-factory', asiFactory(exact, integer)],
  ['hands-on', { liveModes: { 'table-v1': handsOnRoom(exact, integer) }, boards: { 'evening-v1': board(count(99_999)) } }],
  ['music-tycoon', musicScene(exact, integer)],
  ['time-pilot', timePilot()],
  ['ask-the-ai', askTheAi(exact, integer)],
  ['oauth2', oauth2(exact, integer)],
  ['cockroach-sim', cockroachSim()],
  ['trench-dawn', trenchDawn(exact, integer)],
  ['swoopy', swoopyRules()],
  ['barking-bestie', barkingBestie(exact)],
  ['chess-dota', chessDota()],
  ['freeflow', freeflow(exact, integer)],
  ['golem-duel', golemDuel()],
  ['enterprise-hell', enterpriseHell(exact, integer)],
  ['india-traffic', indiaTraffic],
  ['you-are-the-pet', youAreThePet(exact, integer)],
  ['stem-action', stemAction()],
  ['bunker-crawl', bunkerCrawlRules()],
  ['atomic-bomberman', {
    liveModes: { 'arena-v2': liveArena, 'arena-v1': bomberArena },
    modes: {
      'party-v2': partyRoom,
      'party-v1': { min: 2, max: 8, durationMs: 600_000, validate: (s, prev) => bomberArena.validate(s, prev) },
    },
  }],
  ['life-of-zeus', lifeOfZeus(exact, integer)],
  ['one-more-hug', { liveModes: { 'nursery-v1': nursery } }],
  ['tax-advisor', {
    liveModes: { 'firm-v1': firmRoom },
    ...game({ 'season-v1': board(count(2_000_000, 5, 5)) }, d => exact(d, 'best', 'streak', 'wins', 'stars', 'known') &&
      integer(d.best, 0, 2_000_000) && integer(d.streak, 0, 999) && integer(d.wins, 0, 99_999) &&
      typeof d.stars === 'string' && /^[0-3]{5}$/.test(d.stars) &&
      typeof d.known === 'string' && /^[0-9a-f]{32}$/.test(d.known)),
  }],
  ['arch-600', {
    liveModes: { 'crossing-v1': arch, 'crossing-v2': crossing, 'crossing-v3': crossingV3 },
    boards: {
      'bars-v1': board(count(600, 1)), 'time-v1': archTime,
      'bars-v2': board(count(600, 1)), 'time-v2': archTime,
      'bars-v3': board(count(600, 1)), 'time-v3': archTime,
    },
  }],
  ['bunyip', game({ 'score-v1': board(points) }, shape({ score: points, depth: count(1_000) }))],
  ['chalk-walk', { liveModes: { 'pavement-v1': pavement, 'pavement-v2': sharedPavement, 'pavement-v3': competitivePavement } }],
  ['decks-please', game({
    ...Object.fromEntries([51, 52, 53, 54, 55].map(week => [`week-${week}-v1`, board(count(20_000, 0, 250))])),
    'streak-v1': board(count(999_999)),
  }, d => exact(d, 'unlocked', 'completed', 'bestCarry', 'bestStreak', 'reviewed', 'wired', 'citations') &&
    integer(d.unlocked, 51, 55) && flag(d.completed) && (!d.completed || d.unlocked === 55) &&
    count(20_000, 0, 250)(d.bestCarry) && integer(d.bestStreak, 0, 999_999) && integer(d.reviewed, 0, 1e9) &&
    integer(d.wired, 0, d.reviewed) && integer(d.citations, 0, d.reviewed))],
  ['doof-screen', game({ 'hype-v1': board(count(150_000)), 'streak-v1': board(count(30)) },
    shape({ best: count(150_000), streak: count(30), credits: count(1_000_000),
      upgrades: shape({ pole: level3, panels: level3, tape: level3, bank: level3 }) }))],
  ['event-horizon-golf', {
    liveModes: { 'open-v1': openCourse() },
    modes: { 'club-v1': privateMatch() },
    ...game({ 'tour-v1': board(count(17_100)) }, d => exact(d, 'holes', 'tour', 'low', 'rounds', 'aces') &&
      Array.isArray(d.holes) && d.holes.length === 9 && d.holes.every(n => integer(n, 0, 9)) &&
      integer(d.tour, 0, 17_100) && (d.low === 0 || integer(d.low, 9, 81)) &&
      integer(d.rounds, 0, 1_000_000) && integer(d.aces, 0, 1_000_000)),
  }],
  ['coal-mine', coalGame(exact, integer)],
  ['earth', { liveModes: { 'survey-v1': earthRoom }, ...game({ 'descent-v1': board(count(5000)) }, earthSave) }],
  ['esky', game({ 'score-v1': board(yard) }, shape({ score: yard, wave: count(200, 1) }))],
  ['frog-crossing', {
    liveModes: { 'rally-v2': rallyRoom() },
    boards: { 'rally-v2': rallyScore },
    // auto/1 is the first edition's best score; the client reads it and starts fresh.
    slots: { auto: { 1: shape({ best: points }), 2: rallySave } },
  }],
  ['nd-journey', ndJourney(exact, integer)],
  ['farty-bird', {
    liveModes: { 'flock-v1': flockRoom() },
    ...game({ 'score-v1': board(count(9_999_999)), 'battle-v1': board(count(200_000)) },
      shape({ best: count(9_999_999), bestGates: count(100_000), battle: count(200_000), runs: count(10_000_000),
        gates: count(100_000_000), gassed: count(100_000_000), smashed: count(100_000_000), wins: count(10_000_000) })),
  }],
  ['grind-the-rail', game({ 'starter-v1': board(count(120)), 'built-v1': board(count(15_480)) },
    d => rail(d) && d.best <= d.extensions.reduce((ft, id) => ft + lengths[id], 120))],
  ['hydroplane', game({ 'distance-v1': board(metres), 'score-v1': board(points), 'crossings-v1': board(count(11)) },
    shape({ stage: count(100_000, 1), cash: count(1_000_000_000), owned: n => integer(n, 5, 2047) && (n & 5) === 5,
      engine: count(5), nitro: count(5), aero: count(5), distance: metres, score: points, crossings: count(11) }))],
  ['maker-drift', {
    // WALL in maker-drift/js/desert.js, in dm. Never mix pilots with
    // cached clients that still see the old Shield Wall and thumper sites.
    liveModes: { 'erg-v2': erg(5120), 'erg-v1': erg(2150) },
    ...game({ 'score-v1': board(count(999999)) }, shape({ score: count(999999), streak: count(999) })),
  }],
  ['million-jump', {
    liveModes: { 'basin-v1': basin },
    // 30,000 minus elapsed milliseconds; only clean dock landings rank.
    ...game({ 'clean-v1': board(count(23000, 10000)) }, d => exact(d, 'best', 'ms') &&
      integer(d.best, 0, 8) && (d.best === 8 ? integer(d.ms, 7000, 20000) : d.ms === 0)),
  }],
  ['ibis', game({ 'score-v1': board(haul) }, shape({ score: haul }))],
  ['roo', game({ 'kev-v1': punches, 'shazza-v1': punches, 'trev-v1': punches, 'gazza-v1': punches, 'rog-v1': punches },
    shape({ unlocked: count(5, 1) }))],
  ['skycat', game({ 'stock-v1': board(drop), 'open-v1': board(drop) }, skycat)],
  ['gapshift', { liveModes: { 'convoy-v1': convoy }, boards: { 'score-v1': board(endless) } }],
  ['ping-zero', {
    liveModes: { 'trench-v1': trench },
    ...game({ 'score-v1': board(trenchScore) }, shape({ best: trenchScore })),
  }],
  ['wingline', {
    liveModes: { 'gulf-v1': gulf },
    ...game({ 'score-v1': board(count(26840, 10, 10)) }, shape({ score: flightScore, streak: count(18) })),
  }],
  ['railwing', {
    liveModes: { 'strip-v1': strip },
    ...game({ 'score-v1': board(endless) }, shape({ best: endless, chain: count(1_000_000) })),
  }],
  ['megadrop', {
    liveModes: { 'ramp-v1': megaRamp },
    boards: Object.fromEntries([55, 65, 70, 85].flatMap(h => [
      [`drop-${h}-v1`, board(dropScore)], [`bowl-${h}-v1`, board(seriesScore)],
    ])),
  }],
  ['skyspine', {
    liveModes: { 'ridge-v1': ridge },
    boards: { 'distance-v1': board(endless), 'score-v2': board(endless),
      'time-v1': board(count(600_000)), 'score-v1': board(points) },
    slots: { auto: { 1: classicRide, 2: shape({ bestDistance: endless, bestScore: endless,
      runs: count(1_000_000), classic: d => d === null || classicRide(d) }) } },
  }],
  // Only the fixed 64-second demo. No filenames, URLs, media IDs or arbitrary track keys.
  ['surf', game({ 'demo-64-v1': board(groove) }, shape({ demo64: groove }))],
  ['thongs', game(Object.fromEntries(songs.map(id => [`${id}-v1`, board(song)])), setList)],
  ['toward-the-sky', game({ 'altitude-dm-v1': board(altitude) }, d => workshop(d) &&
    d.mytubeUploads <= d.flights && parts.every(key => d.ownedParts[key].includes(d.rocket[key])))],
  ['trash-panda', game({ 'night-1-v1': board(loot), 'night-2-v1': board(loot), 'night-3-v1': board(loot),
    'night-4-v1': board(loot), 'endless-night-v1': board(count(99_999, 5)) }, den)],
  ['ute', game({ 'metres-v1': board(metres) }, shape({ metres }))],
  ['sniper', {
    liveModes: { 'valley-v1': valley },
    ...game({ 'score-v1': board(points), 'longest-shot-v1': board(range), 'streak-v1': board(count(999)) },
      shape({ bestScore: points, longestShot: range, bestStreak: count(999), totalKills: count(1_000_000_000) })),
  }],
  ['rambo', {
    // Keep cached clients in separate worlds: they cannot render a saw or
    // respect a shield. Only v1 permits the original closed motion format.
    liveModes: { 'yard-v2': bloodYard, 'yard-v1': { ...bloodYard,
      validate: (s, prev) => bloodYard.validate(exact(s, ...fighter) ? { ...s, shield: 0, rev: false } : s, prev),
    } },
    modes: { 'deathmatch-v1': {
      min: 2, max: 4, durationMs: 180_000,
      // Centimetres, milliradians and decimetres (hit range). A hit is
      // sticky across snapshots: only a new sequence can change its payload.
      validate: (s, prev) => exact(s, 'x', 'z', 'yaw', 'w', 'hp', 'k', 'd', 's', 'f', 'p', 'ht', 'hd', 'hr', 'hs') &&
        integer(s.x, -2000, 2000) && integer(s.z, -1700, 1700) && integer(s.yaw, -3142, 3142) &&
        integer(s.w, 0, 2) && integer(s.hp, 0, 100) && integer(s.s, prev?.s ?? 0, 9_999_999) &&
        ['k', 'd', 'f', 'p', 'hs'].every(key => integer(s[key], prev?.[key] ?? 0, 99_999)) &&
        integer(s.hd, 0, 100) && integer(s.hr, 0, 600) && typeof s.ht === 'string' &&
        (s.hs === 0 ? s.ht === '' && !s.hd && !s.hr : /^[a-f0-9]{32}$/.test(s.ht) && s.hd > 0) &&
        (s.hs !== prev?.hs || (s.ht === prev.ht && s.hd === prev.hd && s.hr === prev.hr)),
    } },
    ...game({ 'streak-v1': board(count(999)), 'score-v1': board(count(9_999_999)) },
      shape({ bestStreak: count(999), bestScore: count(9_999_999), totalKills: count(1_000_000_000),
        totalGibs: count(1_000_000_000), pvpKills: count(1_000_000_000), weapon: count(2) })),
  }],
  ['realtime-demo', {
    modes: {
      'dash-v1': {
        min: 2, max: 4, durationMs: 10_000,
        validate: (state, previous) => exact(state, 'steps') && integer(state.steps, previous?.steps ?? 0, 100),
      },
    },
    boards: {
      'steps-v1': ({ score, stats }) => integer(score, 0, 100) && exact(stats, 'left', 'right') &&
        integer(stats.left, 0) && integer(stats.right, 0) && stats.left + stats.right === score &&
        Math.abs(stats.left - stats.right) <= 1,
    },
    slots: {
      auto: { 1: data => exact(data, 'highestUnlocked') && integer(data.highestUnlocked, 1, 5) },
    },
  }],
]);
