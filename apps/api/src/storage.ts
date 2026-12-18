import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export interface PhotoStorage {
  write(key: string, data: Buffer): Promise<void>;
  read(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}
export class LocalPhotoStorage implements PhotoStorage {
  constructor(private readonly directory: string) {}
  private path(key: string) {
    if (!/^[a-f0-9-]{36}(?:-thumb)?\.jpg$/.test(key)) throw new Error('Invalid photo key');
    return resolve(this.directory, key);
  }
  async write(key: string, data: Buffer) {
    await mkdir(this.directory, { mode: 0o700, recursive: true });
    const target = this.path(key);
    const temp = target + '.' + randomUUID();
    try {
      const file = await open(temp, 'wx', 0o600);
      try { await file.writeFile(data); await file.sync(); } finally { await file.close(); }
      await rename(temp, target);
    } finally { await rm(temp, { force: true }); }
  }
  read(key: string) { return readFile(this.path(key)); }
  remove(key: string) { return rm(this.path(key), { force: true }); }
}
