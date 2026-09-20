/* 查主题状态：为什么页面上的卡片是亮的、背景却是暗的 */
import { spawn } from 'node:child_process';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9577;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = `${process.env.TEMP}\\mmw-theme-${Date.now()}`;

const chrome = spawn(
  CHROME,
  ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`,
   `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' },
);

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    wsUrl = (list.find((t) => t.type === 'page') ?? list[0])?.webSocketDebuggerUrl ?? null;
  } catch { /* 还没起来 */ }
  if (!wsUrl) await sleep(250);
}
const ws = new WebSocket(wsUrl);
let id = 0;
const pending = new Map();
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
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://localhost:5273/?theme-check=${Date.now()}` });
await sleep(3000);

const info = await ev(`(() => {
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const card = document.querySelector('.home__quote');
  const topbar = document.querySelector('.topbar');
  const probe = (el, prop) => el ? getComputedStyle(el).getPropertyValue(prop).trim() : '无';
  return JSON.stringify({
    dataTheme: root.getAttribute('data-theme') ?? '(未设置)',
    matchMediaDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    localStorageTheme: localStorage.getItem('mmw:theme'),
    cssPaper: cs.getPropertyValue('--paper').trim(),
    cssInk: cs.getPropertyValue('--ink').trim(),
    cssGlass: cs.getPropertyValue('--glass').trim(),
    卡片背景: probe(card, 'background-color'),
    卡片颜色: probe(card, 'color'),
    顶栏背景: probe(topbar, 'background-color'),
    页面背景: probe(document.body, 'background-color'),
  }, null, 1);
})()`);
console.log(info);

ws.close(); chrome.kill(); process.exit(0);
