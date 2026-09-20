/* ===========================================================
   sketch-hero.ts —— 首页的手绘装饰（"自己画完"）
   ---------------------------------------------------------------
   参考项目 portfolio-itom 的获奖效果：画框不是一次出现，
   而是**随着你靠近一点点被画出来**。

   这里的做法：
     · 页面上有一个 canvas，画一顶草帽 + 一轮月亮 + 几笔涂鸦
     · 初始进度 0（空白），滚到可见区域 / 鼠标靠近 → 进度升到 1
     · 每一帧按当前进度重画，所以看起来像有人在纸上画
     · 尊重 prefers-reduced-motion：直接画完，不做动画

   为什么用 canvas 而不是 SVG：
     这些形状是"每次画都略有不同"的（手抖用的是确定性种子，
     但形状参数会跟着主题和尺寸变），canvas 更好控制。
   =========================================================== */

import { el } from '@/core/dom';
import { readColor } from '@/core/token';
import {
  createReveal,
  handDrawnBox,
  paperGrain,
  sketchLine,
  type Drawable,
} from '@/core/sketch';

export interface SketchHero {
  el: HTMLElement;
  destroy: () => void;
}

/** 色板从 CSS 令牌读，保证跟随明暗主题。
    必须走 readColor：tokens.css 用 light-dark() 写两套主题，
    直接 getPropertyValue 拿到的是未解析的函数字符串，canvas 会静默拒绝。 */
function palette(): { ink: string; seal: string; sun: string; paper: string } {
  return {
    ink: readColor('--ink', '#46506b'),
    seal: readColor('--seal', '#c04a72'),
    sun: readColor('--sun', '#f0c274'),
    paper: readColor('--paper', '#f4f7fc'),
  };
}

/**
 * 建一块手绘装饰画布。
 * width / height 是 CSS 像素；内部按 devicePixelRatio 放大，保证不糊。
 */
