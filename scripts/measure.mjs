/* 开发期：量一下页头各元素的真实盒子，排查"文字叠在一起"这类问题。 */
import { spawn } from 'node:child_process';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9444;
const TARGET = process.argv[2] ?? 'http://localhost:5273/#/house';

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + process.env.TEMP + '\\mmw-measure',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let url = null;
for (let i = 0; i < 40 && !url; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    url = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? null;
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
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});
await send('Page.navigate', { url: TARGET });
await sleep(4000);

const expr = `(() => {
  const page = document.querySelector('.room:not([hidden]) .page');
  const head = document.querySelector('.room:not([hidden]) .page__head');
  if (!head) return '（没有 page__head）';
  const lines = [];
  lines.push('page.className=' + page.className + ' display=' + getComputedStyle(page).display + ' gap=' + getComputedStyle(page).rowGap);
  for (const c of page.children) {
    const r = c.getBoundingClientRect();
    const cs = getComputedStyle(c);
    lines.push(c.className + ' [top=' + Math.round(r.top) + ' bottom=' + Math.round(r.bottom) + ' h=' + Math.round(r.height)
      + '] display=' + cs.display + ' margin=' + cs.marginTop + '/' + cs.marginBottom);
  }
  lines.push('--- head 内部 ---');
  for (const c of head.children) {
    const r = c.getBoundingClientRect();
    const cs = getComputedStyle(c);
    lines.push(c.className + ' [top=' + Math.round(r.top) + ' bottom=' + Math.round(r.bottom) + ' h=' + Math.round(r.height)
      + '] display=' + cs.display + ' margin=' + cs.marginTop + '/' + cs.marginBottom + ' bg=' + cs.backgroundColor);
  }
  return lines.join('\\n       ');
})()`;

const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log('页头盒子实测：\n       ' + (r.result?.result?.value ?? JSON.stringify(r.result)));

ws.close();
chrome.kill();
process.exit(0);
