// Azad referee. The hub keeps the true board and sends each seat only what it
// may see. Guests send numbered, bounded orders and say where they stand.
import { randomInt } from 'node:crypto';
import { Table, CLOCK } from '../../games/azad/core/referee.js';
import { QUICK, ROOM, HALL, validPacket, validPresence, validEmote } from '../../games/azad/core/wire.js';
import { validRecord, validScore } from '../../games/azad/core/record.js';

const MAX_TABLES = 8;
const live = new Set();
function busy(now) {
  for (const m of live) if (m.done || now - m.touched > 120_000) live.delete(m);
  return live.size >= MAX_TABLES;
}
const fail = m => { m.down = true; m.done = true; m.table = null; live.delete(m); };

export function openTable(ids) { return { ids, table: null, done: false, down: false, gone: new Set(), touched: 0 }; }

export function act(m, id, pkt, now) {
  const i = m.ids.indexOf(id);
  if (i < 0 || m.done) return;
  try {
    m.touched = now;
    if (!m.table) {
      if (busy(now)) return fail(m);
      m.table = new Table(m.ids, { seed: randomInt(2 ** 31), hidden: randomInt(2 ** 31), now });
      live.add(m);
      for (const g of m.gone) m.table.drop(g, now);
    }
    m.table.input(i, pkt, now);
    if (m.table.done) { m.done = true; live.delete(m); }
  } catch { fail(m); }
}
export function view(m, id) {
  const i = m.ids.indexOf(id);
  if (i < 0) return null;
  if (m.down) return { me: i, ids: m.ids, down: 1 };
  if (!m.table) return { me: i, ids: m.ids, ack: 0, err: '', wait: CLOCK.pickMs };
  try { return { ids: m.ids, ...m.table.view(i, m.touched) }; } catch { fail(m); return { me: i, ids: m.ids, down: 1 }; }
}
export function forfeit(m, id) {
  const i = m.ids.indexOf(id);
  if (i < 0 || m.done) return;
  m.gone.add(i);
  try {
    if (m.table) { m.table.drop(i, m.touched); if (m.table.done) { m.done = true; live.delete(m); } }
    else if (m.ids.length - m.gone.size < 1 || m.ids.length === 2) m.done = true;
  } catch { fail(m); }
}

const table = { min: 2, max: 4, durationMs: CLOCK.maxMs + 60_000, validate: s => validPacket(s), match: { initial: openTable, act, view, forfeit, finished: m => m.done } };

export function azad() {
  return {
    modes: { [ROOM]: table, [QUICK]: { ...table, max: 2, matchmaking: { waitMs: 20000, gatherMs: 800 } } },
    liveModes: { [HALL]: { max: 8, validate: s => validPresence(s), validateEvent: validEmote } },
    boards: { 'azad-v1': validScore },
    slots: { auto: { 1: validRecord } },
  };
}
