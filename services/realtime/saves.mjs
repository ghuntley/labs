import { transaction } from './db.mjs';
import { check, lookup } from './protocol.mjs';
import { exact, integer } from './registry.mjs';

export function saves(ctx, req, slot, body) {
  const { db, game, playerId, rules, take, ip } = ctx;
  const owner = `${game}:${playerId}`;
  function read(key, metadata = false) {
    const row = db.prepare('SELECT version,updatedAt,schemaVersion,dataJson FROM saves WHERE game=? AND playerId=? AND slot=?')
      .get(game, playerId, key);
    const { version = 0, updatedAt = null, schemaVersion = null, dataJson = null } = row ?? {};
    const doc = { slot: key, version, updatedAt, schemaVersion };
    if (!metadata) doc.data = JSON.parse(dataJson);
    return doc;
  }
  const slots = rules.slots ?? {};
  const schemas = slot && lookup(slots, slot);
  if (req.method === 'GET') {
    take(`read:${owner}`, 60);
    return slot ? read(slot) : { slots: Object.keys(slots).map(k => read(k, true)) };
  }
  take(`save:${owner}`, 20);
  take(`save-ip:${ip}`, 60);
  const match = req.headers['x-save-version'];
  check(match !== undefined, 428, 'version_required');
  check(/^(0|[1-9]\d*)$/.test(match) && integer(Number(match), 0), 400);
  let schema = null, json = null;
  if (req.method === 'PUT') {
    check(exact(body, 'schemaVersion', 'data') && integer(body.schemaVersion, 1));
    schema = body.schemaVersion;
    json = JSON.stringify(body.data);
    check(Buffer.byteLength(json) <= 3072, 413, 'too_large');
    check(Object.hasOwn(schemas, schema) && schemas[schema](body.data));
  }
  ctx.write();
  return transaction(db, () => {
    const current = read(slot);
    check(current.version === Number(match), 409, 'version_conflict', { current });
    db.prepare(`INSERT OR REPLACE INTO saves VALUES(?,?,?,?,?,?,?)`)
      .run(game, playerId, slot, current.version + 1, ctx.now(), schema, json);
    return read(slot);
  });
}
