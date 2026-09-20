/* 幻想稿渲染：把"如果没有约束我会做成什么"画成静态图。
   这不是产品代码，也不代表已实现的功能——是设计稿，
   用 Canvas 把三个场景的视觉和气质画出来看看。

   跑法：先 npm run dev（需要有 http 环境），node scripts/dream.mjs
   */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9466;
const BASE = 'http://localhost:5273/';
const OUT = 'preview/dream';
mkdirSync(OUT, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--hide-scrollbars',
    '--window-size=1440,900',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + process.env.TEMP + '\\mmw-dream',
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
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  return r.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1440,
  height: 900,
  deviceScaleFactor: 2, // 2 倍分辨率，细节看得清
  mobile: false,
});
await send('Page.navigate', { url: BASE });
await sleep(3500);

/* ------------------------------------------------------------------
   公共：画纸、噪点、印章、草帽、二次元符号
   ------------------------------------------------------------------ */
const COMMON = `
const W = 1440, H = 900;
let ctx, dpr = 2;

function setup() {
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.style.background = '#0d0b09';
  const c = document.createElement('canvas');
  c.width = W * dpr; c.height = H * dpr;
  c.style.width = W + 'px'; c.style.height = H + 'px';
  document.body.appendChild(c);
  ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  return c;
}

function paper(top, bottom) {
  const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

function grain(alpha, rgb) {
  ctx.save();
  for (let i = 0; i < 42000; i++) {
    ctx.fillStyle = 'rgba(' + rgb + ',' + (Math.random() * alpha).toFixed(3) + ')';
    ctx.fillRect(Math.random() * W, Math.random() * H, 1.3, 1.3);
  }
  ctx.restore();
}

/** 朱文印 */
function seal(x, y, size, glyph) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(-4 * Math.PI / 180);
  ctx.fillStyle = '#c0392b';
  const r = size * 0.14;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.arcTo(size, 0, size, size, r); ctx.arcTo(size, size, 0, size, r);
  ctx.arcTo(0, size, 0, 0, r); ctx.arcTo(0, 0, size, 0, r); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fbe9e5';
  ctx.font = Math.round(size * 0.6) + 'px "Kaiti SC","STKaiti","KaiTi",serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(glyph, size / 2, size * 0.55);
  ctx.restore();
}

/** 草帽 —— 全站的那个符号：一个圆 + 一条弧 + 一圈红带 */
function strawHat(x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot || 0);
  // 帽檐
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c87a'; ctx.fill();
  ctx.strokeStyle = 'rgba(80,55,20,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  // 帽顶
  ctx.beginPath(); ctx.ellipse(0, -r * 0.16, r * 0.46, r * 0.3, 0, Math.PI, 0);
  ctx.fillStyle = '#f2d894'; ctx.fill(); ctx.stroke();
  // 红带
  ctx.beginPath(); ctx.ellipse(0, -r * 0.13, r * 0.46, r * 0.1, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#c0392b'; ctx.lineWidth = r * 0.1; ctx.stroke();
  ctx.restore();
}

/** 二次元符号：汗滴 / 怒气十字 / 速度线 / 星星 */
function sweat(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, -14); ctx.bezierCurveTo(9, 2, 8, 14, 0, 14);
  ctx.bezierCurveTo(-8, 14, -9, 2, 0, -14); ctx.closePath();
  ctx.fillStyle = 'rgba(160,210,235,0.85)'; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-3, 3, 2.4, 4, 0.3, 0, 6.3); ctx.fill();
  ctx.restore();
}

function angerCross(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    ctx.save(); ctx.rotate(k * Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 15); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function speedLines(cx, cy, r0, r1, count, alpha, color) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.13;
    const jitter = 0.5 + Math.random() * 0.5;
    ctx.lineWidth = 1 + Math.random() * 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (r0 + (r1 - r0) * jitter), cy + Math.sin(a) * (r0 + (r1 - r0) * jitter));
    ctx.stroke();
  }
  ctx.restore();
}

function sparkle(x, y, s, color) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.quadraticCurveTo(s * 0.18, -s * 0.18, s, 0);
  ctx.quadraticCurveTo(s * 0.18, s * 0.18, 0, s);
  ctx.quadraticCurveTo(-s * 0.18, s * 0.18, -s, 0);
  ctx.quadraticCurveTo(-s * 0.18, -s * 0.18, 0, -s);
  ctx.fill(); ctx.restore();
}

function caption(text) {
  ctx.save();
  ctx.font = '22px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillStyle = 'rgba(244,237,225,0.5)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText(text, 48, H - 34);
  ctx.restore();
}
`;

