/* 探究性量测：背景与卡片的实际颜色、以及水印元素的颜色。
   用来查"亮色主题下卡片发红"这类问题。 */
import { spawn } from 'node:child_process';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9499;
const TARGET = process.argv[2] ?? 'http://localhost:5273/#/home';
const profile = `${process.env.TEMP}\\mmw-probe-${Date.now()}`;

const chrome = spawn(
  CHROME,
  ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let url = null;
for (let i = 0; i < 40 && !url; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = list.find((t) => t.type === 'page' && t.url === 'about:blank') ?? list.find((t) => t.type === 'page');
    url = page?.webSocketDebuggerUrl ?? null;
  } catch {
    /* 还没起来 */
  }
  if (!url) await sleep(250);
}
if (!url) throw new Error('连不上 CDP');

const ws = new WebSocket(url);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: TARGET });
await sleep(4000);

/** 第二个参数传 light / dark 可强制主题 */
const forceTheme = process.argv[3];
if (forceTheme) {
  await evForce(`localStorage.setItem('mmw:theme', JSON.stringify(${JSON.stringify(forceTheme)})); location.reload(); true`);
  await sleep(4500);
}

async function evForce(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.value;
}

async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return 'ERR: ' + r.exceptionDetails.text;
  return r.result?.value;
}

const report = await ev(`(() => {
  const root = document.documentElement;
  const read = (n) => getComputedStyle(root).getPropertyValue(n).trim();
  const out = [];
  out.push('data-theme=' + (root.getAttribute('data-theme') ?? '(无)'));
  out.push('--paper=' + read('--paper') + '  --paper-2=' + read('--paper-2') + '  --ink=' + read('--ink'));
  const mark = document.querySelector('.nightbg__section');
  if (mark) {
    const cs = getComputedStyle(mark);
    const r = mark.getBoundingClientRect();
    out.push('水印 文本=' + JSON.stringify(mark.textContent) + ' 颜色=' + cs.color
      + ' 位置=' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)
      + ' zIndex=' + cs.zIndex + ' 父zIndex=' + getComputedStyle(mark.parentElement).zIndex);
  }
  const card = document.querySelector('.home__quote');
  if (card) {
    const cs = getComputedStyle(card);
    out.push('卡片 背景=' + cs.backgroundColor + ' 阴影=' + cs.boxShadow.slice(0, 40));
    const r = card.getBoundingClientRect();
    // 卡片区域内，屏幕上最上面的元素是谁
    const top = document.elementFromPoint(r.left + 20, r.top + 20);
    out.push('卡片处最上层元素=' + (top ? top.className || top.tagName : '无'));
  }
  const host = document.querySelector('.room-host');
  if (host) out.push('room-host 背景=' + getComputedStyle(host).backgroundColor);
  const app = document.getElementById('app');
  if (app) out.push('#app zIndex=' + getComputedStyle(app).zIndex + ' 背景=' + getComputedStyle(app).backgroundColor);
  const nb = document.querySelector('.nightbg');
  if (nb) out.push('.nightbg zIndex=' + getComputedStyle(nb).zIndex + ' 尺寸=' + Math.round(nb.getBoundingClientRect().width) + 'x' + Math.round(nb.getBoundingClientRect().height));
  out.push('body 背景=' + getComputedStyle(document.body).backgroundColor);
  return out.join('\\n       ');
})()`);

console.log('探测结果：\n       ' + report);

if (forceTheme) {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const path = `preview/probe-${forceTheme}.png`;
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync('preview', { recursive: true });
  writeFileSync(path, Buffer.from(shot.data, 'base64'));
  console.log('截图：' + path);
}

ws.close();
chrome.kill();
process.exit(0);
