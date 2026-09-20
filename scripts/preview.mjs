/* 开发期：给每个板块拍一张整页截图，输出到 preview/。
   跑法：先 npm run dev，再 node scripts/preview.mjs
   这是给自己看效果用的，不是产品代码。 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = Number(process.env.PORT ?? 9455);
const BASE = 'http://localhost:5273/';
const OUT_DIR = process.env.OUT_DIR ?? 'preview';
const VIEW_W = Number(process.env.VIEW_W ?? 1440);
/** 有些页面很高，缩到这个宽度再存，不然单张图太大不方便看 */
const SCALE = Number(process.env.SCALE ?? 0.62);
const ONLY = process.env.ONLY ?? '';
/** 传 light / dark 可以把每张图钉死在某个主题上。
    不传就跟随系统 —— 但 headless Chrome 默认偏暗色，
    所以"想拍亮色"的时候必须显式传 light，不能指望它默认。 */
const THEME = process.env.THEME ?? '';
/** 传 1 只拍首屏（1440×首屏高度），不拍整页。
    整页图缩到几百像素宽之后，字和间距全糊成一团，
    调排版细节时必须看原分辨率的首屏。 */
const VIEW_ONLY = process.env.VIEW_ONLY === '1';

const PAGES = [
  { hash: '#/home', name: '01-首页' },
  { hash: '#/posts', name: '02-文章列表' },
  { hash: '#/posts/web-audio-generative-music', name: '03-文章详情' },
  { hash: '#/projects', name: '04-项目' },
  { hash: '#/photos', name: '05-照片墙' },
  { hash: '#/photos/a-daily', name: '06-相册内页' },
  { hash: '#/quotes', name: '07-句子' },
  { hash: '#/moments', name: '08-动态' },
  { hash: '#/guestbook', name: '09-留言板' },
  { hash: '#/links', name: '10-友链' },
  { hash: '#/about', name: '11-关于' },
  { hash: '#/house', name: '12-小屋' },
  { hash: '#/house-nav', name: '13-指路牌（能进）' },
  { hash: '#/house-music', name: '14-音乐厅（能进）' },
  { hash: '#/house-room', name: '15-我的屋（能进）' },
  { hash: '#/house-toolbox', name: '16-工具箱（占位）' },
].filter((p) => (ONLY ? p.name.includes(ONLY) : true));

mkdirSync(OUT_DIR, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + process.env.TEMP + '\\mmw-preview',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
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
  return r.result?.value;
}

async function setViewport(height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: VIEW_W,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
}

await send('Runtime.enable');
await send('Page.enable');

/* headless Chrome 默认报 prefers-reduced-motion: reduce，
   于是拍到的每一张都是"动画关闭"版本 —— 樱花不飘、铅笔不画、星星不闪，
   和用户在浏览器里看到的不是同一个页面。
   显式声明我们要完整动效，截图才算数。 */
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
});

// 先加载一次并清掉状态，保证每张图都是"第一次访问"的样子
await setViewport(1000);
await send('Page.navigate', { url: BASE });
await sleep(1500);
await ev('localStorage.clear(); sessionStorage.clear(); true');
// 清完再写，否则会被上面这行一起清掉。
// door-seen：不标记的话每张图都会拍成"点一下，门就开了"那层门帘。
// （以前跑在 reduced-motion 下，door.css 直接把门帘 display:none，
//   所以这个问题一直被掩盖着，直到开了完整动效才露出来。）
// theme：把主题钉死，headless 默认偏暗色，不能指望它。
await ev(`localStorage.setItem('mmw:door-seen', 'true'); true`);
if (THEME) await ev(`localStorage.setItem('mmw:theme', JSON.stringify(${JSON.stringify(THEME)})); true`);
await send('Page.navigate', { url: BASE });
await sleep(4000);

/* 可选：在逐页截图之前跑一段准备脚本。
   用途之一是先把音乐放起来，这样顶栏那条常驻播放条
   才会出现在每一张图里 —— 否则它按设计是收起来的，永远拍不到。
   例：$env:PREPARE='location.hash="#/house-music"; setTimeout(()=>document.querySelector(".music__play")?.click(),900)' */
const PREPARE = process.env.PREPARE ?? '';
if (PREPARE) {
  await ev(PREPARE);
  await sleep(2200);
}

const manifest = [];

for (const page of PAGES) {
  await setViewport(1000);
  await ev(`location.hash = ${JSON.stringify(page.hash)}`);
  await sleep(1600);

  // 量一下这个页面实际有多高（滚动容器在 .room-host 上）
  const metrics = await ev(`(() => {
    const host = document.querySelector('.room-host');
    const room = document.querySelector('.room:not([hidden])');
    const h = Math.max(host?.scrollHeight ?? 0, room?.scrollHeight ?? 0, 900);
    return { h: Math.min(h + 40, 5200), title: document.title };
  })()`);
  const height = VIEW_ONLY ? 900 : Math.round(metrics?.h ?? 1000);

  await setViewport(height);
  await sleep(500);

  /* 拍之前再滚一次。
     滚动驱动的动画是**按滚动位置算出来的**，
     所以只要停在某个位置拍，拍到的就是那一刻的动画状态 ——
     拿两个不同位置各拍一张，就能证明动效真的在动。
     必须放在 setViewport 之后：改视口尺寸会把滚动位置重置掉。 */
  const SCROLL = process.env.SCROLL ?? '';
  if (SCROLL) {
    await ev(SCROLL);
    await sleep(700);
  }

  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = join(OUT_DIR, `${page.name}.png`);
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  manifest.push(`${page.name}.png  ${VIEW_W}×${height}  ${page.hash}`);
  console.log(`  ${page.name.padEnd(22)} ${VIEW_W}×${height}  ${metrics?.title ?? ''}`);
}

writeFileSync(join(OUT_DIR, 'README.txt'), manifest.join('\n') + '\n');
console.log(`\n共 ${PAGES.length} 张，输出在 ${OUT_DIR}/`);
console.log(`注：如需缩图，按宽度 ${Math.round(VIEW_W * SCALE)} 缩放即可（脚本里 SCALE=${SCALE}）`);

ws.close();
chrome.kill();
process.exit(0);
