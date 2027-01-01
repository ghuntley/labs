// Floor plan of Mammoth Tower. Floor 0 is the basement.
import { DEPTS } from './content.js';

export const W = 2000;
export const FH = 270; // floor pitch
export const FLOORS = 7;
export const EXEC = 6, LOBBY = 1, BASE = 0;
export const STAIRS_X = 95, LIFT_X = 900;
export const MIN_X = 60, MAX_X = 1950;

export const floorY = f => (FLOORS - 1 - f) * FH; // top of the floor band
export const FLOOR_NAMES = ['B1', 'G', '2', '3', '4', '5', '6'];
export const floorLabel = f => (f === 0 ? 'Basement' : f === 1 ? 'Ground floor' : f === EXEC ? 'Floor 6' : `Floor ${f}`);

// x positions shared by department floors
export const SPOT = { coffee: 235, desks: [350, 480, 610, 740], room: 1185, roomL: 1010, roomR: 1360, boss: 1500, bossL: 1380, bossR: 1620, steward: 1690, silo: 1830 };

export const floorDept = f => DEPTS.findIndex(d => d.floor === f);
export const floorTitle = f => (f === LOBBY ? 'Lobby' : f === EXEC ? 'Executive Suite' : DEPTS[floorDept(f)].name);

// Fixed things the player can use.
export function stations() {
  const s = [];
  const add = (id, kind, f, x, label, extra = {}) => s.push({ id, kind, f, x, label, ...extra });
  DEPTS.forEach((d, i) => {
    add(`coffee${d.floor}`, 'coffee', d.floor, SPOT.coffee, 'Coffee machine');
    add(`room${d.floor}`, 'room', d.floor, SPOT.room, `Room “${d.room}”`, { dept: i });
    add(`silo${i}`, 'silo', d.floor, SPOT.silo, d.silo, { dept: i });
  });
  add('door', 'door', LOBBY, 250, 'Revolving door');
  add('reception', 'reception', LOBBY, 470, 'Reception');
  add('kiosk', 'kiosk', LOBBY, 700, 'Wiki kiosk');
  add('cafe', 'cafe', LOBBY, 1130, 'Cafeteria');
  add('room1', 'room', LOBBY, 1420, 'Town Hall stage');
  add('archive', 'archive', LOBBY, 1800, 'The Archive');
  add('coffee6', 'coffee', EXEC, SPOT.coffee, 'Espresso sommelier');
  add('room6', 'room', EXEC, SPOT.room, 'The Boardroom');
  add('ceo', 'ceo', EXEC, 1800, 'Corner office');
  return s;
}
export const STATIONS = stations();
export const STATION = Object.fromEntries(STATIONS.map(s => [s.id, s]));
export const roomAt = f => STATION[`room${f}`];

// Seats inside a meeting room.
const SEATS = [2, 0, 3, 1, 4];
export const seatX = (f, i) => (f === LOBBY ? 1010 + ((i * 7) % 23) * 23 : SPOT.roomL + 52 + SEATS[i % 5] * 52);
export const cafeX = i => 1010 + ((i * 67) % 250);

// Choose how to travel between floors.
export function route(from, to, liftOk = true) {
  if (from.f === to.f) return null;
  const n = Math.abs(from.f - to.f);
  const viaStairs = Math.abs(from.x - STAIRS_X) + Math.abs(to.x - STAIRS_X) + n * 260;
  const viaLift = Math.abs(from.x - LIFT_X) + Math.abs(to.x - LIFT_X) + 160 + n * 75;
  return !liftOk || viaStairs < viaLift ? { x: STAIRS_X, kind: 'stairs' } : { x: LIFT_X, kind: 'lift' };
}
