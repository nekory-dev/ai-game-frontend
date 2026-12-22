/**
 * 화면 글자 검사: 서버 권위 원칙에 따라 화면 코드에는 글자가 없어야 한다 (글자는 서버가 키로 내려준다).
 *
 * 이전을 마친 파일 목록(MIGRATED)의 모든 화면 글자를 검사한다. 위반 = 아래 중 하나.
 *  - JSX 본문 텍스트에 글자(한글, 영문)가 있음 ({t('키')} 로 바꿀 것)
 *  - JSX 속성 placeholder, title, aria-label, alt, label 의 문자열에 글자가 있음
 *  - 문자열 리터럴에 한글이 있음 (주석은 제외)
 * 기호와 숫자만 있는 텍스트(✕, ◉ 등)는 허용한다. 이전 단계마다 MIGRATED 를 늘리고, 전부 끝나면 전체 검사로 바꾼다.
 *
 * 사용: node scripts/check-ui-text.mjs            (MIGRATED 검사, 위반이 있으면 종료 코드 1)
 *       node scripts/check-ui-text.mjs --list 파일  (파일의 위반 목록만 출력, 이전 작업용)
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const MIGRATED = [
  'shop/OwnKeyModal.tsx',
  'auth/AuthScreen.tsx',
  'auth/InviteScreen.tsx',
  'auth/InviteCodeInput.tsx',
  'components/TitleScreen.tsx',
  'components/LoadingOverlay.tsx',
  'components/SplashScreen.tsx',
  'components/IndoorSplash.tsx',
  'components/Live2dSplash.tsx',
  'components/CpLogo.tsx',
  'components/SaveLoadScreen.tsx',
  'ui/',
  'components/NoaMascot.tsx',
  'components/StatusBlockView.tsx',
  'App.tsx',
  'api/gameApi.ts',
  'components/AccountSettings.tsx',
  'components/LanguageSelect.tsx',
  'hooks/useServerGame.ts',
  'auth/useAccountLanguageSync.ts',
  'components/ChatMessage.tsx',
  'components/CreditBadge.tsx',
  'components/CustomNPCCreator.tsx',
  'components/DevTurnMonitor.tsx',
  'components/ExtraNPCManual.tsx',
  'components/GalleryDisplay.tsx',
  'components/LoreCatalogue.tsx',
  'components/NPCDisplay.tsx',
  'components/NPCManual.tsx',
  'components/PlayerSetup.tsx',
  'components/ProfileCard.tsx',
  'components/RelationshipDisplay.tsx',
  'components/StatusDisplay.tsx',
  'components/SystemModal.tsx',
  'components/UpdateBanner.tsx',
  'shop/ShopScreen.tsx',
];

const TEXT_ATTRS = new Set(['placeholder', 'title', 'aria-label', 'alt', 'label']);
const TEXT_PROPS = new Set(['label', 'title', 'text', 'message', 'description', 'placeholder', 'tooltip', 'subtitle', 'caption', 'heading', 'hint']);
const HANGUL = /[가-힣]/;
/** toLocaleString('ko-KR') 같은 로케일 코드는 글자가 아니다 */
const LOCALE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
const LETTER = /[A-Za-z가-힣]/;
/** &gt; 같은 HTML 엔터티는 글자가 아니다 */
const stripEntities = (t) => t.replace(/&[a-z]+;|&#\d+;/gi, '');
/** Tailwind 클래스 모음 (소문자와 하이픈, 대괄호 값) */
const CLASSNAMES = /^[a-z0-9\-\[\]#.\/%:_ ]+$/;

function violationsOf(file) {
  const source = fs.readFileSync(file, 'utf8');
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const add = (node, why, text) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${file}:${line + 1}: ${why}: ${text.replace(/\s+/g, ' ').trim().slice(0, 70)}`);
  };
  /** 노드가 속한 가장 가까운 JSX 맥락: 'child'(본문 표현식), 'text-attr'(글자 속성), 'other'(className, 경로 등 글자가 아닌 속성, <style> 안), null(JSX 밖) */
  const jsxContext = (node) => {
    for (let n = node.parent; n; n = n.parent) {
      if (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) return null;   // 함수 안의 문장은 JSX 표현식이 아니다
      if (ts.isJsxAttribute(n)) return TEXT_ATTRS.has(n.name.getText()) ? 'text-attr' : 'other';
      if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === 'style') return 'other';
      if (ts.isJsxExpression(n)) {
        if (ts.isJsxAttribute(n.parent)) return TEXT_ATTRS.has(n.parent.name.getText()) ? 'text-attr' : 'other';
        if (ts.isJsxElement(n.parent) && n.parent.openingElement.tagName.getText() === 'style') return 'other';
        return 'child';
      }
    }
    return null;
  };
  /** 비교 연산(=== 등)의 피연산자인 문자열은 화면 글자가 아니라 상태 값이다 */
  const isComparisonOperand = (node) => ts.isBinaryExpression(node.parent)
    && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(node.parent.operatorToken.kind);
  /** t('키') 또는 tt('키', '대체 키') 의 인자(조건식 포함)인 문자열은 글자가 아니라 문구 키다 */
  const isTextKeyArg = (node) => {
    let n = node;
    while (n.parent && (ts.isConditionalExpression(n.parent) || ts.isParenthesizedExpression(n.parent))) n = n.parent;
    return ts.isCallExpression(n.parent) && ['t', 'tt'].includes(n.parent.expression.getText()) && n.parent.arguments.includes(n);
  };
  /** 화면 글자가 아니라 논리에 쓰는 한글 값: 비교 연산자 피연산자, includes 등 매칭 호출의 인자, switch case, value 속성 (서버와 주고받는 값) */
  const isLogicValue = (node) => {
    let n = node;
    while (n.parent && (ts.isParenthesizedExpression(n.parent) || ts.isConditionalExpression(n.parent))) n = n.parent;
    const p = n.parent;
    if (!p) return false;
    if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(p.operatorToken.kind)) return true;
    if (ts.isCaseClause(p)) return true;
    if (ts.isCallExpression(p) && p.arguments[0] === n && /\.(includes|startsWith|endsWith|indexOf|test|match|has|get)$/.test(p.expression.getText())) return true;
    if (ts.isJsxAttribute(p) && ['value', 'defaultValue'].includes(p.name.getText())) return true;
    if (ts.isJsxExpression(p) && ts.isJsxAttribute(p.parent) && ['value', 'defaultValue'].includes(p.parent.name.getText())) return true;
    if (ts.isPropertyAssignment(p) && p.initializer === n && p.name.getText() === 'gender') return true;   // 서버와 주고받는 성별 값
    return false;
  };
  /** console.* 호출의 인자는 개발자 로그이므로 화면 글자가 아니다 */
  const inConsoleCall = (node) => {
    for (let n = node.parent; n; n = n.parent) {
      if (ts.isCallExpression(n) && /^console\./.test(n.expression.getText())) return true;
      if (ts.isArrowFunction(n) || ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n)) return false;
    }
    return false;
  };
  /** label, title, text, message 같은 글자 성격의 프로퍼티 값인 문자열 (JSX 밖의 데이터 배열 등) */
  const isTextProperty = (node) => ts.isPropertyAssignment(node.parent) && node.parent.initializer === node && TEXT_PROPS.has(node.parent.name.getText());
  const visit = (node) => {
    if (ts.isJsxText(node) && LETTER.test(stripEntities(node.text))) add(node, 'JSX 텍스트', node.text);
    else if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)
      && TEXT_ATTRS.has(node.name.getText()) && LETTER.test(node.initializer.text)) add(node, `속성 ${node.name.getText()}`, node.initializer.text);
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      const ctx = jsxContext(node);
      if (inConsoleCall(node) || isLogicValue(node)) { /* 개발자 로그 또는 논리 값 */ }
      else if (!HANGUL.test(node.text) && CLASSNAMES.test(node.text) && isTextProperty(node)) { /* 클래스 이름 */ }
      else if (HANGUL.test(node.text)) add(node, '한글 문자열', node.text);
      else if (isTextProperty(node) && LETTER.test(node.text)) add(node, '글자 성격 프로퍼티', node.text);
      else if ((ctx === 'child' || ctx === 'text-attr') && LETTER.test(node.text) && !LOCALE.test(node.text) && !isComparisonOperand(node) && !isTextKeyArg(node)
        && !(ts.isElementAccessExpression(node.parent) && node.parent.argumentExpression === node)
        && !(ts.isStringLiteral(node) && ts.isJsxAttribute(node.parent))) add(node, ctx === 'child' ? '본문 표현식 문자열' : '속성 표현식 문자열', node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(name.name)) continue;
    const p = path.join(dir, name.name);
    if (name.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name.name)) out.push(p);
  }
  return out;
}

const args = process.argv.slice(2);
if (args[0] === '--list') {
  const all = args.slice(1).flatMap((f) => violationsOf(f));
  console.log(all.join('\n') || '(위반 없음)');
  process.exit(0);
}

const targets = walk('.').map((p) => p.replace(/^\.\//, '')).filter((p) => MIGRATED.some((m) => (m.endsWith('/') ? p.startsWith(m) : p === m)));
const violations = targets.flatMap(violationsOf);
if (violations.length) {
  console.error(`화면 코드에 글자가 남아 있습니다 (${violations.length}건). 글자는 서버가 키로 내려줍니다:\n${violations.join('\n')}`);
  process.exit(1);
}
console.log(`OK: 이전을 마친 ${targets.length}개 파일에 화면 글자가 없습니다.`);
