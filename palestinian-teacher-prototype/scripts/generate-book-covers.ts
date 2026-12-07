import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { coverPath, libraryFiles } from "../server/curriculum/books.ts";

const execute = promisify(execFile);
const unique = new Map([...libraryFiles()].map((book) => [book.file.sha256, book]));
let generated = 0;
let reused = 0;
const failed: string[] = [];
for (const [sha, book] of unique) {
  const target = coverPath(book.root, sha);
  if (await stat(target).then((entry) => entry.size > 0, () => false)) {
    reused++;
    continue;
  }
  await mkdir(dirname(target), { recursive: true });
  const temp = await mkdtemp(join(dirname(target), ".cover-")).catch(() => mkdtemp(join(tmpdir(), "book-cover-")));
  try {
    await execute("pdftoppm", ["-f", "1", "-l", "1", "-singlefile", "-scale-to", "320", "-png", book.filename, join(temp, "cover")], { timeout: 15000 });
    await execute("cwebp", ["-quiet", "-q", "82", join(temp, "cover.png"), "-o", join(temp, "cover.webp")], { timeout: 15000 });
    await rename(join(temp, "cover.webp"), target);
    generated++;
  } catch {
    failed.push(sha);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
console.log(JSON.stringify({ generated, reused, failed }));
if (failed.length) process.exitCode = 1;
