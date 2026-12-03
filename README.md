# 책뜰 - 도서 관리 시스템

Node.js HTTP 서버와 SQLite 데이터베이스(`better-sqlite3`)를 사용하는 한국어 도서 관리 프로젝트입니다. CRUD 웹 화면과 JSON REST API를 제공합니다.

## 실행

```bash
npm install
npm start
```

브라우저에서 <http://localhost:3000>을 엽니다. 포트는 `PORT=4000 npm start`처럼, SQLite 파일 경로는 `DB_FILE=/path/to/books.sqlite npm start`처럼 지정할 수 있습니다. 기본 실행 시 `data/books.sqlite`를 생성하고, 최초 생성 때 `data/books.json`의 샘플 도서를 한 번 가져옵니다.

## 기능

- 도서 목록·검색, 등록, 수정, 삭제
- 도서명·저자·ISBN·카테고리·대여 상태 입력과 입력값 검증
- ISBN 중복 방지, JSON 요청 구문 오류 및 존재하지 않는 도서에 명확한 HTTP 오류 응답
- SQLite 영구 저장, 고유 제약 조건 및 대여 상태 제약
- 반응형 화면과 등록 도서·대여 가능·대여 중 요약 표시

## API

| 메서드 | 경로 | 설명 |
|---|---|---|
| `GET` | `/api/books?search=검색어` | 도서 목록 또는 검색 |
| `GET` | `/api/books/:id` | 도서 한 권 조회 |
| `POST` | `/api/books` | 도서 등록, 성공 시 `201` |
| `PATCH` | `/api/books/:id` | 도서 정보 일부/전체 수정 |
| `DELETE` | `/api/books/:id` | 도서 삭제 |

등록 요청 예:

```json
{
  "title": "모던 자바스크립트",
  "author": "홍길동",
  "isbn": "9781234567890",
  "category": "프로그래밍",
  "status": "대여 가능"
}
```

## 데이터 구조

도서 테이블은 `id`(UUID 문자열 기본 키), `title`, `author`, `isbn`, `category`, `status` 필드로 구성합니다. ISBN은 중복될 수 없고, 대여 상태는 `대여 가능` 또는 `대여 중`으로 제한합니다. 상세 스키마는 `docs/report.md`의 데이터 설계 절에 정리했습니다.

## 테스트

Node.js 내장 테스트 러너로 서버, CRUD, 검색 및 예외 응답을 검증합니다.

```bash
npm test
```

## 제출용 자료

- [프로젝트 보고서 원고](docs/report.md)
- [시연 시나리오](docs/demo-script.md)

보고서 PDF, API 요청·응답을 실제로 시연하는 MP4, 소스 ZIP을 생성하려면 `npm run deliverables`를 실행합니다. PDF 생성에는 `python3 -m pip install -r requirements-deliverables.txt`, 영상 인코딩에는 시스템의 `ffmpeg`가 필요합니다. 영상은 실제 서버를 실행해 CRUD와 오류 응답을 검증하면서 자막형 발표 화면을 만듭니다. 음성 설명이 필요한 과제라면 제공된 시나리오를 참고해 본인 목소리로 녹화 내용을 보완하세요.
