const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { ProjectStore } = require('../src/store');
const { createServer } = require('../src/server');

async function startTestServer(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'webserverclass-'));
  const server = createServer({
    store: new ProjectStore(path.join(directory, 'projects.json')),
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await rm(directory, { recursive: true, force: true });
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test('supports the project CRUD lifecycle and persists records', async (t) => {
  const baseUrl = await startTestServer(t);
  const createdResponse = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Course API', description: 'Initial version' }),
  });
  assert.equal(createdResponse.status, 201);
  const { data: created } = await createdResponse.json();
  assert.equal(created.name, 'Course API');
  assert.equal(created.status, 'planned');
  assert.equal(createdResponse.headers.get('location'), `/api/projects/${created.id}`);

  const readResponse = await fetch(`${baseUrl}/api/projects/${created.id}`);
  assert.equal((await readResponse.json()).data.id, created.id);

  const updatedResponse = await fetch(`${baseUrl}/api/projects/${created.id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'in_progress' }),
  });
  assert.equal(updatedResponse.status, 200);
  assert.equal((await updatedResponse.json()).data.status, 'in_progress');

  const listResponse = await fetch(`${baseUrl}/api/projects`);
  assert.equal((await listResponse.json()).data.length, 1);

  const deletedResponse = await fetch(`${baseUrl}/api/projects/${created.id}`, { method: 'DELETE' });
  assert.equal(deletedResponse.status, 204);
  assert.equal((await (await fetch(`${baseUrl}/api/projects`)).json()).data.length, 0);
});

test('keeps project data when the store is reopened', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'webserverclass-'));
  const filePath = path.join(directory, 'projects.json');
  t.after(() => rm(directory, { recursive: true, force: true }));

  const created = await new ProjectStore(filePath).create({
    name: 'Persistent project',
    description: '',
    status: 'planned',
  });
  assert.deepEqual(await new ProjectStore(filePath).list(), [created]);
});

test('returns clear errors for invalid input and missing resources', async (t) => {
  const baseUrl = await startTestServer(t);
  const invalidResponse = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: '  ' }),
  });
  assert.equal(invalidResponse.status, 400);
  assert.equal((await invalidResponse.json()).error.code, 'invalid_name');

  const malformedResponse = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{',
  });
  assert.equal(malformedResponse.status, 400);
  assert.equal((await malformedResponse.json()).error.code, 'invalid_json');

  const missingResponse = await fetch(`${baseUrl}/api/projects/not-a-project`);
  assert.equal(missingResponse.status, 404);
  assert.equal((await missingResponse.json()).error.code, 'not_found');

  const routeResponse = await fetch(`${baseUrl}/missing`);
  assert.equal(routeResponse.status, 404);
  assert.equal((await routeResponse.json()).error.code, 'not_found');
});

test('enforces JSON content type and request body size', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'webserverclass-'));
  const server = createServer({
    store: new ProjectStore(path.join(directory, 'projects.json')),
    maxBodyBytes: 16,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await rm(directory, { recursive: true, force: true });
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const contentTypeResponse = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    body: 'name=project',
  });
  assert.equal(contentTypeResponse.status, 415);

  const oversizedResponse = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'project' }),
  });
  assert.equal(oversizedResponse.status, 413);
  assert.equal((await oversizedResponse.json()).error.code, 'payload_too_large');
});
