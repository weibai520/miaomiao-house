/* ===========================================================
   sketch.ts —— 手绘铅笔绘制工具箱
   ---------------------------------------------------------------
   目标：不用任何图片素材，用代码画出"铅笔手绘"的质感。

   技法来源：参考项目 portfolio-itom 的视觉语言（手绘走廊、
   铅笔贴图、画框"自己画完"）。但它的美术资产是版权保留的，
   所以这里不是搬运贴图，而是**把那种质感用算法重新实现**：
     · 线不是直的，是带手抖的
     · 线不是一条，是两根错开的（Rough.js 的核心思路）
     · 明暗不是渐变，是排线（hatching）
     · 纸面不是纯色，是有噪点的

   这样做的好处：零体积、可无限缩放不糊、颜色跟着主题走、
   而且每个元素都"画得略有不同"——手绘的魅力正在于不完美。

   所有函数都在一个 2D context 上工作，不依赖 DOM 之外的东西。
   =========================================================== */

import { readColor } from '@/core/token';

export interface SketchOptions {
  /** 线条颜色 */
  stroke?: string;
  /** 线宽 */
  width?: number;
  /** 手抖幅度（像素）。越大越潦草 */
  roughness?: number;
  /** 画几条错开的线。1 条太干净，3 条太乱，2 条最像手绘 */
  passes?: number;
  /** 填充方式：不填 / 排线 / 淡彩 */
  fill?: 'none' | 'hatch' | 'wash';
  /** 填充颜色 */
  fillColor?: string;
  /** 排线间距 */
  hatchGap?: number;
  /** 随机种子，同一个种子画出来一样（便于稳定渲染） */
  seed?: number;
}

/* 默认色**不能**写成模块级常量：
   模块求值发生在 main.ts 的 applyTheme() 之前，
   那一刻读令牌读到的是"还没上主题"的值，而且会被永久缓存下来。
   所以做成函数，每次真正要画的时候现读。 */
function defaults(): Required<Omit<SketchOptions, 'seed'>> {
  const ink = readColor('--ink', '#46506b');
  return {
    stroke: ink,
    width: 1.6,
    roughness: 1.6,
    passes: 2,
    fill: 'none',
    fillColor: ink,
    hatchGap: 6,
  };
}

/* ------------------------------------------------------------------
   确定性随机：同一个种子给出同一串数。
   为什么要确定性：卡片重绘（滚动回来、窗口 resize）时线条不能变，
   否则用户会看到画面在"抽搐"。
   ------------------------------------------------------------------ */

function makeRandom(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    a >>>= 0;
    return a / 4294967296;
  };
}

/** 从任意字符串得到一个种子 */
export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ------------------------------------------------------------------
   基础：一段带手抖的线
   ------------------------------------------------------------------ */

interface Pt {
  x: number;
  y: number;
}

/**
 * 把一串点连成"手绘线"：
 * 不是 moveTo/lineTo 直连，而是给每个点加偏移，再用二次贝塞尔平滑。
 * 这样出来的线既抖又顺，像人手一下画出来的，而不是折线。
 *
 * offset：整条线沿法线方向的平移量。多遍描边靠它错开——
 * **关键是两遍共用同一条中心线**，只做固定偏移。
 * 如果两遍各自独立抖动，就会变成两条分叉的线，看着像没对齐，而不是铅笔重叠。
 */
