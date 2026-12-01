# Node.js 프로젝트 관리 API

Node.js 기본 모듈만 사용해 만든 프로젝트 관리 REST API입니다. 프로젝트 등록, 조회, 수정, 삭제(CRUD)와 입력 검증, 일관된 오류 응답을 시연할 수 있습니다. 데이터는 `data/projects.json`에 저장되며 서버를 재시작해도 유지됩니다.

## 실행

Node.js 20 이상이 필요합니다.

```bash
npm start
npm test
```

서버 기본 주소는 `http://localhost:3000`이며, 포트는 `PORT` 환경 변수로 변경할 수 있습니다. 저장 파일은 실행 디렉터리 기준 `data/projects.json`에 생성됩니다.

## API

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/health` | 서버 상태 확인 |
| `GET` | `/api/projects` | 프로젝트 목록 조회 |
| `POST` | `/api/projects` | 프로젝트 등록 |
| `GET` | `/api/projects/:id` | 프로젝트 단건 조회 |
| `PATCH` | `/api/projects/:id` | 프로젝트 일부 수정 |
| `DELETE` | `/api/projects/:id` | 프로젝트 삭제 |

등록 요청 예시:

```bash
curl -i -X POST http://localhost:3000/api/projects \
  -H 'Content-Type: application/json' \
  -d '{"name":"웹 서버 과제","description":"Node.js CRUD API","status":"planned"}'
```

수정 및 조회에는 등록 응답의 `id`를 사용합니다.

```bash
curl -i http://localhost:3000/api/projects
curl -i -X PATCH http://localhost:3000/api/projects/PROJECT_ID \
  -H 'Content-Type: application/json' \
  -d '{"status":"in_progress"}'
curl -i -X DELETE http://localhost:3000/api/projects/PROJECT_ID
```

프로젝트 이름은 1~120자이며, 설명은 최대 2,000자입니다. 상태는 `planned`, `in_progress`, `completed` 중 하나입니다. 성공 응답은 `{ "data": ... }` 형식이고 오류 응답은 `{ "error": { "code": "...", "message": "..." } }` 형식입니다. 존재하지 않는 경로/데이터는 `404`, 잘못된 입력은 `400`, JSON이 아닌 요청 본문은 `415`, 1 MiB를 초과한 본문은 `413`을 반환합니다.

## 구조 및 데이터 설계

- `src/server.js`: HTTP 라우팅, 입력 검증, 상태 코드 및 오류 응답
- `src/store.js`: 파일 저장소, CRUD 작업의 순차 실행, 원자적 파일 교체
- `test/server.test.js`: API 동작과 오류 사례의 자동 테스트
- `data/projects.json`: 실행 중 생성되는 JSON 데이터 파일(버전 관리 제외)

프로젝트 레코드 필드는 `id`(UUID), `name`, `description`, `status`, `createdAt`, `updatedAt`입니다. 이 과제용 저장소는 JSON 파일 기반이며, 여러 서버 인스턴스의 동시 쓰기를 위한 데이터베이스 트랜잭션은 제공하지 않습니다. 실제 서비스로 확장할 때는 SQLite/PostgreSQL과 마이그레이션, 인증·인가, 운영 로그를 도입할 수 있습니다.

## 시연 영상 및 발표 보고서 준비

실제 실행 화면을 녹화해 `*.mp4`로 제출하세요. 아래 순서대로 시연하면 서버 실행, CRUD, 예외 처리를 모두 보여줄 수 있습니다.

1. `npm start`를 실행하고 `GET /health`가 `200`을 반환하는지 확인
2. `POST /api/projects`로 프로젝트를 등록하고 응답의 ID와 `201` 상태 확인
3. 목록/단건 `GET`으로 등록 내용 확인
4. `PATCH`로 상태를 변경하고 수정 결과 확인
5. 잘못된 JSON을 보내 `400` 오류 응답 확인
6. 존재하지 않는 ID를 조회해 `404` 확인
7. `DELETE` 후 목록이 비어 있는지 확인

`docs/project-report.pdf`에 프로젝트 개요, 시스템 아키텍처와 기술 스택, JSON 데이터 설계, CRUD 및 예외 처리 구현, 테스트 결과, 트러블슈팅, AI 활용 검증 기록, 회고와 향후 개선점을 담았습니다. 수정할 때는 `docs/project-report.html`을 편집한 뒤 Chromium에서 인쇄해 PDF를 다시 생성할 수 있습니다. 시연 영상은 실제 실행 화면을 직접 녹화해야 합니다. 자동 테스트 결과는 `npm test`로 재현할 수 있습니다.
