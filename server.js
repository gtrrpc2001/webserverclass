const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createDatabase } = require('./database');

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_DB_FILE = path.join(__dirname, 'data', 'books.sqlite');
const DEFAULT_SEED_FILE = path.join(__dirname, 'data', 'books.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 1024 * 1024;
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { 'content-type': MIME_TYPES['.json'] });
  response.end(JSON.stringify(payload));
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      if (tooLarge) return;
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        tooLarge = true;
        reject(Object.assign(new Error('요청 본문은 1MB 이하여야 합니다.'), { statusCode: 413 }));
      }
    });
    request.on('end', () => {
      if (tooLarge) return;
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error('JSON 형식의 요청 본문이 필요합니다.'), { statusCode: 400 }));
      }
    });
    request.on('error', reject);
  });
}

function validateBook(input, existing, books) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return '도서 정보는 객체 형식이어야 합니다.';
  }

  const fields = ['title', 'author', 'isbn', 'category', 'status'];
  const unknownFields = Object.keys(input).filter((key) => !fields.includes(key));
  if (unknownFields.length) return `허용되지 않는 항목입니다: ${unknownFields.join(', ')}`;

  const book = { ...existing, ...input };
  for (const field of ['title', 'author', 'isbn', 'category']) {
    if (typeof book[field] !== 'string' || !book[field].trim()) {
      return `${field} 항목은 비어 있지 않은 문자열이어야 합니다.`;
    }
    book[field] = book[field].trim();
    if (book[field].length > 120) return `${field} 항목은 120자 이하여야 합니다.`;
  }
  if (!['대여 가능', '대여 중'].includes(book.status)) {
    return 'status는 "대여 가능" 또는 "대여 중"이어야 합니다.';
  }
  if (books.some((item) => item.isbn === book.isbn && item.id !== existing?.id)) {
    return '이미 등록된 ISBN입니다.';
  }
  return book;
}

function serveStatic(request, response, pathname) {
  const requestedPath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.resolve(PUBLIC_DIR, `.${requestedPath}`);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    sendJson(response, 404, { error: '요청한 페이지를 찾을 수 없습니다.' });
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJson(response, 404, { error: '요청한 페이지를 찾을 수 없습니다.' });
      return;
    }
    response.writeHead(200, {
      'content-type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream',
    });
    response.end(content);
  });
}

function createServer(options = {}) {
  const dbFile = path.resolve(options.dbFile || process.env.DB_FILE || DEFAULT_DB_FILE);
  const seedFile = options.seedFile === undefined
    ? (dbFile === DEFAULT_DB_FILE ? DEFAULT_SEED_FILE : null)
    : options.seedFile;
  const database = createDatabase(dbFile, seedFile);
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);

    try {
      if (!pathname.startsWith('/api/')) {
        serveStatic(request, response, pathname);
        return;
      }

      const bookMatch = pathname.match(/^\/api\/books(?:\/([^/]+))?$/);
      if (!bookMatch) {
        sendJson(response, 404, { error: '요청한 API를 찾을 수 없습니다.' });
        return;
      }

      const id = bookMatch[1];
      if (request.method === 'GET' && !id) {
        const search = (url.searchParams.get('search') || '').trim().toLocaleLowerCase();
        const books = database.listBooks().filter((book) =>
          [book.title, book.author, book.isbn, book.category]
            .some((value) => value.toLocaleLowerCase().includes(search)));
        sendJson(response, 200, books);
        return;
      }

      if (request.method === 'GET' && id) {
        const book = database.getBook(id);
        if (!book) {
          sendJson(response, 404, { error: '도서를 찾을 수 없습니다.' });
          return;
        }
        sendJson(response, 200, book);
        return;
      }

      if (request.method === 'POST' && !id) {
        const input = await readRequestBody(request);
        const book = validateBook(input, {
          status: input?.status ?? '대여 가능',
        }, database.listBooks());
        if (typeof book === 'string') {
          sendJson(response, 400, { error: book });
          return;
        }
        const created = { id: randomUUID(), ...book };
        sendJson(response, 201, database.insertBook(created));
        return;
      }

      if (request.method === 'PATCH' && id) {
        const existing = database.getBook(id);
        if (!existing) {
          sendJson(response, 404, { error: '수정할 도서를 찾을 수 없습니다.' });
          return;
        }
        const input = await readRequestBody(request);
        const updated = validateBook(input, existing, database.listBooks());
        if (typeof updated === 'string') {
          sendJson(response, 400, { error: updated });
          return;
        }
        sendJson(response, 200, database.updateBook({ ...updated, id }));
        return;
      }

      if (request.method === 'DELETE' && id) {
        const deleted = database.deleteBook(id);
        if (!deleted) {
          sendJson(response, 404, { error: '삭제할 도서를 찾을 수 없습니다.' });
          return;
        }
        sendJson(response, 200, { message: '도서가 삭제되었습니다.', book: deleted });
        return;
      }

      sendJson(response, 405, { error: '지원하지 않는 HTTP 메서드입니다.' });
    } catch (error) {
      if (!response.headersSent && !response.destroyed) {
        sendJson(response, error.statusCode || 500, {
          error: error.statusCode ? error.message : '서버 내부 오류가 발생했습니다.',
        });
      }
      if (!error.statusCode) console.error(error);
    }
  });
  server.on('close', () => database.close());
  return server;
}

if (require.main === module) {
  createServer().listen(PORT, () => {
    console.log(`도서 관리 서버가 http://localhost:${PORT} 에서 실행 중입니다.`);
  });
}

module.exports = { createServer, validateBook };
