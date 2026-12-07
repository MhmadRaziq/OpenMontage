import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

export function safeName(value, fallback = 'state') {
  const s = String(value ?? '').trim().toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return s || fallback;
}

export async function uniqueDir(baseDir, requestedName) {
  const base = safeName(requestedName);
  let candidate = path.join(baseDir, base);
  let i = 2;
  while (true) {
    try {
      await fs.access(candidate);
      candidate = path.join(baseDir, `${base}-${i++}`);
    } catch {
      await ensureDir(candidate);
      return candidate;
    }
  }
}

export async function writeJson(file, data) {
  await ensureDir(path.dirname(file));
  await fs.writeFile(file, JSON.stringify(data, null, 2), 'utf8');
}

export async function writeText(file, text) {
  await ensureDir(path.dirname(file));
  await fs.writeFile(file, text, 'utf8');
}

export async function readJsonIfExists(file, fallback = null) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export function sha1(input) {
  return crypto.createHash('sha1').update(input).digest('hex');
}

export function extFromContentType(contentType = '', url = '') {
  const ct = contentType.split(';')[0].trim().toLowerCase();
  const map = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/svg+xml': '.svg',
    'image/avif': '.avif',
    'font/woff': '.woff',
    'font/woff2': '.woff2',
    'font/ttf': '.ttf',
    'font/otf': '.otf',
    'text/css': '.css',
    'application/javascript': '.js',
    'text/javascript': '.js',
    'application/json': '.json'
  };
  if (map[ct]) return map[ct];
  try {
    const pathname = new URL(url).pathname;
    const ext = path.extname(pathname);
    if (ext && ext.length <= 8) return ext;
  } catch {}
  return '';
}

export function nowIso() {
  return new Date().toISOString();
}

export function rel(from, to) {
  return path.relative(from, to).replaceAll(path.sep, '/');
}
