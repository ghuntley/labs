import { DAY, check, hash, name, random } from './protocol.mjs';
import { exact } from './registry.mjs';
import { transaction } from './db.mjs';

const year = 365 * DAY;
const cookieName = ({ local, game }) => `${local ? 'test' : '__Secure'}-labs-${game}`;

export function authenticate(ctx, req) {
  const key = `${cookieName(ctx)}=`;
  const token = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(key))?.slice(key.length);
  if (!/^[a-f0-9]{64}$/.test(token)) return;
  const tokenHash = hash(token);
  const row = ctx.db.prepare('SELECT playerId,expiresAt FROM sessions WHERE game=? AND tokenHash=? AND expiresAt>?')
    .get(ctx.game, tokenHash, ctx.now());
  if (row) Object.assign(ctx, row, { token, tokenHash });
}

function issue(ctx, playerId, token = random(32)) {
  const expiresAt = ctx.now() + year;
  ctx.db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?,?,?)').run(ctx.game, hash(token), playerId, expiresAt);
  ctx.cookie = `${cookieName(ctx)}=${token}; Path=/realtime/v1/games/${ctx.game}/; ${ctx.local ? '' : 'Secure; '}HttpOnly; SameSite=Strict; Max-Age=${year / 1000}`;
  return { playerId, name: name(playerId), expiresAt };
}

export function bootstrap(ctx, body) {
  check(exact(body));
  const { playerId, expiresAt, ip, take, now } = ctx;
  if (playerId && expiresAt > now() + year - DAY) return { playerId, name: name(playerId), expiresAt };
  if (!playerId) take(`guest:${ip}`, 10);
  ctx.write();
  return issue(ctx, playerId ?? random(), ctx.token);
}

export function codeRoute(ctx, kind, claim, body) {
  const { game, db, playerId, tokenHash, take, now, hub } = ctx;
  if (!claim) {
    check(exact(body));
    take(`issue:${game}:${playerId}`, 3);
    ctx.write();
    const code = random();
    const expiresAt = now() + (kind === 'recovery' ? year : 600_000);
    db.prepare('INSERT OR REPLACE INTO device_codes VALUES(?,?,?,?,?)').run(game, playerId, kind, hash(code), expiresAt);
    return { code, expiresAt };
  }
  take(`claim:${ctx.ip}`, 5);
  check(exact(body, 'code') && typeof body.code === 'string' && /^[0-9a-f]{32}$/.test(body.code), 422, 'invalid_code');
  ctx.write();
  const session = transaction(db, () => {
    const source = db.prepare('SELECT playerId FROM device_codes WHERE game=? AND kind=? AND codeHash=? AND expiresAt>?')
      .get(game, kind, hash(body.code), now());
    check(source && source.playerId !== playerId, 422, 'invalid_code');
    check(!hub.seated(game, playerId) && !db.prepare('SELECT 1 FROM saves WHERE game=? AND playerId=?').get(game, playerId) &&
      !db.prepare('SELECT 1 FROM best WHERE game=? AND playerId=?').get(game, playerId), 409, 'target_in_use');
    db.prepare('DELETE FROM device_codes WHERE game=? AND playerId=? AND kind=?').run(game, source.playerId, kind);
    db.prepare('DELETE FROM sessions WHERE game=? AND tokenHash=?').run(game, tokenHash);
    return issue(ctx, source.playerId);
  });
  hub.invalidate(tokenHash);
  return session;
}
