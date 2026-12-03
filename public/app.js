const list = document.querySelector('#book-list');
const dialog = document.querySelector('#book-dialog');
const form = document.querySelector('#book-form');
const search = document.querySelector('#search');
let books = [];
let toastTimer;

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json', ...options.headers },
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || '요청을 처리하지 못했습니다.');
  return payload;
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600);
}

function renderBooks() {
  list.replaceChildren();
  for (const book of books) {
    const row = document.createElement('tr');
    const info = document.createElement('td');
    const name = document.createElement('div');
    name.className = 'book-name';
    name.textContent = book.title;
    const author = document.createElement('div');
    author.className = 'book-author';
    author.textContent = book.author;
    info.append(name, author);

    const isbn = document.createElement('td');
    isbn.textContent = book.isbn;
    const categoryCell = document.createElement('td');
    const category = document.createElement('span');
    category.className = 'category';
    category.textContent = book.category;
    categoryCell.append(category);
    const statusCell = document.createElement('td');
    const status = document.createElement('span');
    status.className = `status${book.status === '대여 중' ? ' borrowed' : ''}`;
    status.textContent = book.status;
    statusCell.append(status);

    const actions = document.createElement('td');
    actions.className = 'row-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = '수정';
    edit.setAttribute('aria-label', `${book.title} 수정`);
    edit.addEventListener('click', () => openDialog(book));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-button';
    remove.textContent = '삭제';
    remove.setAttribute('aria-label', `${book.title} 삭제`);
    remove.addEventListener('click', () => deleteBook(book));
    actions.append(edit, remove);
    row.append(info, isbn, categoryCell, statusCell, actions);
    list.append(row);
  }

  document.querySelector('#total-count').textContent = books.length;
  document.querySelector('#available-count').textContent =
    books.filter((book) => book.status === '대여 가능').length;
  document.querySelector('#borrowed-count').textContent =
    books.filter((book) => book.status === '대여 중').length;
  document.querySelector('#empty-state').hidden = books.length > 0;
  document.querySelector('#result-count').textContent = `총 ${books.length}권`;
}

async function loadBooks() {
  books = await request(`/api/books?search=${encodeURIComponent(search.value)}`);
  renderBooks();
}

function openDialog(book) {
  form.reset();
  document.querySelector('#form-error').textContent = '';
  document.querySelector('#book-id').value = book?.id || '';
  document.querySelector('#dialog-title').textContent = book ? '도서 정보 수정' : '새 도서 등록';
  if (book) {
    for (const field of ['title', 'author', 'isbn', 'category', 'status']) {
      form.elements[field].value = book[field];
    }
  }
  dialog.showModal();
  form.elements.title.focus();
}

async function deleteBook(book) {
  if (!window.confirm(`"${book.title}" 도서를 삭제할까요?`)) return;
  try {
    await request(`/api/books/${encodeURIComponent(book.id)}`, { method: 'DELETE' });
    await loadBooks();
    showToast('도서가 삭제되었습니다.');
  } catch (error) {
    showToast(error.message);
  }
}

document.querySelector('#add-book').addEventListener('click', () => openDialog());
document.querySelector('#close-dialog').addEventListener('click', () => dialog.close());
document.querySelector('#cancel-dialog').addEventListener('click', () => dialog.close());
search.addEventListener('input', () => {
  loadBooks().catch((error) => showToast(error.message));
});
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.querySelector('#book-id').value;
  const payload = Object.fromEntries(new FormData(form).entries());
  delete payload.id;
  try {
    await request(id ? `/api/books/${encodeURIComponent(id)}` : '/api/books', {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });
    dialog.close();
    await loadBooks();
    showToast(id ? '도서 정보가 수정되었습니다.' : '새 도서가 등록되었습니다.');
  } catch (error) {
    document.querySelector('#form-error').textContent = error.message;
  }
});

loadBooks().catch((error) => showToast(error.message));
