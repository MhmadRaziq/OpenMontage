import fs from 'node:fs/promises';
import path from 'node:path';
import { ensureDir, extFromContentType, sha1, writeJson } from './utils.mjs';

const ALLOWED_TYPES = /^(image\/|font\/|text\/css|application\/font|application\/x-font|application\/octet-stream)/i;

export class AssetCollector {
  constructor(rootDir, { maxBytes = 5 * 1024 * 1024 } = {}) {
    this.rootDir = rootDir;
    this.maxBytes = maxBytes;
    this.items = new Map();
    this.boundPages = new WeakSet();
  }

  async init() {
    await ensureDir(path.join(this.rootDir, 'assets'));
  }

  bindPage(page) {
    if (this.boundPages.has(page)) return;
    this.boundPages.add(page);
    page.on('response', response => void this.#captureResponse(response));
  }

  async #captureResponse(response) {
    const request = response.request();
    const resourceType = request.resourceType();
    const headers = await response.allHeaders().catch(() => ({}));
    const contentType = headers['content-type'] || '';
    const url = response.url();
    const status = response.status();

    const entry = {
      url,
      status,
      resourceType,
      contentType,
      saved: false,
      localPath: null,
      bytes: null
    };

    const key = sha1(url);
    if (this.items.has(key)) return;
    this.items.set(key, entry);

    const isLikelyAsset = ['image', 'font', 'stylesheet'].includes(resourceType) || ALLOWED_TYPES.test(contentType);
    if (!isLikelyAsset || status < 200 || status >= 400) return;

    try {
      const body = await response.body();
      if (!body || body.byteLength === 0 || body.byteLength > this.maxBytes) {
        entry.bytes = body?.byteLength ?? 0;
        return;
      }
      const ext = extFromContentType(contentType, url);
      const subdir = resourceType === 'font' || /^font\//i.test(contentType)
        ? 'fonts'
        : resourceType === 'stylesheet' || /text\/css/i.test(contentType)
          ? 'css'
          : 'images';
      const filename = `${key}${ext}`;
      const local = path.join(this.rootDir, 'assets', subdir, filename);
      await ensureDir(path.dirname(local));
      await fs.writeFile(local, body);
      entry.saved = true;
      entry.localPath = path.relative(this.rootDir, local).replaceAll(path.sep, '/');
      entry.bytes = body.byteLength;
    } catch {
      // Some opaque/cached responses cannot expose a body. Keep metadata only.
    }
  }

  async flushIndex() {
    await writeJson(path.join(this.rootDir, 'assets', 'index.json'), [...this.items.values()]);
  }
}
