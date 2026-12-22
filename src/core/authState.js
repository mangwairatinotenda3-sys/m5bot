import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys'
import { authStore } from '../db/index.js'
import { decrypt, encrypt } from '../utils/crypto.js'

const pack = (value) => encrypt(JSON.stringify(value, BufferJSON.replacer))
const unpack = (text) => JSON.parse(decrypt(text), BufferJSON.reviver)

/**
 * Baileys auth state stored (encrypted) in SQLite instead of files.
 * Works for any number of users: every row is scoped by userId.
 */
export function useSqliteAuthState(userId) {
  const stored = authStore.getCreds(userId)

  let creds
  try {
    creds = stored ? unpack(stored) : initAuthCreds()
  } catch (err) {
    throw new Error(
      `Could not decrypt the saved session for user ${userId}. ` +
        'Was SESSION_SECRET changed? Restore the old value, or pair this number again.',
      { cause: err },
    )
  }

  const keys = {
    async get(type, ids) {
      const out = {}
      for (const id of ids) {
        const text = authStore.getKey(userId, type, id)
        if (text === undefined) continue
        let value = unpack(text)
        if (type === 'app-state-sync-key' && value) {
          value = proto.Message.AppStateSyncKeyData.fromObject(value)
        }
        out[id] = value
      }
      return out
    },

    async set(data) {
      const rows = []
      for (const category of Object.keys(data)) {
        for (const id of Object.keys(data[category])) {
          const value = data[category][id]
          rows.push([category, id, value === null || value === undefined ? null : pack(value)])
        }
      }
      if (rows.length) authStore.setKeys(userId, rows)
    },
  }

  return {
    state: { creds, keys },
    saveCreds: async () => authStore.saveCreds(userId, pack(creds)),
  }
}
