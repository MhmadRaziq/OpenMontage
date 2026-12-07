#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const pkgFile = path.join(root, 'package.json');
let pkg;
try {
  pkg = JSON.parse(await fs.readFile(pkgFile, 'utf8'));
} catch {
  console.error('Run this from your project root (package.json not found).');
  process.exit(1);
}
pkg.scripts ||= {};
pkg.scripts['teachpad:capture'] = 'node tools/teachpad-forensic/recorder.mjs';
await fs.writeFile(pkgFile, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

const gitignoreFile = path.join(root, '.gitignore');
let gitignore = '';
try { gitignore = await fs.readFile(gitignoreFile, 'utf8'); } catch {}
const lines = ['playwright/.auth/', 'reference/teachpad/live/_session/'];
for (const line of lines) if (!gitignore.split(/\r?\n/).includes(line)) gitignore += `${gitignore.endsWith('\n') || !gitignore ? '' : '\n'}${line}\n`;
await fs.writeFile(gitignoreFile, gitignore, 'utf8');

const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
if (!deps.playwright && !deps['@playwright/test']) {
  console.log('\nPlaywright dependency not found. Install with:\n  npm install -D playwright\n  npx playwright install chromium\n');
}
console.log('Installed package script: npm run teachpad:capture');
console.log('Added auth/session paths to .gitignore.');
