/**
 * 拾历预览主链路验证（Chrome CDP，无第三方依赖）。
 * 跑通：采集三页（含中文与无日期页）→ 用日期候选确认 → 排序 → 汇编预览 → 导出 .md/.html。
 * 用法：node scripts/verify-preview.mjs
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const root = process.cwd();
const PORT = 9400 + (Date.now() % 400);
const TYPES = {
  '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8',
  '.css': 'text/css;charset=utf-8', '.png': 'image/png', '.json': 'application/json',
};

const server = createServer(async (req, res) => {
  const p = decodeURIComponent((req.url || '/').split('?')[0]);
  try {
    const buf = await readFile(path.join(root, p));
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
    res.end(buf);
  } catch {
    res.writeHead(404); res.end('not found');
  }
});
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu',   `--remote-debugging-port=${PORT + 1}`,
  `--user-data-dir=${path.join(root, '..', '.shots', `profile-timeline-${PORT}`)}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1280,900', 'about:blank',
], { stdio: 'ignore' });

async function waitHttp(url, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return r.json(); } catch { /* retry */ }
    await sleep(200);
  }
  throw new Error('CDP not ready');
}

function connect(url) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    let seq = 0;
    ws.onopen = () => resolve({
      send(method, params = {}) {
        const id = ++seq;
        ws.send(JSON.stringify({ id, method, params }));
        return new Promise((res, rej) => pending.set(id, { res, rej }));
      },
    });
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id); pending.delete(msg.id);
        if (msg.error) p.rej(new Error(JSON.stringify(msg.error))); else p.res(msg.result);
      }
    };
  });
}

let browser;
try {
  const version = await waitHttp(`http://127.0.0.1:${PORT + 1}/json/version`);
  browser = await connect(version.webSocketDebuggerUrl);
  const target = await (await fetch(`http://127.0.0.1:${PORT + 1}/json/new?about:blank`, { method: 'PUT' })).json();
  const page = await connect(target.webSocketDebuggerUrl);
  await page.send('Runtime.enable');
  await page.send('Page.enable');
  await page.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/preview/index.html?lang=zh&ads=0` });
  await sleep(600);

  const evaluate = async (expression) => {
    const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  const waitFor = async (expression, label, tries = 120) => {
    for (let i = 0; i < tries; i++) {
      if (await evaluate(expression)) return;
      await sleep(100);
    }
    throw new Error(`timeout: ${label}`);
  };

  await waitFor(`!!document.body && document.body.dataset.ready === '1'`, 'seed capture 3 pages');
  const cards = await evaluate(`document.querySelectorAll('.event-card').length`);
  const structuredDate = await evaluate(`Array.from(document.querySelectorAll('.evt-date')).some(el => el.value === '2026-12-15')`);
  const pendingBefore = await evaluate(`document.querySelectorAll('.date-status.pending').length`);
  const candidateCount = await evaluate(`document.querySelectorAll('[data-act="candidate"]').length`);

  // 确认前先看一次预览：无日期事件必须进入「日期待确认」分组
  await evaluate(`document.querySelector('[data-act="preview"]').click()`);
  await waitFor(`!!document.querySelector('#md-preview')`, 'first preview');
  const mdBefore = await evaluate(`document.querySelector('#md-preview').textContent`);
  const pendingGroupBefore = mdBefore.includes('## 日期待确认');
  await evaluate(`document.querySelector('[data-act="back"]').click()`);
  await waitFor(`!!document.querySelector('[data-act="candidate"]')`, 'candidate after back');

  // 用日期候选确认无日期事件
  await evaluate(`document.querySelector('[data-act="candidate"]').click()`);
  await sleep(250);
  const confirmedDate = await evaluate(`Array.from(document.querySelectorAll('.evt-date')).some(el => el.value === '2026-11-10')`);
  const pendingAfter = await evaluate(`document.querySelectorAll('.date-status.pending').length`);
  // 倒序排序后第一张应是最晚的日期
  await waitFor(`Array.from(document.querySelectorAll('[data-sort]')).some(el => el.dataset.sort === 'date-desc')`, 'desc sort button');
  await evaluate(`Array.from(document.querySelectorAll('[data-sort]')).find(el => el.dataset.sort === 'date-desc').click()`);
  await sleep(250);
  const firstDateDesc = await evaluate(`document.querySelector('.evt-date').value`);

  // 汇编预览
  await waitFor(`!!document.querySelector('[data-act="preview"]')`, 'preview button');
  await evaluate(`document.querySelector('[data-act="preview"]').click()`);
  await waitFor(`!!document.querySelector('#md-preview')`, 'preview pane');
  const md = await evaluate(`document.querySelector('#md-preview').textContent`);

  const checks = {
    capturedFourEvents: cards === 4,
    structuredDateImported: structuredDate,
    pendingMarked: pendingBefore >= 1,
    candidateOffered: candidateCount >= 1,
    candidateConfirmsDate: confirmedDate && pendingAfter < pendingBefore,
    sortDescWorks: firstDateDesc === '2027-01-20',
    heading: md.includes('# 未命名时间线'),
    monthGroup: md.includes('## 2026 年 12 月') && md.includes('## 2027 年 1 月'),
    pendingGroupBefore,
    pendingGroupCleared: !md.includes('## 日期待确认'),
    eventTitle: md.includes('Local-first Summit') && md.includes('拾文 1.0 发布'),
    sourceCite: md.includes('> 来源：[1]') && md.includes('## 来源'),
    noGuessedDate: !md.includes('### 2026-11-10 · 社区公告 *(日期待确认)*'),
  };

  await waitFor(`!!document.querySelector('[data-act="export-md"]')`, 'export md button');
  await evaluate(`document.querySelector('[data-act="export-md"]').click()`);
  await sleep(250);
  await waitFor(`!!document.querySelector('[data-act="back"]')`, 'back button');
  await evaluate(`document.querySelector('[data-act="back"]').click()`);
  await waitFor(`!!document.querySelector('[data-act="export-html"]')`, 'export html button');
  await evaluate(`document.querySelector('[data-act="export-html"]').click()`);
  await sleep(250);
  const downloads = await evaluate(`window.__PREVIEW_DOWNLOADS__.map(d => d.filename)`);
  checks.exportMd = downloads.some((f) => f.endsWith('.md'));
  checks.exportHtml = downloads.some((f) => f.endsWith('.html'));

  const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
  console.log(JSON.stringify({
    cards, pendingBefore, pendingAfter, firstDateDesc, downloads, checks, failed,
    result: failed.length ? 'FAIL' : 'PASS',
  }, null, 2));

  if (failed.length) process.exitCode = 1;
} finally {
  if (browser) await browser.send('Browser.close').catch(() => {});
  child.kill();
  server.close();
}
