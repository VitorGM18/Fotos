import * as SQLite from 'expo-sqlite';
import type { MobileSessionRecord } from '../types/media';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('swipe_gallery.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY NOT NULL,
          ended_at TEXT NOT NULL,
          filter_label TEXT NOT NULL,
          reviewed_count INTEGER NOT NULL,
          kept_count INTEGER NOT NULL,
          deleted_count INTEGER NOT NULL,
          freed_bytes INTEGER NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function listSessions(): Promise<MobileSessionRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    ended_at: string;
    filter_label: string;
    reviewed_count: number;
    kept_count: number;
    deleted_count: number;
    freed_bytes: number;
  }>('SELECT * FROM sessions ORDER BY ended_at DESC LIMIT 20');

  return rows.map((r) => ({
    id: r.id,
    endedAt: r.ended_at,
    filterLabel: r.filter_label,
    reviewedCount: r.reviewed_count,
    keptCount: r.kept_count,
    deletedCount: r.deleted_count,
    freedBytes: r.freed_bytes,
  }));
}

export async function saveSession(record: MobileSessionRecord): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO sessions
      (id, ended_at, filter_label, reviewed_count, kept_count, deleted_count, freed_bytes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    record.id,
    record.endedAt,
    record.filterLabel,
    record.reviewedCount,
    record.keptCount,
    record.deletedCount,
    record.freedBytes
  );
}
