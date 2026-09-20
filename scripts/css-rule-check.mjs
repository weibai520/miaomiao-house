/* 逐条验算哪条规则命中 :root —— 用 CSSOM 而不是读计算值 */
import { spawn } from 'node:child_process';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9588;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = `${process.env.TEMP}\\mmw-css-${Date.now()}`;

const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    wsUrl = (list.find((t) => t.type === 'page') ?? list[0])?.webSocketDebuggerUrl ?? null;
  } catch { /* 等待 */ }
  if (!wsUrl) await sleep(250);
}
const ws = new WebSocket(wsUrl);
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id;
  pending.set(i, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
  ws.send(JSON.stringify({ id: i, method, params }));
});
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  return r.result?.value;
}

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://localhost:5273/?css=${Date.now()}` });
await sleep(3200);

const out = await ev(`(() => {
  const lines = [];
  const root = document.documentElement;

  // 遍历所有样式表，找出所有命中 :root 且声明了 --paper 的规则
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    const walk = (list, mediaText) => {
      for (const rule of list) {
        if (rule.cssRules) {
          walk(rule.cssRules, rule.conditionText ?? rule.media?.mediaText ?? mediaText);
          continue;
        }
        if (!rule.selectorText) continue;
        if (!/--paper\\s*:/.test(rule.cssText)) continue;
        // 这条规则到底命不命中当前 :root？
        let matches = '未知';
        try { matches = root.matches(rule.selectorText) ? '命中' : '不命中'; } catch (e) { matches = '选择器无效'; }
        lines.push({
          sheet: (sheet.href ?? '内联').split('/').pop(),
          media: mediaText || '(无)',
          选择器: rule.selectorText,
          是否命中: matches,
          paper值: (rule.style.getPropertyValue('--paper') || '').trim(),
        });
      }
    };
    walk(rules, '');
  }
  return JSON.stringify({
    dataTheme: root.getAttribute('data-theme') ?? '(未设置)',
    matchMediaDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    命中规则: lines,
  }, null, 1);
})()`);
console.log(out);

ws.close(); chrome.kill(); process.exit(0);
