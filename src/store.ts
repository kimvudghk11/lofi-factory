import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Project, Reference } from './domain/types.ts';

/** 쓰다가 꺼져도 이전 내용이 남도록 임시 파일에 쓰고 이름을 바꾼다. */
async function writeJson(file: string, value: unknown) {
  await writeFile(`${file}.tmp`, JSON.stringify(value, null, 2));
  await rename(`${file}.tmp`, file);
}

export class Store {
  references: Reference[] = [];
  projects = new Map<string, Project>();
  readonly root: string;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(root: string) {
    this.root = root;
  }
  dir(id: string) {
    return join(this.root, 'projects', id);
  }

  async load() {
    await mkdir(join(this.root, 'projects'), { recursive: true });
    this.references = await readFile(join(this.root, 'references.json'), 'utf8').then(JSON.parse, (e) => {
      if (e.code === 'ENOENT') return [];
      throw e;
    });
    for (const id of await readdir(join(this.root, 'projects'))) {
      this.projects.set(id, JSON.parse(await readFile(join(this.dir(id), 'project.json'), 'utf8')));
    }
    return this;
  }
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn);
    this.queue = next.catch(() => {});
    return next;
  }
  saveReferences() {
    return this.enqueue(() => writeJson(join(this.root, 'references.json'), this.references));
  }
  saveProject(p: Project) {
    return this.enqueue(async () => {
      await mkdir(this.dir(p.id), { recursive: true });
      await writeJson(join(this.dir(p.id), 'project.json'), p);
      this.projects.set(p.id, p);
    });
  }
}
