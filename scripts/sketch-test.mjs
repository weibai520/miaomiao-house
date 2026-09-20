/* 给手绘工具箱做一张测试图，确认"铅笔质感"和"自己画完"真的出来了。
   跑法：先 npm run dev，再 node scripts/sketch-test.mjs
   输出到 preview/手绘测试.png
   --------------------------------------------------------------- */

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9544;
const BASE = 'http://localhost:5273/';
const OUT = 'preview';
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = `${process.env.TEMP}\\mmw-sketch-${Date.now()}`;

const chrome = spawn(
  CHROME,
  [
    '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank',
  ],
  { stdio: 'ignore' },
);

let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const page = list.find((t) => t.type === 'page' && t.url === 'about:blank') ?? list.find((t) => t.type === 'page');
    wsUrl = page?.webSocketDebuggerUrl ?? null;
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
  if (r.exceptionDetails) {
    throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  }
  return r.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: `${BASE}?sketch-test=${Date.now()}` });
await sleep(2600);

const where = await ev('location.href');
if (!String(where).includes('localhost:5273')) throw new Error('工作台地址不对：' + where);

/* 画一张对照图：左边是干净几何，右边是手绘，中间放"自己画完"的四个阶段 */
const ok = await ev(`(async () => {
  const mod = await import('/src/core/sketch.ts');
  const W = 1280, H = 760, S = 2;

  document.open();
  document.write('<body style="margin:0;background:#FBF8F2"></body>');
  document.close();

  const cv = document.createElement('canvas');
  cv.width = W * S; cv.height = H * S;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  ctx.scale(S, S);

  const INK = '#3A3226';
  const SEAL = '#C0392B';

  // 纸底
  ctx.fillStyle = '#FBF8F2';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(mod.paperGrain(W, H, 1.4), 0, 0);

  // 标题
  ctx.fillStyle = INK;
  ctx.font = 'bold 22px "Microsoft YaHei",sans-serif';
  ctx.fillText('手绘铅笔绘制工具箱 · 测试图', 40, 46);
  ctx.strokeStyle = SEAL; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(40, 58); ctx.lineTo(240, 58); ctx.stroke();

  let issues = [];

  // ---------- 第一组：干净几何 vs 手绘（同一形状对照）----------
  ctx.font = '13px "Microsoft YaHei",sans-serif';
  ctx.fillStyle = '#7A6E5C';
  ctx.fillText('左：普通几何（尺子画的）   右：手绘（带手抖 + 两遍描边 + 错开收笔）', 40, 92);

  // 干净矩形
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.strokeRect(40, 110, 180, 120);
  // 手绘矩形
  mod.sketchRect(ctx, 260, 110, 180, 120, { seed: 2024, stroke: INK, roughness: 1.8 });

  // 干净圆
  ctx.beginPath(); ctx.arc(130, 320, 58, 0, Math.PI * 2); ctx.stroke();
  // 手绘圆
  mod.sketchEllipse(ctx, 350, 320, 58, 58, { seed: 77, stroke: INK, roughness: 1.5 });

  // ---------- 第二组：填充方式 ----------
  ctx.fillStyle = '#7A6E5C';
  ctx.fillText('填充方式：排线阴影 / 淡彩 / 无填充', 40, 424);

  mod.sketchRect(ctx, 40, 440, 180, 120, { seed: 11, fill: 'hatch', hatchGap: 5, stroke: INK, fillColor: INK });
  mod.sketchRect(ctx, 260, 440, 180, 120, { seed: 22, fill: 'wash', fillColor: SEAL, stroke: SEAL });
  mod.sketchRect(ctx, 480, 440, 180, 120, { seed: 33, stroke: INK, passes: 3, roughness: 2.6 });

  // ---------- 第三组：手绘线 ----------
  ctx.fillStyle = '#7A6E5C';
  ctx.fillText('手绘线：两遍描边 + 中点偏移，看起来像一笔画出来的', 40, 604);
  for (let i = 0; i < 3; i++) {
    mod.sketchLine(ctx, 40, 626 + i * 22, 660, 626 + i * 22, {
      seed: 100 + i * 37, stroke: INK, roughness: 1.4 + i * 0.8, passes: 2,
    });
  }

  // ---------- 第四组："自己画完"的四个阶段 ----------
  ctx.font = 'bold 15px "Microsoft YaHei",sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText('“自己画完”（paint reveal）：同一个形状在 0.25 / 0.5 / 0.75 / 1.0 进度下的样子', 720, 100);

  const stages = [0.25, 0.5, 0.75, 1.0];
  stages.forEach((p, i) => {
    const bx = 720 + (i % 2) * 262;
    const by = 130 + Math.floor(i / 2) * 250;
    const box = mod.handDrawnBox(bx, by, 220, 180, {
      seed: 500 + i * 100, stroke: INK, fill: 'hatch', fillColor: INK, hatchGap: 6, roughness: 2,
    });
    box.draw(ctx, p);

    ctx.font = '13px Consolas,monospace';
    ctx.fillStyle = SEAL;
    ctx.fillText('progress = ' + p.toFixed(2), bx, by + 208);
    ctx.font = '13px "Microsoft YaHei",sans-serif';
    ctx.fillStyle = '#7A6E5C';
    ctx.fillText(['轮廓刚开始', '轮廓走一半', '轮廓完成、排线过半', '全部画完'][i], bx, by + 228);
  });

  // ---------- 自检 ----------
  // 手绘的线必须和"干净几何"不同，否则说明抖动没生效
  const probe = document.createElement('canvas');
  probe.width = 200; probe.height = 200;
  const pctx = probe.getContext('2d');
  pctx.strokeStyle = '#000'; pctx.lineWidth = 1.6;
  pctx.strokeRect(20, 20, 160, 160);
  const clean = pctx.getImageData(0, 0, 200, 200).data;

  pctx.clearRect(0, 0, 200, 200);
  mod.sketchRect(pctx, 20, 20, 160, 160, { seed: 1, stroke: '#000', roughness: 2 });
  const sketchy = pctx.getImageData(0, 0, 200, 200).data;

  let diff = 0;
  for (let i = 3; i < clean.length; i += 4) {
    if (clean[i] !== sketchy[i]) diff++;
  }
  if (diff < 200) issues.push('手绘线与普通线差异过小（' + diff + ' 像素不同），抖动可能没生效');

  // 进度 0 时应该什么都不画
  pctx.clearRect(0, 0, 200, 200);
  mod.handDrawnBox(20, 20, 160, 160, { seed: 2 }).draw(pctx, 0);
  const empty = pctx.getImageData(0, 0, 200, 200).data;
  let painted = 0;
  for (let i = 3; i < empty.length; i += 4) if (empty[i] > 0) painted++;
  if (painted > 0) issues.push('progress=0 时不该画出任何东西，实际画了 ' + painted + ' 像素');

  // 进度 1 时应该画出东西
  pctx.clearRect(0, 0, 200, 200);
  mod.handDrawnBox(20, 20, 160, 160, { seed: 2 }).draw(pctx, 1);
  const full = pctx.getImageData(0, 0, 200, 200).data;
  let paintedFull = 0;
  for (let i = 3; i < full.length; i += 4) if (full[i] > 0) paintedFull++;
  if (paintedFull < 300) issues.push('progress=1 时画出的内容太少（' + paintedFull + ' 像素）');

  return { diff, paintedFull, issues };
})()`);

console.log('  自检结果：');
console.log('    手绘线与普通线的差异像素：' + ok.diff);
console.log('    progress=1 时画出的像素：' + ok.paintedFull);
if (ok.issues.length === 0) console.log('    ✅ 全部通过');
else ok.issues.forEach((s) => console.log('    ❌ ' + s));

await sleep(400);
const size = await ev('({ w: document.body.scrollWidth, h: document.body.scrollHeight })');
await send('Emulation.setDeviceMetricsOverride', {
  width: size.w, height: size.h, deviceScaleFactor: 1, mobile: false,
});
await sleep(300);
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
const file = join(OUT, '手绘测试.png');
writeFileSync(file, Buffer.from(shot.data, 'base64'));
console.log(`\n  输出：${file}  (${size.w} × ${size.h})`);

ws.close();
chrome.kill();
process.exit(ok.issues.length === 0 ? 0 : 1);