/* ------------------------------------------------------------------
   场景一：门厅（粒子力场网 + 太阳 + 印章菜单）
   ------------------------------------------------------------------ */
const HALL = `
${COMMON}
setup();
paper('#14110e', '#0d0b09');

// 远处的太阳：暖黄，斜照进来
const sunX = 1080, sunY = 250;
const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 620);
sunGrad.addColorStop(0, 'rgba(246,214,122,0.55)');
sunGrad.addColorStop(0.22, 'rgba(232,163,61,0.22)');
sunGrad.addColorStop(0.6, 'rgba(232,163,61,0.06)');
sunGrad.addColorStop(1, 'rgba(232,163,61,0)');
ctx.fillStyle = sunGrad; ctx.fillRect(0, 0, W, H);

// 太阳本体：不规则光晕边缘（模拟"在燃烧"）
for (let layer = 0; layer < 3; layer++) {
  ctx.beginPath();
  const baseR = 96 + layer * 26;
  for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.06) {
    const wob = 1 + Math.sin(a * 5 + layer * 1.7) * 0.045 + Math.sin(a * 11 + layer) * 0.02;
    const px = sunX + Math.cos(a) * baseR * wob;
    const py = sunY + Math.sin(a) * baseR * wob;
    if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (layer === 0) { ctx.fillStyle = 'rgba(246,214,122,0.95)'; ctx.fill(); }
  else { ctx.strokeStyle = 'rgba(232,163,61,' + (0.3 - layer * 0.08) + ')'; ctx.lineWidth = 2; ctx.stroke(); }
}

// 一张脸，只有三笔：两个发光的点 + 一条上弯的线
ctx.save();
ctx.fillStyle = '#3a2a12';
ctx.beginPath(); ctx.ellipse(sunX - 32, sunY - 14, 8, 11, 0, 0, 6.3); ctx.fill();
ctx.beginPath(); ctx.ellipse(sunX + 32, sunY - 14, 8, 11, 0, 0, 6.3); ctx.fill();
ctx.beginPath(); ctx.arc(sunX, sunY + 6, 36, 0.22 * Math.PI, 0.78 * Math.PI);
ctx.strokeStyle = '#3a2a12'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
ctx.restore();

// 粒子力场网
const N = 620, pts = [];
for (let i = 0; i < N; i++) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.16, vy: (Math.random() - 0.5) * 0.16 });
// 鼠标位置（这一帧的"力场中心"）
const mx = 470, my = 470;
for (const p of pts) {
  const dx = p.x - mx, dy = p.y - my;
  const d2 = dx * dx + dy * dy;
  if (d2 < 42000) { const f = (1 - d2 / 42000) * 2.2; const d = Math.sqrt(d2) || 1; p.x += (dx / d) * f; p.y += (dy / d) * f; }
}
// 连线（网格近邻近似）
const TH = 96;
ctx.save(); ctx.lineWidth = 0.7;
for (let i = 0; i < N; i++) {
  for (let j = i + 1; j < N; j++) {
    const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
    const d2 = dx * dx + dy * dy;
    if (d2 > TH * TH) continue;
    const d = Math.sqrt(d2);
    const toSun = 1 - Math.min(1, Math.hypot((pts[i].x + pts[j].x) / 2 - sunX, (pts[i].y + pts[j].y) / 2 - sunY) / 900);
    ctx.strokeStyle = 'rgba(232,163,61,' + (0.05 + (1 - d / TH) * (0.1 + toSun * 0.3)).toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
  }
}
ctx.restore();
// 粒子点
for (const p of pts) {
  const toSun = 1 - Math.min(1, Math.hypot(p.x - sunX, p.y - sunY) / 800);
  ctx.fillStyle = 'rgba(236,227,213,' + (0.16 + toSun * 0.5).toFixed(2) + ')';
  ctx.beginPath(); ctx.arc(p.x, p.y, 1 + toSun * 0.9, 0, 6.3); ctx.fill();
}

// 点击涟漪（三圈）
ctx.save();
for (let k = 0; k < 3; k++) {
  const r = 40 + k * 34;
  ctx.beginPath(); ctx.arc(mx, my, r, 0, 6.3);
  ctx.strokeStyle = 'rgba(192,57,43,' + (0.5 - k * 0.14).toFixed(2) + ')';
  ctx.lineWidth = 2 - k * 0.5; ctx.stroke();
}
ctx.restore();
speedLines(mx, my, 54, 138, 26, 0.2, 'rgba(246,214,122,1)');

// 标题：不居中、压在左边，像写在纸上
ctx.save();
ctx.font = '86px "Kaiti SC","STKaiti","KaiTi",serif';
ctx.fillStyle = '#ece3d5'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
ctx.fillText('妙妙屋', 96, 330);
ctx.font = '26px "Kaiti SC","STKaiti","KaiTi",serif';
ctx.fillStyle = 'rgba(232,163,61,0.9)';
ctx.fillText('走到哪，哪里就开席。', 100, 380);
ctx.font = '19px "PingFang SC","Microsoft YaHei",sans-serif';
ctx.fillStyle = 'rgba(236,227,213,0.55)';
ctx.fillText('没有导航条。右下角那枚印章点开是八个房间。', 100, 424);
ctx.fillText('点页面任意处：出涟漪，并且响一声——音高由你点的位置决定。', 100, 452);
ctx.restore();

// 草帽：漂在画面上，投出影子（影子方向跟太阳一致：太阳在右上，影子往左下）
ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#0a0806';
ctx.beginPath(); ctx.ellipse(1120, 726, 104, 22, -0.12, 0, 6.3); ctx.fill(); ctx.restore();
strawHat(1186, 664, 70, 0.08);

// 印章菜单：展开的扇形（半径和角度都要留够，否则会叠在一起）
const sealX = W - 108, sealY = H - 108;
const items = ['门','文','作','影','句','动','言','屋'];
items.forEach((g, i) => {
  const t = i / (items.length - 1);
  const deg = 92 + (188 - 92) * t;
  const rad = deg * Math.PI / 180;
  const group = Math.floor(i / 3);
  const r = group === 0 ? 132 : group === 1 ? 214 : 292;
  const x = sealX + Math.cos(rad) * r, y = sealY - Math.sin(rad) * r;
  ctx.beginPath(); ctx.arc(x, y, 25, 0, 6.3);
  ctx.fillStyle = 'rgba(28,23,18,0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,163,61,0.32)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.font = '24px "Kaiti SC","STKaiti","KaiTi",serif';
  ctx.fillStyle = 'rgba(236,227,213,0.9)';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(g, x, y + 1);
});
seal(sealX - 31, sealY - 31, 62, '妙');

// 门牌
ctx.save();
ctx.font = '15px ui-monospace,Menlo,monospace';
ctx.fillStyle = 'rgba(192,57,43,0.9)';
ctx.fillText('门厅', 96, H - 74);
ctx.fillStyle = 'rgba(236,227,213,0.4)';
ctx.fillText('门开着，灯亮着。', 148, H - 74);
ctx.textAlign = 'right';
ctx.fillText('⌘K 找东西', W - 96, H - 74);
ctx.restore();

grain(0.05, '236,227,213');
caption('幻想稿 · 门厅 —— 粒子力场网 + 太阳 + 印章环形菜单（Canvas 静态渲染，非已实现功能）');
`;

