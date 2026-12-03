const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const outputDirectory = path.join(root, 'dist');
fs.mkdirSync(outputDirectory, { recursive: true });

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} 종료 코드 ${result.status}\n${result.stderr || result.stdout}`);
  }
  return result.stdout.trim();
}

function findFont() {
  const result = spawnSync('fc-match', ['-f', '%{file}', ':lang=ko'], { encoding: 'utf8' });
  if (!result.error && result.status === 0 && result.stdout.trim()) return result.stdout.trim();
  throw new Error('한국어 글꼴을 찾지 못했습니다. fonts-noto-cjk 패키지를 설치해 주세요.');
}

function drawText(file, x, y, size, color, start, end, extra = '') {
  return `drawtext=fontfile='${FONT}':textfile='${file}':x=${x}:y=${y}:fontsize=${size}:fontcolor=${color}:line_spacing=12${extra}:enable='between(t,${start},${end})'`;
}

function textFile(directory, name, content) {
  const file = path.join(directory, name);
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

async function waitForServer(url, child) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (child.exitCode !== null) throw new Error('시연 서버가 시작 중 종료되었습니다.');
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('시연 서버가 시간 내에 시작되지 않았습니다.');
}

async function buildVideo() {
  const workDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'book-demo-'));
  const dbFile = path.join(workDirectory, 'books.sqlite');

  const { createServer } = require('../server');
  const server = createServer({ dbFile, seedFile: path.join(root, 'data', 'books.json') });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const scenes = [];
  const addScene = (title, detail, output) => scenes.push({ title, detail, output });
  let created;

  try {
    const rootResponse = await fetch(baseUrl);
    const initialResponse = await fetch(`${baseUrl}/api/books`);
    const initialBooks = await initialResponse.json();
    addScene('책뜰 | 도서 관리 시스템', 'Node.js로 구현한 도서 등록 · 조회 · 수정 · 삭제 웹 프로젝트', '프로젝트 소개');
    addScene('1. 서버 실행 확인', `HTTP 서버 실행 중 · ${baseUrl}\nGET /                    → ${rootResponse.status} OK\nGET /api/books    → ${initialResponse.status} OK · ${initialBooks.length}권`, '서버 실행 확인');

    const payload = {
      title: '모던 자바스크립트',
      author: '홍길동',
      isbn: '9781234567890',
      category: '프로그래밍',
      status: '대여 가능',
    };
    const createResponse = await fetch(`${baseUrl}/api/books`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
    created = await createResponse.json();
    addScene('2. 도서 등록 · CREATE', `POST /api/books     → ${createResponse.status} Created\n${JSON.stringify(payload, null, 2)}`, '도서 등록');

    const searchResponse = await fetch(`${baseUrl}/api/books?search=모던`);
    const searchResult = await searchResponse.json();
    addScene('3. 검색 · READ', `GET /api/books?search=모던   → ${searchResponse.status} OK\n검색 결과 ${searchResult.length}권 · ${searchResult[0]?.title}`, '검색과 목록 조회');

    const updateResponse = await fetch(`${baseUrl}/api/books/${created.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: '대여 중' }),
    });
    const updated = await updateResponse.json();
    addScene('4. 대여 상태 수정 · UPDATE', `PATCH /api/books/${created.id.slice(0, 8)}…   → ${updateResponse.status} OK\n대여 상태: ${updated.status}`, '도서 수정');

    const duplicateResponse = await fetch(`${baseUrl}/api/books`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    });
    const malformedResponse = await fetch(`${baseUrl}/api/books`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
    });
    const missingResponse = await fetch(`${baseUrl}/api/books/not-found`);
    const duplicateError = await duplicateResponse.json();
    addScene('5. 예외 처리와 오류 응답', `중복 ISBN       → ${duplicateResponse.status} · ${duplicateError.error}\n잘못된 JSON     → ${malformedResponse.status} Bad Request\n없는 도서 조회 → ${missingResponse.status} Not Found`, '예외 처리');

    const deleteResponse = await fetch(`${baseUrl}/api/books/${created.id}`, { method: 'DELETE' });
    const remainingResponse = await fetch(`${baseUrl}/api/books`);
    const remaining = await remainingResponse.json();
    addScene('6. 도서 삭제 · DELETE', `DELETE /api/books/${created.id.slice(0, 8)}…   → ${deleteResponse.status} OK\n삭제 후 목록: ${remaining.length}권 · 기존 데이터 유지`, '도서 삭제');

    const tests = run('npm', ['test']);
    const summary = tests.split('\n').filter((line) => /ℹ (tests|pass|fail) /.test(line)).join('  ·  ');
    addScene('7. 자동 테스트 결과', 'npm test\n' + (summary || '모든 서버 및 CRUD 테스트 통과'), '테스트 결과');

    const font = findFont();
    const durationPerScene = 6;
    const filters = [
      'drawbox=x=0:y=0:w=iw:h=86:color=0x302853:t=fill',
      'drawbox=x=100:y=154:w=1080:h=438:color=white@0.94:t=fill',
      `drawtext=fontfile='${font}':text='BOOKTTEUL  /  LIBRARY MANAGEMENT':x=50:y=30:fontsize=20:fontcolor=white`,
      `drawtext=fontfile='${font}':text='NODE.JS  •  HTTP API  •  SQLITE DATABASE':x=830:y=37:fontsize=13:fontcolor=0xd6d0ff`,
    ];
    for (let index = 0; index < scenes.length; index += 1) {
      const scene = scenes[index];
      const start = index * durationPerScene;
      const end = start + durationPerScene;
      const titleFile = textFile(workDirectory, `title-${index}.txt`, scene.title);
      const detailFile = textFile(workDirectory, `detail-${index}.txt`, scene.detail);
      const labelFile = textFile(workDirectory, `label-${index}.txt`, scene.output.toUpperCase());
      filters.push(drawText(labelFile, 138, 187, 13, '#7565df', start, end));
      filters.push(drawText(titleFile, 138, 231, 30, '#302853', start, end));
      filters.push(drawText(detailFile, 138, 301, 19, '#34394a', start, end, ':box=1:boxcolor=0xf8f8fc:boxborderw=18'));
      filters.push(`drawtext=fontfile='${font}':text='${String(index + 1).padStart(2, '0')} / ${scenes.length}':x=1120:y=625:fontsize=16:fontcolor=0x7565df:enable='between(t,${start},${end})'`);
      filters.push(`drawtext=fontfile='${font}':text='CRUD · 입력 검증 · HTTP 오류 처리':x=50:y=672:fontsize=15:fontcolor=0x858a9b:enable='between(t,${start},${end})'`);
    }

    const output = path.join(outputDirectory, '책뜰_시연영상.mp4');
    run('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', `color=c=0xf6f7fb:s=1280x720:r=25:d=${scenes.length * durationPerScene}`,
      '-vf', filters.join(','),
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      output,
    ]);
    console.log(`시연 영상 생성: ${output}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(workDirectory, { recursive: true, force: true });
  }
}

async function main() {
  const ffmpeg = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (ffmpeg.error || ffmpeg.status !== 0) {
    throw new Error('시연 영상 생성을 위해 ffmpeg를 설치해 주세요.');
  }

  run('python3', [path.join(__dirname, 'generate-report.py')]);
  await buildVideo();
  const archive = path.join(outputDirectory, '책뜰_프로젝트_소스.zip');
  run('zip', [
    '-q', '-r', archive, '.',
    '-x', '.git/*', 'node_modules/*', 'dist/*', 'data/books.sqlite*', '*/.DS_Store',
  ]);
  console.log(`소스 압축파일 생성: ${archive}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
