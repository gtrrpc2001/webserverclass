const http = require('node:http');
const { ProjectStore } = require('./store');

const STATUSES = new Set(['planned', 'in_progress', 'completed']);
const ALLOWED_FIELDS = new Set(['name', 'description', 'status']);

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function validateProject(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ApiError(400, 'invalid_body', 'Request body must be a JSON object.');
  }

  const keys = Object.keys(input);
  if (keys.some((key) => !ALLOWED_FIELDS.has(key))) {
    throw new ApiError(400, 'invalid_fields', 'Only name, description, and status are allowed.');
  }
  if (partial && keys.length === 0) {
    throw new ApiError(400, 'empty_update', 'Provide at least one field to update.');
  }

  const fields = {};
  if (!partial || Object.hasOwn(input, 'name')) {
    if (typeof input.name !== 'string' || input.name.trim().length === 0 || input.name.trim().length > 120) {
      throw new ApiError(400, 'invalid_name', 'Name must contain 1 to 120 characters.');
    }
    fields.name = input.name.trim();
  }
  if (Object.hasOwn(input, 'description')) {
    if (typeof input.description !== 'string' || input.description.length > 2000) {
      throw new ApiError(400, 'invalid_description', 'Description must be a string of at most 2000 characters.');
    }
    fields.description = input.description.trim();
  } else if (!partial) {
    fields.description = '';
  }
  if (Object.hasOwn(input, 'status')) {
    if (!STATUSES.has(input.status)) {
      throw new ApiError(400, 'invalid_status', 'Status must be planned, in_progress, or completed.');
    }
    fields.status = input.status;
  } else if (!partial) {
    fields.status = 'planned';
  }

  return fields;
}

async function readJsonBody(request, maxBodyBytes) {
  const contentType = request.headers['content-type'] || '';
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    throw new ApiError(415, 'unsupported_media_type', 'Content-Type must be application/json.');
  }

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > maxBodyBytes) {
      throw new ApiError(413, 'payload_too_large', 'Request body exceeds the allowed size.');
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, 'invalid_json', 'Request body must contain valid JSON.');
  }
}

function createServer({ store = new ProjectStore(), maxBodyBytes = 1024 * 1024 } = {}) {
  return http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const pathname = url.pathname;

      if (request.method === 'GET' && pathname === '/health') {
        return sendJson(response, 200, { status: 'ok' });
      }

      if (pathname === '/api/projects') {
        if (request.method === 'GET') {
          return sendJson(response, 200, { data: await store.list() });
        }
        if (request.method === 'POST') {
          const fields = validateProject(await readJsonBody(request, maxBodyBytes));
          const project = await store.create(fields);
          response.setHeader('location', `/api/projects/${project.id}`);
          return sendJson(response, 201, { data: project });
        }
      }

      const itemMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
      if (itemMatch) {
        let id;
        try {
          id = decodeURIComponent(itemMatch[1]);
        } catch {
          throw new ApiError(400, 'invalid_id', 'Project ID is malformed.');
        }

        if (request.method === 'GET') {
          const project = await store.get(id);
          if (!project) throw new ApiError(404, 'not_found', 'Project was not found.');
          return sendJson(response, 200, { data: project });
        }
        if (request.method === 'PATCH') {
          const fields = validateProject(await readJsonBody(request, maxBodyBytes), { partial: true });
          const project = await store.update(id, fields);
          if (!project) throw new ApiError(404, 'not_found', 'Project was not found.');
          return sendJson(response, 200, { data: project });
        }
        if (request.method === 'DELETE') {
          if (!(await store.delete(id))) throw new ApiError(404, 'not_found', 'Project was not found.');
          response.writeHead(204);
          return response.end();
        }
      }

      throw new ApiError(404, 'not_found', 'Route was not found.');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 500;
      const code = error instanceof ApiError ? error.code : 'internal_server_error';
      const message = error instanceof ApiError ? error.message : 'An unexpected error occurred.';
      return sendJson(response, status, { error: { code, message } });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => {
    console.log(`Project API listening on http://localhost:${port}`);
  });
}

module.exports = { createServer };