/* ------------------------------------------------------------------
   场景二：太阳之间（二次元的太阳，会笑）
   ------------------------------------------------------------------ */
const SUN_ROOM = `
${COMMON}
setup();
paper('#120e0a', '#0a0806');

// 暖光从中央扩散
const cx = 560, cy = 430;
const g0 = ctx.createRadialGradient(cx, cy, 20, cx, cy, 900);
g0.addColorStop(0, 'rgba(246,214,122,0.42)');
g0.addColorStop(0.3, 'rgba(232,163,61,0.14)');
g0.addColorStop(1, 'rgba(232,163,61,0)');
ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);

// 太阳：多层不规则光晕，像在燃烧
for (let layer = 5; layer >= 0; layer--) {
  ctx.beginPath();
  const baseR = 150 + layer * 22;
  for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.045) {
    const wob = 1
      + Math.sin(a * 4 + layer * 2.1) * 0.05
      + Math.sin(a * 9 + layer * 1.3) * 0.028
      + Math.sin(a * 17 + layer) * 0.012;
    const px = cx + Math.cos(a) * baseR * wob;
    const py = cy + Math.sin(a) * baseR * wob;
    if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (layer === 0) {
    const cg = ctx.createRadialGradient(cx - 40, cy - 50, 20, cx, cy, 170);
    cg.addColorStop(0, '#f9e6a8'); cg.addColorStop(0.6, '#f2c96a'); cg.addColorStop(1, '#e8a33d');
    ctx.fillStyle = cg; ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(232,163,61,' + (0.26 - layer * 0.038).toFixed(3) + ')';
    ctx.lineWidth = 2.2; ctx.stroke();
  }
}

// 脸：眼睛是发光的点，嘴是上弯的线（笑得更开）
ctx.save();
ctx.fillStyle = '#3a2a12';
ctx.beginPath(); ctx.ellipse(cx - 52, cy - 26, 11, 16, 0, 0, 6.3); ctx.fill();
ctx.beginPath(); ctx.ellipse(cx + 52, cy - 26, 11, 16, 0, 0, 6.3); ctx.fill();
// 眼睛里的高光
ctx.fillStyle = 'rgba(255,255,255,0.75)';
ctx.beginPath(); ctx.arc(cx - 55, cy - 32, 3.4, 0, 6.3); ctx.fill();
ctx.beginPath(); ctx.arc(cx + 49, cy - 32, 3.4, 0, 6.3); ctx.fill();
// 笑
ctx.beginPath(); ctx.arc(cx, cy + 4, 56, 0.16 * Math.PI, 0.84 * Math.PI);
ctx.strokeStyle = '#3a2a12'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.stroke();
ctx.restore();

// 打出一拳：放射速度线
speedLines(cx, cy, 210, 560, 54, 0.22, 'rgba(246,214,122,1)');
speedLines(cx, cy, 200, 420, 30, 0.14, 'rgba(255,255,255,1)');

// 影子：斜的，说明光是有来处的
ctx.save();
ctx.globalAlpha = 0.42; ctx.fillStyle = '#070504';
// 草帽的影子
ctx.beginPath(); ctx.ellipse(760, 700, 150, 30, -0.34, 0, 6.3); ctx.fill();
// 小船的影子
ctx.beginPath(); ctx.ellipse(1010, 780, 120, 24, -0.3, 0, 6.3); ctx.fill();
ctx.restore();

// 草帽（戴着的那个）
strawHat(880, 590, 92, 0.1);
// 小船
ctx.save();
ctx.translate(1080, 700); ctx.rotate(-0.08);
ctx.beginPath(); ctx.moveTo(-90, 0); ctx.quadraticCurveTo(0, 42, 90, 0); ctx.closePath();
ctx.fillStyle = '#8a5a3b'; ctx.fill();
ctx.strokeStyle = 'rgba(40,25,12,0.5)'; ctx.lineWidth = 2; ctx.stroke();
ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -104); ctx.strokeStyle = '#e8c87a'; ctx.lineWidth = 5; ctx.stroke();
ctx.beginPath(); ctx.moveTo(2, -100); ctx.quadraticCurveTo(64, -66, 2, -18); ctx.closePath();
ctx.fillStyle = '#f2d894'; ctx.fill();
ctx.restore();

// 今天的一句：写在光里（起点左移，别顶到画布边缘）
ctx.save();
ctx.font = '30px "Kaiti SC","STKaiti","KaiTi",serif';
ctx.fillStyle = 'rgba(246,230,200,0.94)'; ctx.textAlign = 'left';
ctx.fillText('大圣死了，但那个位置，', 700, 140);
ctx.fillText('要由每一个后来的人去坐。', 700, 180);
ctx.font = '18px "PingFang SC","Microsoft YaHei",sans-serif';
ctx.fillStyle = 'rgba(246,214,122,0.7)';
ctx.fillText('—— 从「大圣残躯」想到的', 702, 214);

ctx.font = '20px "PingFang SC","Microsoft YaHei",sans-serif';
ctx.fillStyle = 'rgba(236,227,213,0.48)';
ctx.fillText('今天的一句来自：尼采的孩子 · 道德经的赤子 · 石猴那个孙', 700, 268);
ctx.fillText('按「我记下了」不做任何奖励动画，只在日历上留一个点。', 700, 300);
ctx.fillText('一年之后，365 个点会连成一句话。第一年看不到。', 700, 332);
ctx.restore();

// 进度点（日历上的点）
ctx.save();
for (let i = 0; i < 34; i++) {
  const x = 702 + (i % 17) * 24, y = 376 + Math.floor(i / 17) * 24;
  const filled = i < 21;
  ctx.beginPath(); ctx.arc(x, y, 5.8, 0, 6.3);
  if (filled) { ctx.fillStyle = 'rgba(232,163,61,0.9)'; ctx.fill(); }
  else { ctx.strokeStyle = 'rgba(232,163,61,0.28)'; ctx.lineWidth = 1.4; ctx.stroke(); }
}
ctx.restore();

// 二次元符号：连点三次之后的笑 + 星星
sparkle(300, 180, 16, 'rgba(246,214,122,0.85)');
sparkle(980, 420, 11, 'rgba(246,214,122,0.6)');
sparkle(1120, 300, 8, 'rgba(255,255,255,0.5)');
// 脸颊上的两条斜线（红晕）
ctx.save(); ctx.globalAlpha = 0.5; ctx.strokeStyle = '#e07a5f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
ctx.beginPath(); ctx.moveTo(cx - 108, cy + 4); ctx.lineTo(cx - 88, cy + 26); ctx.stroke();
ctx.beginPath(); ctx.moveTo(cx - 122, cy + 10); ctx.lineTo(cx - 102, cy + 32); ctx.stroke();
ctx.beginPath(); ctx.moveTo(cx + 88, cy + 4); ctx.lineTo(cx + 108, cy + 26); ctx.stroke();
ctx.beginPath(); ctx.moveTo(cx + 102, cy + 10); ctx.lineTo(cx + 122, cy + 32); ctx.stroke();
ctx.restore();

grain(0.055, '246,214,122');
caption('幻想稿 · 太阳之间 —— 二次元的三笔画的脸 + 打一拳的速度线 + 斜的影子（Canvas 静态渲染，未实现）');
`;

