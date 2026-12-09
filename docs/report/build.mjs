// 보고서 빌드: report.md + 실제 테스트 결과(vitest JSON) + 화면 확인 로그 → HTML → PDF (Chrome 필요)
//
//   cd server && npx vitest run --reporter=json --outputFile=/tmp/vitest.json
//   cd e2e && SEED_PASSWORD=... node walkthrough.mjs <배포 주소> > /tmp/walkthrough.log
//   cd docs/report && npm install && node build.mjs ../.. /tmp/vitest.json /tmp/walkthrough.log ../report.pdf
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import { chromium } from 'playwright-core';

const [repoArg, vitestPath, logPath, outPdf] = process.argv.slice(2);
const repo = path.resolve(repoArg);
const dir = path.join(repo, 'docs/report');
let md = readFileSync(path.join(dir, 'report.md'), 'utf8');
const cases = JSON.parse(readFileSync(path.join(dir, 'test-cases.json'), 'utf8')).cases;
const vitest = JSON.parse(readFileSync(vitestPath, 'utf8'));
const log = readFileSync(logPath, 'utf8');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const FILE_LABEL = {
  'auth.test.ts': '회원가입·로그인',
  'requests.test.ts': '도움 요청 등록·조회·수정·취소',
  'applications.test.ts': '지원·철회·도우미 선택',
  'lifecycle.test.ts': '완료 보고·확인·분쟁 제기',
  'admin.test.ts': '관리자 분쟁 판정',
  'transaction-rollback.test.ts': '처리 도중 오류(장애 주입)',
  'db-constraints.test.ts': 'DB 제약조건',
  'me.test.ts': '내 활동',
  'http-errors.test.ts': '잘못된 HTTP 입력(큰 본문·범위 밖 ID)',
  'health.test.ts': '헬스체크·공통 오류',
};
const ORDER = Object.keys(FILE_LABEL);
const files = vitest.testResults
  .map((f) => ({ name: path.basename(f.name), tests: f.assertionResults }))
  .sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));

const unlabeled = files.filter((f) => !FILE_LABEL[f.name]);
if (unlabeled.length) throw new Error('영역 이름 없는 테스트 파일: ' + unlabeled.map((f) => f.name).join(', '));

const all = files.flatMap((f) => f.tests);
const passed = all.filter((t) => t.status === 'passed').length;
const missing = all.filter((t) => !cases[t.title]);
if (missing.length) throw new Error('기록 없는 테스트: ' + missing.map((t) => t.title).join(', '));

// 요약 표
let summary = '| 영역 | 테스트 파일 | 테스트 수 | 통과 | 실패 |\n| --- | --- | --- | --- | --- |\n';
for (const f of files) {
  const p = f.tests.filter((t) => t.status === 'passed').length;
  summary += `| ${FILE_LABEL[f.name]} | \`${f.name}\` | ${f.tests.length} | ${p} | ${f.tests.length - p} |\n`;
}
summary += `| **합계** | ${files.length}개 파일 | **${all.length}** | **${passed}** | **${all.length - passed}** |\n`;

// 전체 기록 표 (HTML로 직접 생성)
let n = 0;
let table = '';
for (const f of files) {
  table += `<h3>${esc(FILE_LABEL[f.name])} <span class="file">${esc(f.name)}</span></h3>\n`;
  table += '<table class="cases"><thead><tr><th>#</th><th>시나리오</th><th>준비 상태</th><th>수행 동작</th><th>예상 결과</th><th>실제 결과</th></tr></thead><tbody>\n';
  for (const t of f.tests) {
    n += 1;
    const [given, when, then] = cases[t.title];
    const ok = t.status === 'passed';
    const actual = ok
      ? `<span class="pass">통과</span><br><small>${Math.max(1, Math.round(t.duration))}ms</small>`
      : `<span class="fail">실패</span><br><small>${esc((t.failureMessages[0] ?? '').split('\n')[0])}</small>`;
    const title = t.ancestorTitles.length ? `${t.ancestorTitles.join(' › ')}<br>` : '';
    table += `<tr><td>${n}</td><td><small class="muted">${esc(title.replace('<br>', ''))}</small>${title ? '<br>' : ''}${esc(t.title)}</td><td>${esc(given)}</td><td>${esc(when)}</td><td>${esc(then)}</td><td class="actual">${actual}</td></tr>\n`;
  }
  table += '</tbody></table>\n';
}

const started = new Date(vitest.startTime);
const kst = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(started);

const logLines = log
  .split('\n')
  .filter((l) => l.trim())
  .map((l) => (l.length > 96 ? l.slice(0, 93) + '…' : l))
  .join('\n');

md = md
  .replaceAll('<!-- TEST_COUNT -->', String(all.length))
  .replace('<!-- TEST_TIME -->', `${kst} (KST)`)
  .replace('<!-- TEST_SUMMARY -->', summary)
  .replace('<!-- TEST_TABLE -->', table)
  .replace('<!-- WALKTHROUGH_LOG -->', logLines);

