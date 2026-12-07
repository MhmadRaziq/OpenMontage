/**
 * Persistent GroundingPack Cache
 *
 * SQLite-backed cache that survives server restarts.
 * Shared across all teachers.
 * Source/schema fingerprint invalidates stale packs.
 */
import {openAIPilotStore} from '../local/openai-ledger.ts';
import {visualDbPath} from '../local/visual-artifacts.ts';
import {defaultProfileDb} from '../local/profile-db.ts';
import {validatePack} from './grounding-pack.ts';
import {createHash} from 'node:crypto';
import type {LessonGroundingPack} from './grounding-pack.ts';

export interface CachedPackRecord {
  key: string;
  pack: LessonGroundingPack;
  validatedAt: number;
  builtByTeacherId: string;
  sourceFingerprint: string;
  schemaFingerprint: string;
}

export interface PersistentCacheConfig {
  sourceFingerprint: string;
  schemaFingerprint: string;
}

const CACHE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS grounding_pack_cache (
    key TEXT PRIMARY KEY,
    pack TEXT NOT NULL,
    validated_at INTEGER NOT NULL,
    built_by_teacher_id TEXT NOT NULL,
    source_fingerprint TEXT NOT NULL,
    schema_fingerprint TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_grounding_pack_cache_fingerprint
    ON grounding_pack_cache(source_fingerprint, schema_fingerprint);
`;

let cacheStore: ReturnType<typeof openAIPilotStore> | null = null;
let initialized = false;

function getCacheStore(): ReturnType<typeof openAIPilotStore> {
  if (!cacheStore) {
    cacheStore = openAIPilotStore(visualDbPath(defaultProfileDb));
    if (!initialized) {
      const db = (cacheStore as any).db;
      db.exec(CACHE_TABLE_SQL);
      initialized = true;
    }
  }
  return cacheStore;
}

function computeSourceFingerprint(scope: any): string {
  const { assignmentId, bookEditionId, pdfSha256, physicalPages } = scope.provenance;
  const lessonIds = scope.lessons.map((l: any) => l.id).sort().join(',');
  const unitIds = scope.context.lessons.map((l: any) => l.unitId).sort().join(',');
  return createHash('sha256').update(`${assignmentId}|${bookEditionId}|${pdfSha256}|${lessonIds}|${unitIds}|${physicalPages.join(',')}`).digest('hex');
}

function computeSchemaFingerprint(): string {
  // Schema version: grounding-pack schema v2 + prompt v2
  return 'grounding-pack-v2|prompt-v2';
}

export async function getPersistentPack(
  cacheKey: string,
  scope: any,
  config: PersistentCacheConfig
): Promise<{ pack: any; isValid: boolean } | null> {
  const store = getCacheStore();
  const db = (store as any).db;

  const row = db.prepare(`
    SELECT pack, validated_at, source_fingerprint, schema_fingerprint
    FROM grounding_pack_cache
    WHERE key = ?
  `).get(cacheKey);

  if (!row) return null;

  // Check if pack is still valid (source + schema fingerprint match)
  if (row.source_fingerprint !== config.sourceFingerprint || row.schema_fingerprint !== config.schemaFingerprint) {
    // Stale pack - delete it
    db.prepare('DELETE FROM grounding_pack_cache WHERE key = ?').run(cacheKey);
    return null;
  }

  try {
    const pack = JSON.parse(row.pack);
    // Validate against current allowed pages
    validatePack(pack, scope.pages.map((p: any) => p.physicalPage));
    return { pack, isValid: true };
  } catch {
    // Pack failed validation - delete it
    db.prepare('DELETE FROM grounding_pack_cache WHERE key = ?').run(cacheKey);
    return null;
  }
}

export async function setPersistentPack(
  cacheKey: string,
  pack: any,
  config: PersistentCacheConfig,
  builtByTeacherId: string
): Promise<void> {
  const store = getCacheStore();
  const db = (store as any).db;

  db.prepare(`
    INSERT OR REPLACE INTO grounding_pack_cache
    (key, pack, validated_at, built_by_teacher_id, source_fingerprint, schema_fingerprint)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    cacheKey,
    JSON.stringify(pack),
    Date.now(),
    builtByTeacherId,
    config.sourceFingerprint,
    config.schemaFingerprint
  );
}

export async function deletePersistentPack(cacheKey: string): Promise<void> {
  const store = getCacheStore();
  const db = (store as any).db;
  db.prepare('DELETE FROM grounding_pack_cache WHERE key = ?').run(cacheKey);
}

export async function listPersistentPacks(): Promise<Array<{ key: string; lessonId: string; validatedAt: number; builtByTeacherId: string }>> {
  const store = getCacheStore();
  const db = (store as any).db;

  const rows = db.prepare(`
    SELECT key, pack, validated_at, built_by_teacher_id
    FROM grounding_pack_cache
    ORDER BY validated_at DESC
  `).all();

  return rows.map((row: any) => {
    const pack = JSON.parse(row.pack);
    return {
      key: row.key,
      lessonId: pack.lessonId,
      validatedAt: row.validated_at,
      builtByTeacherId: row.built_by_teacher_id,
    };
  });
}

export async function clearStalePacks(_scope: any, config: PersistentCacheConfig): Promise<number> {
  const store = getCacheStore();
  const db = (store as any).db;

  // Delete all packs that don't match current source/schema fingerprint
  const result = db.prepare(`
    DELETE FROM grounding_pack_cache
    WHERE source_fingerprint != ? OR schema_fingerprint != ?
  `).run(config.sourceFingerprint, config.schemaFingerprint);

  return result.changes;
}

export function getPersistentCacheConfig(scope: any): PersistentCacheConfig {
  return {
    sourceFingerprint: computeSourceFingerprint(scope),
    schemaFingerprint: computeSchemaFingerprint(),
  };
}