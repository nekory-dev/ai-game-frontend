// 화면에서 쓰는 t('키') 가 백엔드 문구 JSON 에 모두 있는지 검사 (백엔드 저장소가 옆에 있을 때만 수행)
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..');
const dir = process.env.UI_TEXT_DIR || path.resolve(root, '../ai-game-backend/src/main/resources/i18n/ko');
if (!fs.existsSync(dir)) {
  console.log('check:keys 건너뜀 (백엔드 문구 폴더 없음: ' + dir + ')');
  process.exit(0);
}
const have = new Set();
for (const f of fs.readdirSync(dir)) {
  if (f.endsWith('.json')) Object.keys(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).forEach((k) => have.add(k));
}
const missing = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'scripts'].includes(e.name) || e.name.startsWith('.')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name)) {
      const s = fs.readFileSync(p, 'utf8');
      for (const m of s.matchAll(/\b(?:t|tt)\(\s*['"`]([a-zA-Z0-9_.]+)['"`]/g)) if (!have.has(m[1])) missing.push(`${m[1]}  (${path.relative(root, p)})`);
    }
  }
};
walk(root);
if (missing.length) {
  console.error('백엔드 문구 JSON 에 없는 키:\n' + missing.join('\n'));
  process.exit(1);
}
console.log('check:keys 통과');
