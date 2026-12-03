const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

function createDatabase(filePath, seedFile) {
  const isNewDatabase = !fs.existsSync(filePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });

  const database = new Database(filePath);
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS books (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        author TEXT NOT NULL,
        isbn TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('대여 가능', '대여 중'))
      )
    `);

    if (isNewDatabase && seedFile && fs.existsSync(seedFile)) {
      const books = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
      if (!Array.isArray(books)) {
        throw new Error('도서 초기 데이터 형식이 올바르지 않습니다.');
      }
      const insert = database.prepare(`
        INSERT INTO books (id, title, author, isbn, category, status)
        VALUES (@id, @title, @author, @isbn, @category, @status)
      `);
      database.transaction((initialBooks) => {
        for (const book of initialBooks) insert.run(book);
      })(books);
    }
  } catch (error) {
    database.close();
    throw error;
  }

  const selectBook = database.prepare(`
    SELECT id, title, author, isbn, category, status
    FROM books WHERE id = ?
  `);
  const selectBooks = database.prepare(`
    SELECT id, title, author, isbn, category, status
    FROM books ORDER BY rowid
  `);
  const insertBook = database.prepare(`
    INSERT INTO books (id, title, author, isbn, category, status)
    VALUES (@id, @title, @author, @isbn, @category, @status)
  `);
  const updateBook = database.prepare(`
    UPDATE books
    SET title = @title, author = @author, isbn = @isbn,
        category = @category, status = @status
    WHERE id = @id
  `);
  const deleteBook = database.prepare('DELETE FROM books WHERE id = ?');

  return {
    listBooks: () => selectBooks.all(),
    getBook: (id) => selectBook.get(id),
    insertBook: (book) => {
      insertBook.run(book);
      return selectBook.get(book.id);
    },
    updateBook: (book) => {
      updateBook.run(book);
      return selectBook.get(book.id);
    },
    deleteBook: (id) => {
      const book = selectBook.get(id);
      if (!book) return undefined;
      deleteBook.run(id);
      return book;
    },
    close: () => database.close(),
  };
}

module.exports = { createDatabase };