function strokePath(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  rnd: () => number,
  roughness: number,
  offset = 0,
): void {
  if (pts.length < 2) return;

  const jitter = (p: Pt): Pt => ({
    x: p.x + (rnd() - 0.5) * roughness * 2,
    y: p.y + (rnd() - 0.5) * roughness * 2,
  });

  const j = pts.map(jitter);

  // 法线方向：用首尾两点估一个整体方向即可（形状都是简单的闭合轮廓）
  if (offset !== 0) {
    const a = j[0]!;
    const b = j[j.length - 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    for (const p of j) {
      p.x += nx * offset;
      p.y += ny * offset;
    }
  }

  ctx.beginPath();
  ctx.moveTo(j[0]!.x, j[0]!.y);
  for (let i = 1; i < j.length - 1; i++) {
    const cur = j[i]!;
    const next = j[i + 1]!;
    const mx = (cur.x + next.x) / 2;
    const my = (cur.y + next.y) / 2;
    ctx.quadraticCurveTo(cur.x, cur.y, mx, my);
  }
  const last = j[j.length - 1]!;
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

/**
 * 多遍描边：所有遍共用同一条中心线。
 * 每遍用不同的固定偏移互相错开一点点（约 0.9px），
 * 视觉上就是"铅笔描了两下"，而不是两条线。
 */
function multiPassStroke(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  rnd: () => number,
  roughness: number,
  passes: number,
  width: number,
): void {
  for (let p = 0; p < passes; p++) {
    ctx.globalAlpha = p === 0 ? 1 : 0.55;
    ctx.lineWidth = width * (p === 0 ? 1 : 0.85);
    // 第 0 遍是主线，之后每遍错开一点，方向交替，避免整体往一侧偏
    const offset = p === 0 ? 0 : (p % 2 === 1 ? 1 : -1) * Math.ceil(p / 2) * 0.9;
    strokePath(ctx, pts, rnd, roughness, offset);
  }
}

/** 把矩形的四条边拆成点（带一点弧度的直边） */
function rectPoints(x: number, y: number, w: number, h: number, bow: number, rnd: () => number): Pt[][] {
  // bow 是"边向内凹/向外凸"的幅度，让矩形不至于像尺子画的
  const b = () => (rnd() - 0.5) * bow;
  return [
    [
      { x, y },
      { x: x + w / 2 + b(), y: y + b() },
      { x: x + w, y },
    ],
    [
      { x: x + w, y },
      { x: x + w + b(), y: y + h / 2 + b() },
      { x: x + w, y: y + h },
    ],
    [
      { x: x + w, y: y + h },
      { x: x + w / 2 + b(), y: y + h + b() },
      { x, y: y + h },
    ],
    [
      { x, y: y + h },
      { x: x + b(), y: y + h / 2 + b() },
      { x, y },
    ],
  ];
}

/* ------------------------------------------------------------------
   排线填充（铅笔阴影）
   ------------------------------------------------------------------ */

function hatchFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  gap: number,
  rnd: () => number,
  roughness: number,
): void {
  /* 排线的几何：沿 45° 方向铺平行线。
     正确做法是求"矩形在法线方向上的投影宽度"，然后按 gap 等分——
     之前直接用对角线长度当范围，导致小矩形里只落下一条线。 */
  const angle = -Math.PI / 4 + (rnd() - 0.5) * 0.12;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  // 法线方向
  const nx = -dy;
  const ny = dx;

  // 四个角在法线上的投影范围
  const corners: Array<[number, number]> = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  let minN = Infinity;
  let maxN = -Infinity;
  for (const [cx, cy] of corners) {
    const n = cx * nx + cy * ny;
    if (n < minN) minN = n;
    if (n > maxN) maxN = n;
  }

  // 沿法线每隔 gap 铺一条线，线的长度取对角线的两倍保证穿透整块
  const span = maxN - minN;
  const count = Math.max(1, Math.ceil(span / gap));
  const actualGap = span / count;
  const along = Math.hypot(w, h) * 1.5;

  for (let i = 0; i <= count; i++) {
    const n = minN + i * actualGap;
    // 线的中点：矩形中心在法线上的投影位置 + 偏移
    const centerN = ((x + w / 2) * nx + (y + h / 2) * ny);
    const shift = n - centerN;
    const mx = x + w / 2 + nx * shift;
    const my = y + h / 2 + ny * shift;
    const p1 = { x: mx - dx * along, y: my - dy * along };
    const p2 = { x: mx + dx * along, y: my + dy * along };
    strokePath(
      ctx,
      [p1, { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, p2],
      rnd,
      roughness * 0.4,
    );
  }
}

/* ------------------------------------------------------------------
   对外：手绘矩形
   ------------------------------------------------------------------ */

export function sketchRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: SketchOptions = {},
): void {
  const o = { ...defaults(), ...opts };
  const rnd = makeRandom(o.seed ?? 12345);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 填充：先铺底色
  if (o.fill === 'wash') {
    ctx.fillStyle = o.fillColor;
    ctx.globalAlpha = 0.1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.06);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (o.fill === 'hatch') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = o.fillColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(0.6, o.width * 0.5);
    hatchFill(ctx, x, y, w, h, o.hatchGap, rnd, o.roughness);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // 描边：多遍共用中心线，只做小偏移
  ctx.strokeStyle = o.stroke;
  for (const seg of rectPoints(x, y, w, h, o.roughness * 2.2, rnd)) {
    multiPassStroke(ctx, seg, rnd, o.roughness, o.passes, o.width);
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ------------------------------------------------------------------
   对外：手绘椭圆 / 圆
   ------------------------------------------------------------------ */

export function sketchEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  opts: SketchOptions = {},
): void {
  const o = { ...defaults(), ...opts };
  const rnd = makeRandom(o.seed ?? 777);

  ctx.save();
  ctx.lineCap = 'round';

  // 圆不是闭合的：起点和终点故意错开一点，这是手绘最明显的特点
  const startAngle = rnd() * Math.PI * 2;
  const endAngle = startAngle + Math.PI * 2 + (rnd() - 0.5) * 0.35;

  if (o.fill === 'wash') {
    ctx.fillStyle = o.fillColor;
    ctx.globalAlpha = 0.1;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = o.stroke;
  const pts: Pt[] = [];
  const segments = 26;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const a = startAngle + (endAngle - startAngle) * t;
    // 半径也抖：手画的圆不是正圆
    const wobble = 1 + (rnd() - 0.5) * (o.roughness / Math.max(rx, ry)) * 3;
    pts.push({ x: cx + Math.cos(a) * rx * wobble, y: cy + Math.sin(a) * ry * wobble });
  }
  multiPassStroke(ctx, pts, rnd, o.roughness * 0.6, o.passes, o.width);

  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ------------------------------------------------------------------
   对外：手绘折线（用于分隔线、箭头、坐标轴）
   ------------------------------------------------------------------ */

export function sketchLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: SketchOptions = {},
): void {
  const o = { ...defaults(), ...opts };
  const rnd = makeRandom(o.seed ?? 99);

  ctx.save();
  ctx.strokeStyle = o.stroke;
  ctx.lineCap = 'round';
  const mid = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  multiPassStroke(ctx, [{ x: x1, y: y1 }, mid, { x: x2, y: y2 }], rnd, o.roughness, o.passes, o.width);
  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ------------------------------------------------------------------
   对外：纸张底噪
   在给定区域内撒极淡的噪点，模拟纸的纤维。
   预渲染到离屏画布缓存起来，不要每帧算。
   ------------------------------------------------------------------ */

const grainCache = new Map<string, HTMLCanvasElement>();

export function paperGrain(
  width: number,
  height: number,
  density = 0.5,
  ink = '58,50,38',
): HTMLCanvasElement {
  const key = `${width}x${height}x${density}x${ink}`;
  const cached = grainCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  if (g) {
    const count = Math.round(width * height * 0.06 * density);
    for (let i = 0; i < count; i++) {
      g.fillStyle = `rgba(${ink},${(Math.random() * 0.05).toFixed(3)})`;
      g.fillRect(Math.random() * width, Math.random() * height, 1.2, 1.2);
    }
  }
  grainCache.set(key, c);
  return c;
}

/* ------------------------------------------------------------------
   "自己画完"（paint reveal）
   ---------------------------------------------------------------
   这是他那个获奖效果的机制：画框不是一次出现，而是**随着你靠近
   一点点被画出来**。

   实现思路（Canvas 2D 版本）：
     每一帧清空画布 → 用一个"进度"参数画出前 p 比例的笔画。
     关键是**逐段绘制**而不是整体淡入——
     所以 strokePath 要支持"只画到第几段"。
   ------------------------------------------------------------------ */

/** 一个可以被逐步画出来的形状 */
export interface Drawable {
  /** 画到 progress（0~1）时的样子 */
  draw: (ctx: CanvasRenderingContext2D, progress: number) => void;
  /** 完全画完需要多久（毫秒），用于自动播放 */
  duration: number;
}

/**
 * 建一个"手绘矩形 + 排线"的可逐步绘制对象。
 * progress 0 = 空白，1 = 画完。
 */
export function handDrawnBox(
  x: number,
  y: number,
  w: number,
  h: number,
  opts: SketchOptions & { duration?: number } = {},
): Drawable {
  const o = { ...defaults(), ...opts };
  const seed = o.seed ?? 12345;

  return {
    duration: opts.duration ?? 900,
    draw: (ctx, progress) => {
      const p = Math.max(0, Math.min(1, progress));
      if (p <= 0) return;

      // 把进度分成三段：轮廓 → 排线 → 收尾
      const outlineP = Math.min(1, p / 0.6);
      const hatchP = Math.max(0, (p - 0.55) / 0.45);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 排线先铺（在被轮廓盖住之前），并且按 hatchP 逐条出现
      if (o.fill === 'hatch' && hatchP > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.strokeStyle = o.fillColor;
        ctx.globalAlpha = 0.26 * hatchP;
        ctx.lineWidth = Math.max(0.6, o.width * 0.5);
        hatchFill(ctx, x, y, w, h, o.hatchGap, makeRandom(seed + 31), o.roughness);
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      // 轮廓：四条边按顺序依次画出来
      ctx.strokeStyle = o.stroke;
      const rnd = makeRandom(seed);
      const segs = rectPoints(x, y, w, h, o.roughness * 2.2, rnd);

      const totalSegs = segs.length;
      const drawn = outlineP * totalSegs;
      for (let i = 0; i < totalSegs; i++) {
        const segProgress = Math.max(0, Math.min(1, drawn - i));
        if (segProgress <= 0) break;
        for (let pass = 0; pass < o.passes; pass++) {
          ctx.globalAlpha = pass === 0 ? 1 : 0.5;
          ctx.lineWidth = o.width * (pass === 0 ? 1 : 0.8);
          drawPathPartial(ctx, segs[i]!, makeRandom(seed + i * 7 + pass * 13), o.roughness, segProgress);
        }
      }

      ctx.globalAlpha = 1;
      ctx.restore();
    },
  };
}

/** 只画出一段路径的前 p 比例（这是"自己画完"的关键） */
function drawPathPartial(
  ctx: CanvasRenderingContext2D,
  pts: Pt[],
  rnd: () => number,
  roughness: number,
  p: number,
): void {
  if (pts.length < 2 || p <= 0) return;

  const j = pts.map((pt) => ({
    x: pt.x + (rnd() - 0.5) * roughness * 2,
    y: pt.y + (rnd() - 0.5) * roughness * 2,
  }));

  // 需要画出的总长度比例 → 找到对应的点数
  const segCount = j.length - 1;
  const exact = p * segCount;
  const fullSegs = Math.floor(exact);
  const partial = exact - fullSegs;

  ctx.beginPath();
  ctx.moveTo(j[0]!.x, j[0]!.y);
  for (let i = 1; i <= fullSegs && i < j.length; i++) {
    ctx.lineTo(j[i]!.x, j[i]!.y);
  }
  // 最后一段画一半：用插值点
  if (fullSegs < segCount && partial > 0) {
    const a = j[fullSegs]!;
    const b = j[fullSegs + 1]!;
    ctx.lineTo(a.x + (b.x - a.x) * partial, a.y + (b.y - a.y) * partial);
  }
  ctx.stroke();
}

/* ------------------------------------------------------------------
   对外：一个简单的"进度驱动器"
   挂在渲染循环里，按时间推进若干个 Drawable。
   ------------------------------------------------------------------ */

export interface RevealController {
  /** 每帧调用，推进进度；返回是否全部画完 */
  tick: (dtMs: number) => boolean;
  /** 手动设置进度（用于滚动驱动或鼠标靠近驱动） */
  setProgress: (p: number) => void;
  /** 当前应该用于绘制的进度（已含缓动） */
  value: () => number;
  /** 目标进度 */
  target: () => number;
  setTarget: (p: number) => void;
  done: () => boolean;
}

export function createReveal(duration = 900, initialTarget = 0): RevealController {
  let current = initialTarget;
  let goal = initialTarget;

  return {
    value: () => current,
    target: () => goal,
    setTarget: (p) => {
      goal = Math.max(0, Math.min(1, p));
    },
    setProgress: (p) => {
      current = Math.max(0, Math.min(1, p));
      goal = current;
    },
    tick: (dtMs) => {
      // 按时间比例追目标，并且"越接近越慢"——
      // 手画的收尾会自然放慢，线性推进看起来像机械扫描
      const speed = Math.min(1, (dtMs / duration) * 2.6);
      const diff = goal - current;
      if (Math.abs(diff) < 0.0015) {
        current = goal;
      } else {
        current += diff * speed;
      }
      return current >= 1;
    },
    done: () => current >= 1,
  };
}
