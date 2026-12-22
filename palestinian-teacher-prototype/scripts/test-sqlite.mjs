import { DatabaseSync } from 'node:sqlite';
import { existsSync, unlinkSync } from 'node:fs';

const path = 'data/test-store2.sqlite3';
try { unlinkSync(path); } catch(e) {}

const db = new DatabaseSync(path);
db.exec(`CREATE TABLE IF NOT EXISTS lesson_grounding_cache (
  cache_key TEXT PRIMARY KEY, status TEXT NOT NULL, payload TEXT, lease TEXT, lease_until INTEGER,
  created_at TEXT NOT NULL, last_used_at TEXT NOT NULL);`);

try {
  db.prepare("INSERT OR REPLACE INTO lesson_grounding_cache VALUES (?,?,?,?,NULL,NULL,NULL)").run('test-key', 'VALID', '{"test": true}', new Date().toISOString(), new Date().toISOString());
  console.log('INSERT succeeded');
} catch(e) {
  console.log('INSERT threw:', e.message);
}

const row = db.prepare("SELECT * FROM lesson_grounding_cache WHERE cache_key = ?").get('test-key');
console.log('row:', row);

const count = db.prepare("SELECT COUNT(*) as cnt FROM lesson_grounding_cache").get();
console.log('count:', count);

db.close();