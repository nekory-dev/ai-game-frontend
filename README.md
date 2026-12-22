# ai-game-frontend

[English](#english) | [한국어](#한국어) | [日本語](README.ja.md)

## English

Portfolio excerpt of the web client for a text-based narrative game ([`ai-game-backend`](https://github.com/nekory-dev/ai-game-backend)).
It is a curated excerpt of a private production codebase. Names, texts and data are fictional placeholders, and the
production title/splash visuals and artwork are intentionally replaced by simple stand-ins.

Stack: React 19, TypeScript, Vite, Tailwind-style utility classes, nginx for serving.

### What this repository demonstrates

- **A client with no wording of its own.** Every visible string comes from the server by key (`ui/textStore`, `ui/TextGate`).
  `npm run check:text` fails if hard-coded screen text appears in migrated files, and `npm run check:keys` fails if a used key is missing on the server.
- **A bundle leak guard.** `npm run check:secrets` builds the app and fails if any hidden-content marker or admin-only route appears in the shipped files.
- **Server-driven game state.** `hooks/useServerGame` derives the whole screen from the server view; the client never decides what is unlocked.
- **Separate admin bundle** (`admin/`), account, shop and API-key screens, device/session sync, update banner (`update/`).
- **Developer tools** (account-gated): request inspector and a character settings view that also shows AI-only notes.

### Run

```bash
npm ci
npm run dev        # expects the backend on :3001
npm run check:text
npm run check:secrets
```

### License

All rights reserved. Published for viewing only, see `LICENSE`.

## 한국어

텍스트 서사 게임 웹 클라이언트의 **포트폴리오용 발췌본**입니다. 이름, 문구, 데이터는 가상 샘플이고, 운영의 타이틀 연출과 그림은
단순한 대체 화면으로 바꿨습니다.

핵심: 화면 글자를 전부 서버가 키로 내려주는 구조와 이를 지키는 검사(`check:text`, `check:keys`), 배포 파일에 숨김 요소가 섞이지 않는지 보는
번들 검사(`check:secrets`), 서버 상태로 화면을 만드는 훅, 별도 관리자 번들, 개발자 도구.

실행: `npm ci`, `npm run dev`(백엔드 3001 포트 필요). 라이선스: 모든 권리 보유, 열람 전용 (`LICENSE`).
