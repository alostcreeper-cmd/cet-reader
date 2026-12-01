import fs from 'node:fs/promises';
import path from 'node:path';

export class JsonFile {
  constructor(file) { this.file = file; this.queue = Promise.resolve(); }
  async read(fallback) {
    try { return JSON.parse(await fs.readFile(this.file, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return structuredClone(fallback); throw e; }
  }
  write(value) {
    const encoded = JSON.stringify(value, null, 2);
    const action = async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      const temp = `${this.file}.tmp`;
      await fs.writeFile(temp, encoded, { mode: 0o600 });
      await fs.copyFile(this.file, `${this.file}.bak`).catch(e => { if (e.code !== 'ENOENT') throw e; });
      await fs.rename(temp, this.file);
    };
    this.queue = this.queue.catch(() => {}).then(action);
    return this.queue;
  }
}
