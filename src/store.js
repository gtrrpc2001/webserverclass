const { randomUUID } = require('node:crypto');
const { mkdir, readFile, rename, unlink, writeFile } = require('node:fs/promises');
const path = require('node:path');

class ProjectStore {
  #filePath;
  #queue = Promise.resolve();

  constructor(filePath = path.resolve(process.cwd(), 'data', 'projects.json')) {
    this.#filePath = filePath;
  }

  list() {
    return this.#runExclusive(async () => this.#readAll());
  }

  get(id) {
    return this.#runExclusive(async () => {
      const projects = await this.#readAll();
      return projects.find((project) => project.id === id) || null;
    });
  }

  create(fields) {
    return this.#runExclusive(async () => {
      const projects = await this.#readAll();
      const now = new Date().toISOString();
      const project = {
        id: randomUUID(),
        ...fields,
        createdAt: now,
        updatedAt: now,
      };
      projects.push(project);
      await this.#writeAll(projects);
      return project;
    });
  }

  update(id, fields) {
    return this.#runExclusive(async () => {
      const projects = await this.#readAll();
      const index = projects.findIndex((project) => project.id === id);
      if (index === -1) return null;

      const project = {
        ...projects[index],
        ...fields,
        updatedAt: new Date().toISOString(),
      };
      projects[index] = project;
      await this.#writeAll(projects);
      return project;
    });
  }

  delete(id) {
    return this.#runExclusive(async () => {
      const projects = await this.#readAll();
      const remaining = projects.filter((project) => project.id !== id);
      if (remaining.length === projects.length) return false;

      await this.#writeAll(remaining);
      return true;
    });
  }

  #runExclusive(operation) {
    const result = this.#queue.then(operation);
    this.#queue = result.catch(() => {});
    return result;
  }

  async #readAll() {
    await mkdir(path.dirname(this.#filePath), { recursive: true });

    let contents;
    try {
      contents = await readFile(this.#filePath, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await writeFile(this.#filePath, '[]\n', { flag: 'wx' });
      return [];
    }

    const projects = JSON.parse(contents);
    if (!Array.isArray(projects)) throw new Error('Project data must be an array');
    return projects;
  }

  async #writeAll(projects) {
    const temporaryPath = `${this.#filePath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPath, `${JSON.stringify(projects, null, 2)}\n`, { flag: 'wx' });
      await rename(temporaryPath, this.#filePath);
    } finally {
      await unlink(temporaryPath).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
  }
}

module.exports = { ProjectStore };