// 한글 바로 옆의 **강조**는 CommonMark 규칙상 인식되지 않는 경우가 있어 미리 <b>로 바꾼다(코드 블록 제외).
md = md
  .split(/(```[\s\S]*?```)/)
  .map((part) => (part.startsWith('```') ? part : part.replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>')))
  .join('');

const marked = new Marked({
  renderer: {
    code({ text, lang }) {
      if (lang === 'mermaid') return `<pre class="mermaid">${esc(text)}</pre>`;
      return `<pre class="code"><code>${esc(text)}</code></pre>`;
    },
  },
});
const body = marked.parse(md);

const css = `
@page { size: A4; margin: 16mm 15mm 18mm; }
* { box-sizing: border-box; }
body { font-family: 'Apple SD Gothic Neo', 'Pretendard', 'Noto Sans KR', sans-serif; color: #1f2421; font-size: 10pt; line-height: 1.62; word-break: keep-all; }
h1 { font-size: 30pt; margin: 6mm 0 2mm; color: #2f6b4f; letter-spacing: -0.5px; }
h2 { font-size: 16pt; border-bottom: 2px solid #2f6b4f; padding-bottom: 2mm; margin: 0 0 4mm; break-before: page; color: #1f2421; }
h3 { font-size: 12pt; margin: 6mm 0 2mm; color: #2f6b4f; break-after: avoid; }
p, ul { margin: 0 0 3mm; }
li { margin-bottom: 1mm; }
blockquote { margin: 0 0 4mm; padding: 3mm 4mm; background: #eef5f0; border-left: 4px solid #2f6b4f; border-radius: 2mm; }
blockquote p { margin: 0; }
table { width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; font-size: 8.8pt; break-inside: auto; }
th, td { border: 1px solid #d9dcd6; padding: 1.6mm 2mm; vertical-align: top; text-align: left; }
th { background: #f1f2ee; font-weight: 700; }
tr { break-inside: avoid; }
code { font-family: 'SF Mono', Menlo, monospace; font-size: 8.4pt; background: #f1f2ee; padding: 0 1mm; border-radius: 1mm; }
pre.code { background: #f6f7f4; border: 1px solid #e3e5df; border-radius: 2mm; padding: 3mm; font-size: 8pt; line-height: 1.5; white-space: pre-wrap; break-inside: avoid; }
pre.code code { background: none; padding: 0; }
.keep { break-inside: avoid; }
pre.mermaid { text-align: center; margin: 3mm 0 5mm; break-inside: avoid; background: none; border: none; }
.cover { padding-top: 18mm; }
.cover-course { color: #5d635e; font-size: 11pt; }
.cover-sub { font-size: 14pt; color: #3c423e; margin-bottom: 10mm; }
.cover table { font-size: 10.5pt; }
.cover th { width: 28mm; }
.toc { margin-top: 12mm; padding: 5mm 6mm; background: #f6f7f4; border-radius: 3mm; }
.toc ol, .toc ul { margin: 2mm 0 0; }
.flow { display: inline-block; padding: 2mm 3mm; border: 1px solid #2f6b4f; border-radius: 2mm; background: #eef5f0; text-align: center; font-weight: 600; font-size: 9pt; line-height: 1.3; }
.flow small { font-weight: 400; color: #4a5a50; }
.shots figure { margin: 0 0 6mm; break-inside: avoid; }
figure img { display: block; max-width: 100%; max-height: 112mm; margin: 0 auto; border: 1px solid #d9dcd6; border-radius: 1.5mm; }
figcaption { font-size: 9pt; color: #3c423e; margin-top: 2mm; line-height: 1.55; }
.cases { font-size: 7.6pt; }
.problems td:first-child { width: 34mm; }
.cases td:first-child { width: 6mm; text-align: center; color: #5d635e; }
.cases td:nth-child(2) { width: 42mm; }
.cases td.actual { width: 15mm; text-align: center; }
.pass { color: #2f6b4f; font-weight: 700; }
.fail { color: #b5412f; font-weight: 700; }
.muted { color: #7a807b; }
.file { font-family: Menlo, monospace; font-size: 8pt; color: #7a807b; font-weight: 400; }
`;

const mermaidJs = readFileSync(path.resolve('node_modules/mermaid/dist/mermaid.min.js'), 'utf8');
const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>캠퍼스 품앗이 — 최종 보고서</title>
<base href="file://${dir}/"><style>${css}</style></head><body>${body}
<script>${mermaidJs}</script>
<script>
mermaid.initialize({ startOnLoad: false, theme: 'neutral', fontFamily: 'Apple SD Gothic Neo, sans-serif',
  flowchart: { htmlLabels: true }, er: { layoutDirection: 'TB' } });
mermaid.run({ querySelector: '.mermaid' }).then(() => { document.body.dataset.ready = '1'; });
</script></body></html>`;
writeFileSync('report.html', html);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto('file://' + path.resolve('report.html'));
await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
await page.waitForLoadState('networkidle');
await page.pdf({
  path: outPdf,
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate:
    '<div style="width:100%;font-size:7.5pt;color:#888;padding:0 15mm;display:flex;justify-content:space-between;font-family:Apple SD Gothic Neo,sans-serif"><span>캠퍼스 품앗이 · 웹서비스설계 Term Project</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  margin: { top: '16mm', bottom: '18mm', left: '15mm', right: '15mm' },
});
await browser.close();
console.log(`PDF 생성: ${outPdf} (테스트 ${passed}/${all.length} 통과)`);
