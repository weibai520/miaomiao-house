/* 通用探针：把一段 JS 丢进真实页面里跑，把结果打回终端。
   用途是"改完 CSS 之后确认浏览器真的算成了我想要的值"——
   截图能看个大概，但算出来的颜色/尺寸只有这里能问。

   跑法：
     node scripts/eval.mjs "CSS.supports('color','light-dark(#fff,#000)')"
     node scripts/eval.mjs "getComputedStyle(document.documentElement).getPropertyValue('--paper')" dark
     node scripts/eval.mjs -f probe.js light        # 表达式太长时写成文件

   第二个参数可选 light / dark，会先写 localStorage 再刷一次页面。
   和 preview.mjs / probe.mjs 一样，需要 npm run dev 开着。 */
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.PORT ?? 9466);
const TARGET = process.env.TARGET ?? 'http://localhost:5273/#/home';
const profile = `${process.env.TEMP}\\mmw-eval-${Date.now()}`;

const argv = process.argv.slice(2);
let expr;
if (argv[0] === '-f') {
  expr = readFileSync(argv[1], 'utf8');
  argv.splice(0, 2);
} else {
  expr = argv.shift();
}
const forceTheme = argv[0];
if (!expr) throw new Error('要给我一段表达式，或者用 -f 指定文件');

const chrome = spawn(
  CHROME,
  ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? null;
  } catch {
    /* 还没起来 */
  }
  if (!wsUrl) await sleep(250);
}
if (!wsUrl) throw new Error('连不上 CDP');

const ws = new WebSocket(wsUrl);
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

async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return 'ERR: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  const v = r.result?.value;
  return typeof v === 'string' ? v : JSON.stringify(v, null, 2);
}

await send('Runtime.enable');
await send('Page.enable');
// 和 preview.mjs 同理：headless 默认 reduce，会让所有动画相关分支都走到另一条路上
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
});
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: TARGET });
await sleep(3500);

if (forceTheme) {
  await ev(
    `localStorage.setItem('mmw:theme', JSON.stringify(${JSON.stringify(forceTheme)})); location.reload(); true`,
  );
  await sleep(4500);
}

/* 页面自己的启动可能还没跑完，等一下 window.__mmw */
await ev(`new Promise((r) => { const t0 = Date.now(); const tick = () => (window.__mmw || Date.now() - t0 > 12000) ? r(true) : setTimeout(tick, 200); tick(); })`);

const theme = await ev(`document.documentElement.getAttribute('data-theme') ?? '(无)'`);
console.log(`— 主题 data-theme=${theme} —`);
console.log(await ev(`(async () => { return String(await (async () => (${expr}))()); })()`));

ws.close();
chrome.kill();
process.exit(0);
