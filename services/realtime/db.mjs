import { DatabaseSync } from 'node:sqlite';

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

export function openDatabase(path) {
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA busy_timeout=100; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');
    const { page_size } = db.prepare('PRAGMA page_size').get();
    db.exec(`PRAGMA max_page_count=${Math.floor(128 * 1024 * 1024 / page_size)}`);
    transaction(db, () => {
      const { user_version } = db.prepare('PRAGMA user_version').get();
      if (user_version === 1) return;
      if (user_version !== 0) throw new Error('Unsupported realtime database version');
      db.exec(`
        CREATE TABLE sessions(game TEXT, tokenHash TEXT, playerId TEXT, expiresAt INTEGER,
          PRIMARY KEY(game,tokenHash)) STRICT;
        CREATE INDEX devices ON sessions(game,playerId,expiresAt);
        CREATE INDEX session_expiry ON sessions(expiresAt);
        CREATE TABLE device_codes(game TEXT, playerId TEXT, kind TEXT, codeHash TEXT, expiresAt INTEGER,
          PRIMARY KEY(game,playerId,kind), UNIQUE(game,kind,codeHash)) STRICT;
        CREATE INDEX code_expiry ON device_codes(expiresAt);
        CREATE TABLE saves(game TEXT, playerId TEXT, slot TEXT, version INTEGER, updatedAt INTEGER,
          schemaVersion INTEGER, dataJson TEXT, PRIMARY KEY(game,playerId,slot)) STRICT;
        CREATE TABLE best(game TEXT, board TEXT, period TEXT, bucket TEXT, playerId TEXT,
          score INTEGER, achievedAt INTEGER, endsAt INTEGER, PRIMARY KEY(game,board,period,bucket,playerId)) STRICT;
        CREATE INDEX ranking ON best(game,board,period,bucket,score DESC,achievedAt,playerId);
        CREATE INDEX scored ON best(game,playerId);
        CREATE INDEX period_expiry ON best(endsAt) WHERE endsAt IS NOT NULL;
        CREATE TABLE receipts(game TEXT, board TEXT, playerId TEXT, runId TEXT, digest TEXT, reply TEXT,
          expiresAt INTEGER, PRIMARY KEY(game,board,playerId,runId)) STRICT;
        CREATE INDEX receipt_expiry ON receipts(expiresAt);
        PRAGMA user_version=1;
      `);
    });
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

// A profile can become unreachable only as its last credential expires.
export function prune(db, now) {
  transaction(db, () => {
    for (const table of ['receipts', 'best', 'sessions', 'device_codes']) {
      const field = table === 'best' ? 'endsAt' : 'expiresAt';
      const rows = db.prepare(`DELETE FROM ${table} WHERE rowid IN
        (SELECT rowid FROM ${table} WHERE ${field}<=? LIMIT 100) RETURNING game,playerId`).all(now);
      if (table !== 'sessions' && table !== 'device_codes') continue;
      const purge = db.prepare(`DELETE FROM saves WHERE game=? AND playerId=?
        AND NOT EXISTS (SELECT 1 FROM sessions WHERE game=saves.game AND playerId=saves.playerId AND expiresAt>?)
        AND NOT EXISTS (SELECT 1 FROM device_codes WHERE game=saves.game AND playerId=saves.playerId AND expiresAt>?)`);
      for (const { game, playerId } of rows) purge.run(game, playerId, now, now);
    }
  });
}
