#!/usr/bin/env node
// 배포 파일(dist/, public/)에 스토리 비밀이 있으면 실패 종료(1). 게임 데이터와 잠긴 내용은 서버에만 둬야 하며, 프론트엔드 유입을 차단.
// 실행: npm run check:secrets (npm run build 이후 대상 검사).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dirs = ['dist', 'public'].map(d => path.join(root, d)).filter(d => fs.existsSync(d));

// 배포 파일에 노출 금지 단어. 영문은 단어 단위로만 일치, 한글은 앞에 다른 한글 음절이 없을 때만 일치 (예: 일반 단어 속 글자는 이름으로 보지 않음).
const FORBIDDEN = [
  /\bNoa\b/, /\bN0-A\b/, /\bR1A\b/, /\bEcho\b/, /\bEVE_/,
  /\bQuill\b/, /\bR2-M\b/, /\bR2M\b/,
  /ROWAN_LOVER/, /ARCHIVE_REVEALED/, /THE HARBOR CONSPIRACY/, /SYSTEM_OVERRIDE_COMPLETE/, /더 하버/,
];

// 모든 플레이어에게 의도적으로 노출하는 문구 (잠긴 캐릭터 티저). 검색 전에 제거.
const ALLOWED = [
  '[ N0-A ]',
  'FATAL_ERROR: C.P. SYSTEM OVERRIDE BY [ N0-A ]. UNAUTHORIZED ACCESS DETECTED.',
  'FATAL_ERROR: C.P. SYSTEM OVERRIDE BY [ N0-A ]',
  'WARNING: N0-A NEURAL MIGRATION BLOCKED.',
  'WARNING: N0-A OVERRIDE',
];

// 게임 화면 파일에 있으면 안 되는 관리자 흔적: 관리자 API 경로, 관리자 세션 쿠키 이름, 관리자 주소
const ADMIN_MARKERS = [/\/api\/admin/, /cp_admin/, /admin\.example\./];

// 대상 디렉터리의 모든 파일 수집
const files = [];
const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => (e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))));
dirs.forEach(walk);

// 파일명, 소스맵, 본문 순으로 검사
const problems = [];
for (const file of files) {
  const rel = path.relative(root, file);
  for (const w of FORBIDDEN) if (w.test(rel)) problems.push(`${rel}: file name matches ${w}`);
  // 모자이크 없는 타이틀 포스터는 해금된 계정에게만 백엔드가 내려주므로 배포 파일에 있으면 안 된다 (프런트에는 모자이크가 구워진 poster-mosaic.webp 만 둔다)
  if (/poster-clear/.test(rel)) problems.push(`${rel}: the unmasked title poster must not be shipped`);
  // 시작 화면의 실내 그림과 라이브2D 영상은 해금된 계정만 백엔드에서 받는다 (번들에 있으면 안 된다)
  if (/(indoor|live2d)/i.test(rel) && /\.(webp|jpe?g|png|mp4)$/i.test(rel)) problems.push(`${rel}: the locked splash media must not be shipped`);
  if (/\.(map)$/.test(file)) problems.push(`${rel}: source map shipped`);
  if (!/\.(js|css|html|json|svg|txt|webmanifest)$/.test(file)) continue;
  let text = fs.readFileSync(file, 'utf8');
  // 관리자 화면 코드는 관리자 진입점(dist/admin/, assets/admin-*)에만 있어야 한다. 게임 화면 파일에 관리자 경로나 주소가 보이면 실패.
  if (!/^dist\/admin\//.test(rel) && !/^dist\/assets\/admin-/.test(rel)) {
    for (const w of ADMIN_MARKERS) if (w.test(text)) problems.push(`${rel}: game file mentions the admin screen ${w}`);
  }
  for (const a of ALLOWED) text = text.split(a).join('');
  for (const w of FORBIDDEN) {
    const m = w.exec(text);
    if (m) problems.push(`${rel}: ${w} ... ${text.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, ' ')}`);
  }
}

// 위반이 있으면 목록 출력 후 종료 코드 1
if (problems.length) {
  console.error(`Secrets found in shipped files (${problems.length}):\n` + problems.map(p => ' - ' + p).join('\n'));
  process.exit(1);
}
console.log(`OK: ${files.length} shipped files checked, no story secrets.`);
