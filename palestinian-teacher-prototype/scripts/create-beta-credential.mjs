import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, scryptSync } from 'node:crypto';

const db = new DatabaseSync('data/real-beta-session-20261207.sqlite3');

const teacherId = 'beta-teacher-1';
const email = 'beta@test.com';
const password = 'SecurePassword123!';
const salt = randomBytes(32).toString('hex');
const hash = scryptSync(password, salt, 64).toString('hex');

console.log('Salt:', salt);
console.log('Hash:', hash);

const existing = db.prepare('SELECT * FROM teacher_credentials WHERE teacher_id = ?').get(teacherId);
if (!existing) {
  db.prepare('INSERT INTO teacher_credentials (teacher_id, email, salt, password_hash) VALUES (?, ?, ?, ?)').run(
    teacherId,
    email,
    salt,
    hash
  );
  console.log('Created credential for teacher:', teacherId);
} else {
  console.log('Credential already exists for:', teacherId);
}

const cred = db.prepare('SELECT * FROM teacher_credentials WHERE teacher_id = ?').get(teacherId);
console.log('Credential record:', JSON.stringify(cred, null, 2));

db.close();