export function createSketchHero(width = 420, height = 240): SketchHero {
  const canvas = el('canvas', { class: 'sketch-hero__canvas' }) as HTMLCanvasElement;
  canvas.setAttribute('aria-hidden', 'true');
  const wrap = el('div', { class: 'sketch-hero' }, canvas);

  const ctx = canvas.getContext('2d');
  let raf = 0;
  let running = true;
  let destroyed = false;
  let lastTime = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let grain: HTMLCanvasElement | null = null;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reveal = createReveal(1100, reduceMotion ? 1 : 0);

  /* ---------------- 形状清单 ----------------
     每个形状都是一个"可被逐步画出来"的对象。 */
  let shapes: Array<{ drawable: Drawable; kind: 'frame' | 'hat' | 'moon' | 'doodle' }> = [];

  function buildShapes(): void {
    const p = palette();
    const W = width;
    const H = height;

    // 外框：整幅画的边界
    const frame = handDrawnBox(14, 12, W - 28, H - 24, {
      seed: 20260826,
      stroke: p.ink,
      width: 1.5,
      roughness: 1.5,
      passes: 2,
      duration: 1000,
    });

    // 草帽：圆帽檐 + 弧顶 + 红带（只用曲线，不引图片）
    const hat: Drawable = {
      duration: 700,
      draw: (c, progress) => {
        if (progress <= 0) return;
        const cx = W * 0.66;
        const cy = H * 0.52;
        const rx = W * 0.19;

        // 帽檐（椭圆），按进度画一部分
        c.save();
        c.strokeStyle = p.sun;
        c.lineWidth = 2;
        c.lineCap = 'round';
        const segs = 30;
        const drawn = progress * segs;
        c.beginPath();
        for (let i = 0; i <= segs; i++) {
          if (i > drawn) break;
          const a = (i / segs) * Math.PI * 2 - Math.PI / 2;
          const wob = 1 + Math.sin(a * 3 + 1.2) * 0.05;
          const x = cx + Math.cos(a) * rx * wob;
          const y = cy + Math.sin(a) * rx * 0.34 * wob;
          if (i === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();

        // 帽顶
        if (progress > 0.45) {
          const hp = Math.min(1, (progress - 0.45) / 0.55);
          c.beginPath();
          const hSegs = 18;
          for (let i = 0; i <= hSegs; i++) {
            if (i / hSegs > hp) break;
            const t = i / hSegs;
            const a = Math.PI * (1 + t);
            const x = cx + Math.cos(a) * rx * 0.48;
            const y = cy - 6 + Math.sin(a) * rx * 0.3;
            if (i === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.stroke();
        }

        // 红带
        if (progress > 0.8) {
          c.strokeStyle = p.seal;
          c.lineWidth = 2.6;
          c.beginPath();
          c.ellipse(cx, cy - 4, rx * 0.48, rx * 0.1, 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      },
    };

    // 月亮：一弯
    const moon: Drawable = {
      duration: 500,
      draw: (c, progress) => {
        if (progress <= 0) return;
        const mx = W * 0.24;
        const my = H * 0.38;
        const r = W * 0.085;
        c.save();
        c.strokeStyle = p.ink;
        c.lineWidth = 1.6;
        c.lineCap = 'round';
        // 外弧
        const segs = 22;
        c.beginPath();
        for (let i = 0; i <= segs; i++) {
          if (i / segs > progress) break;
          const a = -Math.PI * 0.6 + (i / segs) * Math.PI * 1.7;
          const x = mx + Math.cos(a) * r;
          const y = my + Math.sin(a) * r;
          if (i === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
        if (progress > 0.7) {
          c.globalAlpha = (progress - 0.7) / 0.3;
          c.beginPath();
          c.arc(mx + r * 0.42, my - r * 0.1, r * 0.86, -Math.PI * 0.55, Math.PI * 0.55);
          c.stroke();
        }
        c.restore();
      },
    };

    shapes = [
      { drawable: frame, kind: 'frame' },
      { drawable: hat, kind: 'hat' },
      { drawable: moon, kind: 'moon' },
    ];

    // 涂鸦：几条随手画的短线和点，让画面不空
    const rnd = (() => {
      let a = 4242;
      return () => {
        a = (a * 1103515245 + 12345) & 0x7fffffff;
        return a / 0x7fffffff;
      };
    })();
    for (let i = 0; i < 7; i++) {
      const x0 = W * (0.08 + rnd() * 0.3);
      const y0 = H * (0.68 + rnd() * 0.22);
      const len = W * (0.05 + rnd() * 0.07);
      const ang = (rnd() - 0.5) * 0.8;
      shapes.push({
        kind: 'doodle',
        drawable: {
          duration: 120,
          draw: (c, progress) => {
            if (progress <= 0) return;
            sketchLine(c, x0, y0, x0 + Math.cos(ang) * len * progress, y0 + Math.sin(ang) * len * progress, {
              seed: 9000 + i * 17,
              stroke: p.ink,
              width: 1.1,
              roughness: 1.8,
              passes: 1,
            });
          },
        },
      });
    }
  }

  /* ---------------- 尺寸 ---------------- */
  function resize(): void {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    grain = paperGrain(Math.round(width), Math.round(height), 0.9);
  }

  /* ---------------- 绘制 ---------------- */
  function render(progress: number): void {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (grain) ctx.drawImage(grain, 0, 0, width, height);

    // 每个形状分到一段进度区间，依次画出来（而不是一起淡入）
    const n = shapes.length;
    for (let i = 0; i < n; i++) {
      const start = i / n;
      const local = Math.max(0, Math.min(1, (progress - start) * n));
      shapes[i]!.drawable.draw(ctx, local);
    }
  }

  function loop(time: number): void {
    if (!running || destroyed) return;
    raf = requestAnimationFrame(loop);
    const dt = lastTime === 0 ? 16 : Math.min(64, time - lastTime);
    lastTime = time;
    // createReveal 内部已经做了缓动（不是线性追目标），
    // 所以这里直接取它的当前值来画，不要再套一层平滑——
    // 两层缓动叠加会让"画"的动作拖泥带水，失去笔画感。
    reveal.tick(dt);
    render(reveal.value());
  }

  /* ---------------- 触发 ----------------
     两种触发方式取其一：
       · 进入视口（IntersectionObserver）
       · 鼠标靠近（pointerenter）
     这样无论用户是滚下来的还是直接移过去的，都能看到它被画出来。 */
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          reveal.setTarget(1);
          io.disconnect();
        }
      }
    },
    { threshold: 0.25 },
  );

  resize();
  buildShapes();
  render(0);
  io.observe(wrap);
  canvas.addEventListener('pointerenter', () => reveal.setTarget(1));
  // 减少动效偏好下直接给满
  if (reduceMotion) reveal.setProgress(1);
  raf = requestAnimationFrame(loop);

  return {
    el: wrap,
    destroy: () => {
      destroyed = true;
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      wrap.remove();
    },
  };
}
