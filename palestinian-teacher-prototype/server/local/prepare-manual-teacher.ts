import { DatabaseSync } from 'node:sqlite';
import { visualDbPath } from './visual-artifacts.ts';

export const manualTeacherOwner = 'local-teacher-1';
export const manualTeacherArchive = 'archive-local-teacher-1-before-manual-v1';
/** Move workspace rows, never source data or provider accounting. Archive is not a login account. */
export function prepareManualTeacher(profilePath: string) {
 const db = new DatabaseSync(visualDbPath(profilePath));
 try {
  db.exec('PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
  const moved: Record<string,number> = {};
  for (const table of ['visual_artifacts','document_versions','teacher_preferences']) {
   moved[table] = Number(db.prepare(`UPDATE ${table} SET owner=? WHERE owner=?`).run(manualTeacherArchive,manualTeacherOwner).changes);
  }
  // Metadata references stable artifact IDs and stays attached to the archived documents.
  db.exec('COMMIT');
  return moved;
 } catch(error) { db.exec('ROLLBACK');throw error; } finally { db.close(); }
}
