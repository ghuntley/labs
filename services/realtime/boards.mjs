import { DAY, check, hash, lookup, name } from './protocol.mjs';
import { exact, integer } from './registry.mjs';
import { transaction } from './db.mjs';

const periods = ['all-time', 'daily', 'weekly'];
export function selection(ctx, board, period = 'all-time', limit = 10) {
  lookup(ctx.rules.boards, board);
  check(periods.includes(period) && integer(limit, 1, 25));
  return { game: ctx.game, board, period, limit };
}

export function bucket(period, ms) {
  if (period === 'all-time') return { bucket: 'all', endsAt: null };
  const week = period === 'weekly';
  let start = Math.floor(ms / DAY) * DAY;
  if (week) start -= ((new Date(start).getUTCDay() + 6) % 7) * DAY;
  return { bucket: new Date(start).toISOString().slice(0, 10), endsAt: start + (week ? 7 : 1) * DAY };
}

// Rank the whole bucket once per changed group, not once per subscriber.
export function views(db, ms, { game, board, period }, ids) {
  const range = bucket(period, ms);
  const ranked = db.prepare(`WITH ranked AS (
    SELECT playerId,score,achievedAt,row_number() OVER (ORDER BY score DESC,achievedAt,playerId) AS rank
    FROM best WHERE game=? AND board=? AND period=? AND bucket=?
  ) SELECT * FROM ranked WHERE rank<=25 OR playerId IN (${ids.map(() => '?')}) ORDER BY rank`)
    .all(game, board, period, range.bucket, ...ids).map(row => ({ ...row, name: name(row.playerId) }));
  return (playerId, limit) => ({ board, period, ...range, rows: ranked.slice(0, limit),
    me: ranked.find(row => row.playerId === playerId) ?? null });
}

export function submit(ctx, board, body) {
  const { game, db, playerId, take, ip } = ctx;
  const validate = lookup(ctx.rules.boards, board);
  take(`score:${game}:${playerId}`, 8);
  take(`score-ip:${ip}`, 30);
  check(exact(body, 'runId', 'score', 'stats'));
  const { runId, score } = body;
  check(typeof runId === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/.test(runId) && validate(body));
  const digest = hash(JSON.stringify(body, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value));
  const key = [game, board, playerId, runId];
  ctx.write();
  let changes = [];
  const result = transaction(db, () => {
    const acceptedAt = ctx.now();
    const receipt = db.prepare(`SELECT digest,reply FROM receipts WHERE game=? AND board=? AND playerId=? AND runId=? AND expiresAt>?`)
      .get(...key, acceptedAt);
    if (receipt) {
      check(receipt.digest === digest, 409, 'run_conflict');
      return JSON.parse(receipt.reply);
    }
    const upsert = db.prepare(`INSERT INTO best VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT DO UPDATE SET score=excluded.score, achievedAt=excluded.achievedAt WHERE excluded.score>best.score`);
    changes = periods.filter(period => {
      const range = bucket(period, acceptedAt);
      return upsert.run(game, board, period, range.bucket, playerId, score, acceptedAt, range.endsAt).changes;
    });
    const reply = { runId, acceptedAt, improved: changes };
    db.prepare('INSERT OR REPLACE INTO receipts VALUES(?,?,?,?,?,?,?)').run(...key, digest, JSON.stringify(reply), acceptedAt + DAY);
    return reply;
  });
  ctx.hub.changed(game, board, changes);
  return result;
}
