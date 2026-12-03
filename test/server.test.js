const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'book-manager-'));
const dbFile = path.join(dataDirectory, 'books.sqlite');
const { createServer } = require('../server');

let server;
let baseUrl;
let createdId;

async function startServer() {
  server = createServer({ dbFile });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

test.before(async () => {
  await startServer();
});

test.after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  fs.rmSync(dataDirectory, { recursive: true, force: true });
});

test('serves the dashboard and starts with an empty library', async () => {
  const page = await fetch(baseUrl);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /도서 관리/);
  const response = await fetch(`${baseUrl}/api/books`);
  assert.deepEqual(await response.json(), []);
});

test('imports seed data once when a SQLite database is first created', async () => {
  const seedFile = path.join(dataDirectory, 'seed.json');
  const seededDbFile = path.join(dataDirectory, 'seeded.sqlite');
  const seedBook = {
    id: 'seed-001',
    title: '초기 도서',
    author: '테스트 저자',
    isbn: '9781234567891',
    category: '테스트',
    status: '대여 가능',
  };
  fs.writeFileSync(seedFile, JSON.stringify([seedBook]));

  let seedServer = createServer({ dbFile: seededDbFile, seedFile });
  let seedUrl;
  try {
    await new Promise((resolve) => seedServer.listen(0, '127.0.0.1', resolve));
    seedUrl = `http://127.0.0.1:${seedServer.address().port}`;
    const seeded = await fetch(`${seedUrl}/api/books`);
    assert.deepEqual(await seeded.json(), [seedBook]);
    await fetch(`${seedUrl}/api/books/seed-001`, { method: 'DELETE' });
    await new Promise((resolve, reject) =>
      seedServer.close((error) => error ? reject(error) : resolve()));

    seedServer = createServer({ dbFile: seededDbFile, seedFile });
    await new Promise((resolve) => seedServer.listen(0, '127.0.0.1', resolve));
    seedUrl = `http://127.0.0.1:${seedServer.address().port}`;
    const afterRestart = await fetch(`${seedUrl}/api/books`);
    assert.deepEqual(await afterRestart.json(), []);
  } finally {
    if (seedServer.listening) {
      await new Promise((resolve, reject) =>
        seedServer.close((error) => error ? reject(error) : resolve()));
    }
  }
});

test('creates a book and rejects an ISBN duplicate', async () => {
  const payload = {
    title: '테스트 도서', author: '홍길동', isbn: '9781234567890',
    category: '테스트', status: '대여 가능',
  };
  const response = await fetch(`${baseUrl}/api/books`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  });
  assert.equal(response.status, 201);
  const book = await response.json();
  createdId = book.id;
  assert.equal(book.title, payload.title);
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await startServer();
  const persisted = await fetch(`${baseUrl}/api/books/${createdId}`);
  assert.equal(persisted.status, 200);
  assert.equal((await persisted.json()).title, payload.title);
  const duplicate = await fetch(`${baseUrl}/api/books`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  });
  assert.equal(duplicate.status, 400);
  assert.match((await duplicate.json()).error, /ISBN/);
});

test('searches, updates, and deletes a book', async () => {
  const search = await fetch(`${baseUrl}/api/books?search=테스트`);
  assert.equal((await search.json()).length, 1);
  const update = await fetch(`${baseUrl}/api/books/${createdId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: '대여 중' }),
  });
  assert.equal(update.status, 200);
  assert.equal((await update.json()).status, '대여 중');
  const remove = await fetch(`${baseUrl}/api/books/${createdId}`, { method: 'DELETE' });
  assert.equal(remove.status, 200);
  const missing = await fetch(`${baseUrl}/api/books/${createdId}`);
  assert.equal(missing.status, 404);
});

test('reports malformed JSON, validation errors, and unknown routes', async () => {
  const malformed = await fetch(`${baseUrl}/api/books`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
  });
  assert.equal(malformed.status, 400);
  const invalid = await fetch(`${baseUrl}/api/books`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: '' }),
  });
  assert.equal(invalid.status, 400);
  const unknown = await fetch(`${baseUrl}/api/not-real`);
  assert.equal(unknown.status, 404);
  const oversized = await fetch(`${baseUrl}/api/books`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'x'.repeat(1024 * 1024) }),
  });
  assert.equal(oversized.status, 413);
});
