import { DatabaseSync } from 'node:sqlite'
import { config } from '../config.js'
import { createLogger } from '../utils/logger.js'

const log = createLogger('db')

const db = new DatabaseSync(config.dbPath)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`)

// Each entry runs once, in order. Never edit an old entry: add a new one.
const MIGRATIONS = [
  `
  CREATE TABLE users (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    phone        TEXT    NOT NULL UNIQUE,
    role         TEXT    NOT NULL DEFAULT 'user',
    banned       INTEGER NOT NULL DEFAULT 0,
    status       TEXT    NOT NULL DEFAULT 'disconnected',
    created_at   INTEGER NOT NULL,
    last_seen_at INTEGER
  );

  CREATE TABLE auth_creds (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data    TEXT NOT NULL
  );

  CREATE TABLE auth_keys (
    user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT    NOT NULL,
    id       TEXT    NOT NULL,
    value    TEXT    NOT NULL,
    PRIMARY KEY (user_id, category, id)
  ) WITHOUT ROWID;

  CREATE TABLE user_settings (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key     TEXT    NOT NULL,
    value   TEXT    NOT NULL,
    PRIMARY KEY (user_id, key)
  ) WITHOUT ROWID;

  CREATE TABLE group_settings (
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_jid TEXT    NOT NULL,
    key       TEXT    NOT NULL,
    value     TEXT    NOT NULL,
    PRIMARY KEY (user_id, group_jid, key)
  ) WITHOUT ROWID;

  CREATE TABLE warns (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_jid  TEXT    NOT NULL,
    member     TEXT    NOT NULL,
    reason     TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX idx_warns_lookup ON warns (user_id, group_jid, member);

  CREATE TABLE daily_stats (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day     TEXT    NOT NULL,
    metric  TEXT    NOT NULL,
    value   INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day, metric)
  ) WITHOUT ROWID;

  CREATE TABLE activity (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ts      INTEGER NOT NULL,
    kind    TEXT    NOT NULL,
    text    TEXT    NOT NULL
  );
  CREATE INDEX idx_activity_user ON activity (user_id, id);
  `,
]

function migrate() {
  const { user_version: current } = db.prepare('PRAGMA user_version').get()
  for (let version = current; version < MIGRATIONS.length; version += 1) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[version])
      db.exec(`PRAGMA user_version = ${version + 1}`)
      db.exec('COMMIT')
      log.info(`Database upgraded to version ${version + 1}`)
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
}

migrate()

/** Runs fn inside one transaction. Do not nest. */
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

const q = {
  userGet: db.prepare('SELECT * FROM users WHERE id = ?'),
  userByPhone: db.prepare('SELECT * FROM users WHERE phone = ?'),
  userList: db.prepare('SELECT * FROM users ORDER BY id'),
  userRestorable: db.prepare(
    "SELECT * FROM users WHERE banned = 0 AND status NOT IN ('logged_out', 'pairing', 'blocked') ORDER BY id",
  ),
  userCount: db.prepare('SELECT COUNT(*) AS n FROM users'),
  userInsert: db.prepare('INSERT INTO users (phone, role, created_at) VALUES (?, ?, ?)'),
  userStatus: db.prepare('UPDATE users SET status = ? WHERE id = ?'),
  userTouch: db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?'),
  userBan: db.prepare('UPDATE users SET banned = ? WHERE id = ?'),
  userDelete: db.prepare('DELETE FROM users WHERE id = ?'),
  userPrunePairing: db.prepare("DELETE FROM users WHERE status = 'pairing'"),

  credsGet: db.prepare('SELECT data FROM auth_creds WHERE user_id = ?'),
  credsSave: db.prepare(
    'INSERT INTO auth_creds (user_id, data) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data',
  ),
  credsWipe: db.prepare('DELETE FROM auth_creds WHERE user_id = ?'),
  keyGet: db.prepare('SELECT value FROM auth_keys WHERE user_id = ? AND category = ? AND id = ?'),
  keySave: db.prepare(
    'INSERT INTO auth_keys (user_id, category, id, value) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, category, id) DO UPDATE SET value = excluded.value',
  ),
  keyDelete: db.prepare('DELETE FROM auth_keys WHERE user_id = ? AND category = ? AND id = ?'),
  keysWipe: db.prepare('DELETE FROM auth_keys WHERE user_id = ?'),

  settingGet: db.prepare('SELECT value FROM user_settings WHERE user_id = ? AND key = ?'),
  settingSave: db.prepare(
    'INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value',
  ),
  settingAll: db.prepare('SELECT key, value FROM user_settings WHERE user_id = ?'),

  statBump: db.prepare(
    'INSERT INTO daily_stats (user_id, day, metric, value) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, day, metric) DO UPDATE SET value = value + excluded.value',
  ),
  statDay: db.prepare('SELECT metric, value FROM daily_stats WHERE user_id = ? AND day = ?'),

  groupSettingGet: db.prepare('SELECT value FROM group_settings WHERE user_id = ? AND group_jid = ? AND key = ?'),
  groupSettingSave: db.prepare(
    'INSERT INTO group_settings (user_id, group_jid, key, value) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, group_jid, key) DO UPDATE SET value = excluded.value',
  ),
  groupSettingDelete: db.prepare('DELETE FROM group_settings WHERE user_id = ? AND group_jid = ? AND key = ?'),

  warnAdd: db.prepare('INSERT INTO warns (user_id, group_jid, member, reason, created_at) VALUES (?, ?, ?, ?, ?)'),
  warnCount: db.prepare('SELECT COUNT(*) AS n FROM warns WHERE user_id = ? AND group_jid = ? AND member = ?'),
  warnForMember: db.prepare(
    'SELECT reason, created_at FROM warns WHERE user_id = ? AND group_jid = ? AND member = ? ORDER BY id',
  ),
  warnSummary: db.prepare(
    'SELECT member, COUNT(*) AS n FROM warns WHERE user_id = ? AND group_jid = ? GROUP BY member ORDER BY n DESC, member',
  ),
  warnClearMember: db.prepare('DELETE FROM warns WHERE user_id = ? AND group_jid = ? AND member = ?'),
  warnClearGroup: db.prepare('DELETE FROM warns WHERE user_id = ? AND group_jid = ?'),

  activityAdd: db.prepare('INSERT INTO activity (user_id, ts, kind, text) VALUES (?, ?, ?, ?)'),
  activityPrune: db.prepare(
    'DELETE FROM activity WHERE user_id = ? AND id <= (SELECT id FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT 1 OFFSET 100)',
  ),
  activityRecent: db.prepare('SELECT id, ts, kind, text FROM activity WHERE user_id = ? ORDER BY id DESC LIMIT ?'),
}

export const users = {
  create(phone, role = 'user') {
    const { lastInsertRowid } = q.userInsert.run(phone, role, Date.now())
    return q.userGet.get(Number(lastInsertRowid))
  },
  get: (id) => q.userGet.get(id),
  getByPhone: (phone) => q.userByPhone.get(phone),
  list: () => q.userList.all(),
  listRestorable: () => q.userRestorable.all(),
  count: () => q.userCount.get().n,
  setStatus: (id, status) => void q.userStatus.run(status, id),
  touch: (id) => void q.userTouch.run(Date.now(), id),
  setBanned: (id, banned) => void q.userBan.run(banned ? 1 : 0, id),
  delete: (id) => void q.userDelete.run(id),
  /** Pairing attempts that were interrupted by a crash or restart. */
  pruneStalePairing: () => Number(q.userPrunePairing.run().changes),
}

export const authStore = {
  getCreds: (userId) => q.credsGet.get(userId)?.data,
  saveCreds: (userId, data) => void q.credsSave.run(userId, data),
  getKey: (userId, category, id) => q.keyGet.get(userId, category, id)?.value,
  /** rows: [category, id, value | null][]  (null deletes the key) */
  setKeys(userId, rows) {
    tx(() => {
      for (const [category, id, value] of rows) {
        if (value === null) q.keyDelete.run(userId, category, id)
        else q.keySave.run(userId, category, id, value)
      }
    })
  },
  wipe(userId) {
    tx(() => {
      q.credsWipe.run(userId)
      q.keysWipe.run(userId)
    })
  },
}

export const settings = {
  get(userId, key, fallback = null) {
    const row = q.settingGet.get(userId, key)
    if (!row) return fallback
    try {
      return JSON.parse(row.value)
    } catch {
      return fallback
    }
  },
  set: (userId, key, value) => void q.settingSave.run(userId, key, JSON.stringify(value)),
  all(userId) {
    const out = {}
    for (const row of q.settingAll.all(userId)) {
      try {
        out[row.key] = JSON.parse(row.value)
      } catch {
        // skip unreadable value
      }
    }
    return out
  },
}

/** Per-group settings (antilink, welcome, muted members, ...). Values are stored as JSON. */
export const groupSettings = {
  get(userId, groupJid, key, fallback = null) {
    const row = q.groupSettingGet.get(userId, groupJid, key)
    if (!row) return fallback
    try {
      return JSON.parse(row.value)
    } catch {
      return fallback
    }
  },
  set: (userId, groupJid, key, value) => void q.groupSettingSave.run(userId, groupJid, key, JSON.stringify(value)),
  delete: (userId, groupJid, key) => void q.groupSettingDelete.run(userId, groupJid, key),
}

export const warns = {
  add: (userId, groupJid, member, reason) => void q.warnAdd.run(userId, groupJid, member, reason || null, Date.now()),
  count: (userId, groupJid, member) => q.warnCount.get(userId, groupJid, member).n,
  forMember: (userId, groupJid, member) => q.warnForMember.all(userId, groupJid, member),
  summary: (userId, groupJid) => q.warnSummary.all(userId, groupJid),
  clearMember: (userId, groupJid, member) => Number(q.warnClearMember.run(userId, groupJid, member).changes),
  clearGroup: (userId, groupJid) => Number(q.warnClearGroup.run(userId, groupJid).changes),
}

const today = () => new Date().toISOString().slice(0, 10)

export const stats = {
  bump: (userId, metric, amount = 1) => void q.statBump.run(userId, today(), metric, amount),
  today(userId) {
    const out = { messages: 0, commands: 0 }
    for (const row of q.statDay.all(userId, today())) out[row.metric] = row.value
    return out
  },
}

export const activity = {
  add(userId, kind, text) {
    q.activityAdd.run(userId, Date.now(), kind, String(text).slice(0, 200))
    q.activityPrune.run(userId, userId)
  },
  recent: (userId, limit = 10) => q.activityRecent.all(userId, limit),
}

export function closeDb() {
  try {
    db.close()
  } catch {
    // already closed
  }
}