/* ------------------------------------------------------------------
   场景三：我的屋（等轴测 2.5D）
   ------------------------------------------------------------------ */
const MY_ROOM = `
${COMMON}
setup();
paper('#100d0a', '#0a0806');

// 等轴测投影
const OX = 720, OY = 200;
function iso(x, y, z) {
  return { x: OX + (x - y) * 0.866, y: OY + (x + y) * 0.5 - z };
}
function poly(pts, fill, stroke, lw) {
  ctx.beginPath();
  pts.forEach((p, i) => { const q = iso(p[0], p[1], p[2]); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); });
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

// 房间尺寸（格）
const S = 34;   // 一格对应的世界单位
const RW = 13 * S, RD = 11 * S, RH = 8 * S;

// 地板
poly([[0,0,0],[RW,0,0],[RW,RD,0],[0,RD,0]], '#2a2018', 'rgba(232,163,61,0.12)', 1);
// 地板木纹
ctx.save(); ctx.globalAlpha = 0.12; ctx.strokeStyle = '#e8c87a'; ctx.lineWidth = 0.6;
for (let i = 1; i < 13; i++) {
  const a = iso(i * S, 0, 0), b = iso(i * S, RD, 0);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
}
ctx.restore();

// 两面板墙
poly([[0,0,0],[0,0,RH],[0,RD,RH],[0,RD,0]], '#33261c', 'rgba(232,163,61,0.14)', 1);   // 左墙
poly([[0,0,0],[RW,0,0],[RW,0,RH],[0,0,RH]], '#3d2e22', 'rgba(232,163,61,0.14)', 1);   // 后墙

// 窗（开在后墙），外面是黄昏
const wx0 = 7 * S, wx1 = 11 * S, wz0 = 3.4 * S, wz1 = 6.4 * S;
poly([[wx0,0,wz0],[wx1,0,wz0],[wx1,0,wz1],[wx0,0,wz1]], '#f2b25c', 'rgba(60,35,10,0.5)', 2);
ctx.save(); ctx.globalAlpha = 0.5;
poly([[wx0,0,wz0],[wx1,0,wz0],[wx1,0,(wz0+wz1)/2],[wx0,0,(wz0+wz1)/2]], '#f6d67a');
ctx.restore();
// 窗棂
poly([[ (wx0+wx1)/2,0,wz0],[ (wx0+wx1)/2,0,wz1]], null, 'rgba(60,35,10,0.45)', 2);
poly([[wx0,0,(wz0+wz1)/2],[wx1,0,(wz0+wz1)/2]], null, 'rgba(60,35,10,0.45)', 2);

// 光柱从窗户打进来：一个斜的四边形
ctx.save(); ctx.globalAlpha = 0.15; ctx.fillStyle = '#f6d67a';
(function () {
  const a = iso(wx0, 0, wz1), b = iso(wx1, 0, wz1), c = iso(wx1, 6 * S, 0), d = iso(wx0, 6 * S, 0);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
})();
ctx.restore();
// 窗在地上的亮斑
ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = '#f6d67a';
poly([[wx0 + 1.4 * S, 2.6 * S, 0],[wx1 + 1.2 * S, 2.6 * S, 0],[wx1, 5.6 * S, 0],[wx0, 5.6 * S, 0]], '#f6d67a');
ctx.restore();

// 地毯
poly([[2.4*S, 3.2*S, 0],[6.6*S, 3.2*S, 0],[6.6*S, 7.6*S, 0],[2.4*S, 7.6*S, 0]], '#7a3b30', 'rgba(192,57,43,0.4)', 1.4);
poly([[2.9*S, 3.7*S, 0],[6.1*S, 3.7*S, 0],[6.1*S, 7.1*S, 0],[2.9*S, 7.1*S, 0]], null, 'rgba(246,214,122,0.22)', 1.2);

// 书桌（左墙前）
(function desk() {
  const x0 = 1.2*S, x1 = 4.6*S, y0 = 1.4*S, y1 = 3.4*S, h = 1.9*S;
  poly([[x0,y0,h],[x1,y0,h],[x1,y1,h],[x0,y1,h]], '#6b4a30');                        // 桌面
  poly([[x0,y0,h],[x0,y1,h],[x0,y1,0],[x0,y0,0]], '#4a3322');                        // 侧面
  poly([[x0,y0,h],[x1,y0,h],[x1,y0,0],[x0,y0,0]], '#5b3f29');                        // 正面
  // 桌上一盏台灯（亮着）
  const lx = 2.0*S, ly = 2.2*S;
  poly([[lx,ly,h],[lx,ly,h+0.16*S]], null, '#3a2a1c', 3);
  ctx.save();
  const lp = iso(lx, ly, h + 0.5*S);
  const lg = ctx.createRadialGradient(lp.x, lp.y, 2, lp.x, lp.y, 150);
  lg.addColorStop(0, 'rgba(246,214,122,0.75)'); lg.addColorStop(1, 'rgba(246,214,122,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lp.x, lp.y, 150, 0, 6.3); ctx.fill();
  ctx.restore();
  poly([[lx-0.5*S, ly, h+0.5*S],[lx+0.5*S, ly, h+0.5*S],[lx+0.28*S, ly, h+0.86*S],[lx-0.28*S, ly, h+0.86*S]], '#e8c87a', 'rgba(60,40,15,0.4)', 1.4);
})();

// 书架（后墙前，右侧）
(function shelf() {
  const x0 = 8.2*S, x1 = 11.6*S, y0 = 0.5*S, y1 = 1.9*S, h = 4.2*S;
  poly([[x0,y1,h],[x1,y1,h],[x1,y0,h],[x0,y0,h]], '#5b3f29');
  poly([[x0,y1,h],[x0,y1,0],[x1,y1,0],[x1,y1,h]], '#4a3322');
  // 三层隔板与书脊
  const colors = ['#c0392b','#e8a33d','#7a8b5a','#8a6a9a','#3f6d78','#b8724a'];
  for (let lv = 0; lv < 3; lv++) {
    const base = 0.7*S + lv * 1.15*S;
    for (let b = 0; b < 6; b++) {
      const bw = 0.16*S, bx = x0 + 0.22*S + b * 0.46*S;
      const bh = 0.72*S + ((b * 7 + lv * 3) % 3) * 0.08*S;
      const c = colors[(b + lv * 2) % colors.length];
      poly([[bx, y0 + 0.55*S, base],[bx + bw, y0 + 0.55*S, base],[bx + bw, y0 + 0.55*S, base + bh],[bx, y0 + 0.55*S, base + bh]], c);
      poly([[bx, y0 + 0.55*S, base + bh],[bx + bw, y0 + 0.55*S, base + bh],[bx + bw, y0 + 0.72*S, base + bh],[bx, y0 + 0.72*S, base + bh]], c);
    }
  }
})();

// 唱片机（地毯边）
(function gramophone() {
  const x0 = 7.4*S, x1 = 9.2*S, y0 = 4.4*S, y1 = 5.9*S, h = 0.55*S;
  poly([[x0,y0,h],[x1,y0,h],[x1,y1,h],[x0,y1,h]], '#5a4432');
  poly([[x0,y1,h],[x0,y1,0],[x1,y1,0],[x1,y1,h]], '#43301f');
  poly([[x0,y0,h],[x1,y0,h],[x1,y1,h],[x0,y1,h]], null, 'rgba(232,163,61,0.25)', 1);
  // 唱片
  const c = iso((x0+x1)/2, (y0+y1)/2, h + 0.02*S);
  ctx.save();
  ctx.beginPath(); ctx.ellipse(c.x, c.y, 46, 18, 0, 0, 6.3); ctx.fillStyle = '#1b1712'; ctx.fill();
  ctx.strokeStyle = 'rgba(232,163,61,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(c.x, c.y, 13, 5, 0, 0, 6.3); ctx.fillStyle = '#c0392b'; ctx.fill();
  ctx.restore();
})();

// 猫：几何加法（耳朵角度 + 眼睛形状 + 嘴线曲率）
// 注意绘制顺序：先影子，再身体，再头，最后五官 —— 否则眼睛会被身体盖掉
(function cat() {
  const cx = 5.0*S, cy = 8.5*S;
  const p = iso(cx, cy, 0);
  ctx.save(); ctx.translate(p.x, p.y);

  // 影子
  ctx.globalAlpha = 0.35; ctx.fillStyle = '#070504';
  ctx.beginPath(); ctx.ellipse(6, 4, 42, 13, 0, 0, 6.3); ctx.fill();
  ctx.globalAlpha = 1;

  // 尾巴（在身体后面）
  ctx.beginPath(); ctx.moveTo(24, -20); ctx.quadraticCurveTo(56, -34, 48, -62);
  ctx.strokeStyle = '#e2d5be'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();

  // 身体
  ctx.beginPath(); ctx.ellipse(0, -24, 32, 21, 0, 0, 6.3); ctx.fillStyle = '#e8dcc8'; ctx.fill();

  // 耳朵（先画，压在头下面）
  ctx.fillStyle = '#f0e6d4';
  ctx.beginPath(); ctx.moveTo(-14, -66); ctx.lineTo(-21, -90); ctx.lineTo(1, -70); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16, -66); ctx.lineTo(25, -90); ctx.lineTo(5, -70); ctx.closePath(); ctx.fill();

  // 头
  ctx.beginPath(); ctx.arc(2, -52, 23, 0, 6.3); ctx.fillStyle = '#f4ece0'; ctx.fill();

  // 眼睛（两点，位置抬到头部中线偏上，别被身体压住）
  ctx.fillStyle = '#2a2118';
  ctx.beginPath(); ctx.ellipse(-6, -54, 3.2, 4.4, 0, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(10, -54, 3.2, 4.4, 0, 0, 6.3); ctx.fill();

  // 嘴（上弯的线）
  ctx.beginPath(); ctx.arc(2, -46, 6.5, 0.18*Math.PI, 0.82*Math.PI);
  ctx.strokeStyle = '#2a2118'; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.stroke();

  // 胡须
  ctx.globalAlpha = 0.45; ctx.strokeStyle = '#2a2118'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-22, -48); ctx.lineTo(-38, -50); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-22, -44); ctx.lineTo(-38, -42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(26, -48); ctx.lineTo(42, -50); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(26, -44); ctx.lineTo(42, -42); ctx.stroke();
  ctx.restore();
})();

// 抽屉里露出来的彩蛋：一句句子
ctx.save();
ctx.font = '20px "Kaiti SC","STKaiti","KaiTi",serif';
ctx.fillStyle = 'rgba(232,163,61,0.8)';
ctx.fillText('抽屉里：爱就是给出你没有的东西，给一个不想要它的人。', 96, H - 96);
ctx.font = '17px "PingFang SC","Microsoft YaHei",sans-serif';
ctx.fillStyle = 'rgba(236,227,213,0.42)';
ctx.fillText('台灯一关，配乐从明亮调式换成低沉调式——光和声音是同一件事。', 96, H - 68);
ctx.restore();

seal(W - 120, H - 150, 64, '妙');
grain(0.055, '246,214,122');
caption('幻想稿 · 我的屋 —— 等轴测 2.5D：窗光、台灯、书架、唱片机、几何加法做的猫（Canvas 静态渲染，未实现）');
`;

const SCENES = [
  { js: HALL, name: '幻想稿-1-门厅' },
  { js: SUN_ROOM, name: '幻想稿-2-太阳之间' },
  { js: MY_ROOM, name: '幻想稿-3-我的屋' },
];

for (const scene of SCENES) {
  // 每个场景包一层 IIFE：三段脚本都在同一个执行上下文里跑，
  // 顶层 const 会互相冲突（W 重复声明）
  const result = await ev(`(() => {\n${scene.js}\n})(); true`);
  if (result) console.log('  ' + String(result).slice(0, 80));
  await sleep(700);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT, `${scene.name}.png`), Buffer.from(shot.data, 'base64'));
  console.log(`  ${scene.name} 已生成`);
}

console.log(`\n输出在 ${OUT}/`);
ws.close();
chrome.kill();
process.exit(0);
