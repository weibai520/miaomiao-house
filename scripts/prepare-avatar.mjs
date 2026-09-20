/* 把用户给的头像处理成站点可用的资源。
   ---------------------------------------------------------------
   踩过的坑（第一次跑出来的居然是另一个网站的截图）：
   用的是同一个 user-data-dir，Chrome 会把之前脚本留下的标签页
   复用回来，于是 /json/list 拿到的第一个 page 根本不是我们开的。
   所以这里做三件事：
     1. 每次跑都用一个独立的临时 profile 目录
     2. 显式新建标签页 + 显式 navigate，并校验地址
     3. 读图之后校验 naturalWidth/Height，不是图片就直接报错停下
   ---------------------------------------------------------------
   用法：node scripts/prepare-avatar.mjs <头像图片路径>
*/
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = process.argv[2];
if (!SRC) {
  console.error('用法：node scripts/prepare-avatar.mjs <头像图片路径>');
  process.exit(1);
}

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9488;
const OUT_DIR = join('public', 'avatar');
const WORK = join('public', `__tmp-avatar-${Date.now()}.jpg`);
mkdirSync(OUT_DIR, { recursive: true });
copyFileSync(SRC, WORK);

const profile = join(process.env.TEMP ?? '.', `mmw-avatar-${Date.now()}`);
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanup = () => {
  try {
    rmSync(WORK, { force: true });
  } catch {
    /* 忽略 */
  }
};

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    // 明确挑我们刚开的那个空白页
    const page = list.find((t) => t.type === 'page' && t.url === 'about:blank') ?? list.find((t) => t.type === 'page');
    wsUrl = page?.webSocketDebuggerUrl ?? null;
  } catch {
    /* 还没起来 */
  }
  if (!wsUrl) await sleep(250);
}
if (!wsUrl) {
  cleanup();
  throw new Error('连不上 CDP');
}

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
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  }
  return r.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 700,
  height: 700,
  deviceScaleFactor: 1,
  mobile: false,
});

// 工作台：必须是本地的空白页，才有同源权限去读 public 下的图
await send('Page.navigate', { url: `http://localhost:5273/?avatar-workspace=${Date.now()}` });
await sleep(2500);

const where = await ev('location.href');
if (!String(where).includes('localhost:5273')) {
  cleanup();
  throw new Error(`工作台地址不对，实际是：${where}`);
}

const srcUrl = `http://localhost:5273/${WORK.replace(/\\/g, '/')}`;

// 先确认这张图真的能解码，并且尺寸合理——不然就是在处理别的东西
const meta = await ev(`(async () => {
  const img = new Image();
  img.src = ${JSON.stringify(srcUrl)};
  try { await img.decode(); } catch (e) { return { error: String(e) }; }
  return { w: img.naturalWidth, h: img.naturalHeight };
})()`);

if (!meta || meta.error) {
  cleanup();
  throw new Error(`读不到图片：${meta?.error ?? '未知原因'}（${srcUrl}）`);
}
console.log(`  源图尺寸：${meta.w}×${meta.h}`);
if (meta.w < 200 || meta.h < 200) {
  cleanup();
  throw new Error('源图太小，不像头像，停下确认');
}
if (Math.abs(meta.w / meta.h - 1) > 0.6) {
  console.warn(`  注意：源图长宽比 ${(meta.w / meta.h).toFixed(2)}，不是接近正方形`);
}

async function makeSize(size) {
  const b64 = await ev(`(async () => {
    const img = new Image();
    img.src = ${JSON.stringify(srcUrl)};
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    // 推近一点：把原图边角的底色挤出画面，放进圆形容器就不会有白边
    const zoom = 0.94;
    const crop = side * zoom;
    const sx = (img.naturalWidth - crop) / 2;
    const sy = (img.naturalHeight - crop) / 2;
    const c = document.createElement('canvas');
    c.width = ${size};
    c.height = ${size};
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, crop, crop, 0, 0, ${size}, ${size});
    return c.toDataURL('image/png').split(',')[1];
  })()`);
  if (!b64 || b64.length < 500) throw new Error('没拿到图像数据');
  return Buffer.from(b64, 'base64');
}

for (const size of [512, 192]) {
  const buf = await makeSize(size);
  const file = join(OUT_DIR, `weibai-${size}.png`);
  writeFileSync(file, buf);
  console.log(`  写出 ${file}  ${Math.round(buf.length / 1024)}KB`);
}

cleanup();
ws.close();
chrome.kill();
console.log('完成。');
process.exit(0);
