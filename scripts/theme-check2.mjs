/* 直接看 :root 上的主题属性和关键计算值 */
import { spawn } from 'node:child_process';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9599;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = `${process.env.TEMP}\\mmw-theme2-${Date.now()}`;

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
await send('Page.navigate', { url: `http://localhost:5273/?t2=${Date.now()}` });
await sleep(3000);

console.log(await ev(`(() => {
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const topbar = document.querySelector('.topbar');
  return JSON.stringify({
    html属性: root.getAttribute('data-theme') ?? '(未设置)',
    html的所有data属性: [...root.attributes].map(a => a.name + '=' + a.value).join(' | '),
    localStorage全部: Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join(' | ') || '(空)',
    prefersDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    '--paper': cs.getPropertyValue('--paper').trim(),
    '--ink': cs.getPropertyValue('--ink').trim(),
    '--glass': cs.getPropertyValue('--glass').trim(),
    顶栏背景: topbar ? getComputedStyle(topbar).backgroundColor : '无',
  }, null, 1);
})()`));

// 手动设成暗色，看顶栏会不会跟着变 —— 用来区分"主题没生效"和"顶栏样式写错了"
console.log('--- 手动设 data-theme=dark 之后 ---');
console.log(await ev(`(() => {
  document.documentElement.setAttribute('data-theme', 'dark');
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const topbar = document.querySelector('.topbar');
  return JSON.stringify({
    html属性: root.getAttribute('data-theme'),
    '--paper': cs.getPropertyValue('--paper').trim(),
    顶栏背景: topbar ? getComputedStyle(topbar).backgroundColor : '无',
  }, null, 1);
})()`));

ws.close(); chrome.kill(); process.exit(0);
