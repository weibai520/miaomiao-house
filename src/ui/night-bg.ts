/* ===========================================================
   night-bg.ts —— 程序化背景（那张"天"）
   ---------------------------------------------------------------
   对标站用的是两张固定背景照片 + 加载时 blur(12px) scale(1.05) 过渡。
   我没有那些插画，也不打算放来路不明的图，所以这里**画**一张出来：
   星空 + 月晕 + 层叠的远山 + 近处的草，外加飘落的樱花瓣。

   为什么画而不放图：
   - 零素材、零授权问题，体积为 0
   - 随主题和屏幕尺寸实时变化
   - 和站点其他部分（封面渐变、印章、分享卡片）是同一种做法

   ---------------------------------------------------------------
   换皮时踩到的坑（2026-09）
   ---------------------------------------------------------------
   这里的颜色本来是写死的两套（按 dark 布尔值二选一）。
   换皮之后 CSS 换了色、canvas 没换，亮色下就变成"冷调纸面上压着一片暖灰"，
   整屏发浑。

   现在所有颜色都从 tokens.css 的 --bg-* 令牌读。
   但**不能**用 getPropertyValue —— 令牌的值是 light-dark(亮, 暗)，
   直接读出来是没解析的函数字符串，canvas 会静默拒绝。
   必须走 core/token 的 readColor。这一条在 core/token.ts 里有完整解释。
   =========================================================== */

import { readColor } from '@/core/token';
import { deviceTier } from '@/core/device-tier';

interface Star {
  x: number;
  y: number;
  r: number;
  base: number;
  phase: number;
  speed: number;
}

/** 一片樱花瓣。位置/角度/翻转都是独立的，所以看起来不像"一整片在下" */
interface Petal {
  x: number;
  y: number;
  size: number;
  rot: number;
  rotSpeed: number;
  vy: number;
  swayAmp: number;
  swayPhase: number;
  swaySpeed: number;
  /** cos 出来的 -1~1：横向压扁就是在"翻面"，比单纯旋转更像花瓣 */
  flatten: number;
  flattenSpeed: number;
  flattenPhase: number;
  alpha: number;
}

interface BgPalette {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  hill1: string;
  hill2: string;
  hill3: string;
  grass: string;
  star: string;
  moon: string;
  glow: string;
  petal: string;
  petalAlt: string;
  dark: boolean;
}

/** 当前是不是暗色。跟着 data-theme 走，没设就听系统的 */
function isDark(): boolean {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * 把颜色换成同色不同透明度。
 * 月晕要一圈圈淡下去，所以得从令牌色派生几档 alpha。
 * 解析不出来就原样返回 —— 宁可晕圈实一点，也不要画出个黑圆。
 */
function withAlpha(color: string, alpha: number): string {
  const m = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (!m) return color;
  return `rgba(${Math.round(Number(m[1]))}, ${Math.round(Number(m[2]))}, ${Math.round(Number(m[3]))}, ${alpha})`;
}

/**
 * 当前主题下的背景色板。
 * 每次真正要画之前调一次 —— readColor 内部会问浏览器，
 * 结果永远跟着当前 color-scheme 走，不需要自己维护缓存失效。
 */
function bgPalette(): BgPalette {
  const dark = isDark();
  return {
    skyTop: readColor('--bg-sky-top', dark ? '#151827' : '#e9f1fb'),
    skyMid: readColor('--bg-sky-mid', dark ? '#12141f' : '#f2ecf8'),
    skyLow: readColor('--bg-sky-low', dark ? '#0d0f19' : '#fdeff5'),
    hill1: readColor('--bg-hill-1', dark ? 'rgba(20,26,42,0.9)' : 'rgba(143,196,228,0.3)'),
    hill2: readColor('--bg-hill-2', dark ? 'rgba(14,19,32,0.95)' : 'rgba(185,178,221,0.28)'),
    hill3: readColor('--bg-hill-3', dark ? 'rgba(9,13,23,1)' : 'rgba(247,184,205,0.26)'),
    grass: readColor('--bg-grass', dark ? 'rgba(6,9,16,0.98)' : 'rgba(91,147,189,0.26)'),
    star: readColor('--bg-star', dark ? 'rgba(232,238,255,1)' : 'rgba(91,147,189,0.5)'),
    moon: readColor('--bg-moon', dark ? 'rgba(240,244,255,0.9)' : 'rgba(255,250,240,0.95)'),
    glow: readColor('--bg-glow', dark ? 'rgba(214,226,255,0.24)' : 'rgba(247,184,205,0.55)'),
    petal: readColor('--sakura', dark ? '#e59ab6' : '#f7b8cd'),
    petalAlt: readColor('--lavender', dark ? '#c3bce6' : '#b9b2dd'),
    dark,
  };
}

/** 画一次就够的静态层（远山、草），存成离屏画布复用 */
let staticLayer: HTMLCanvasElement | null = null;
let staticKey = '';

function buildStatic(w: number, h: number, p: BgPalette): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // 远山：三层，越远越淡，叠出纵深。
  // 亮色下要压得很淡——否则纸面上压着深色山影，看起来像脏了。
  const layers = [
    { y: 0.62, amp: 0.05, color: p.hill1, seed: 1.7 },
    { y: 0.72, amp: 0.045, color: p.hill2, seed: 3.9 },
    { y: 0.82, amp: 0.04, color: p.hill3, seed: 7.3 },
  ];
  for (const layer of layers) {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) {
      const t = x / w;
      const y =
        h * layer.y -
        Math.sin(t * 3.1 + layer.seed) * h * layer.amp -
        Math.sin(t * 7.7 + layer.seed * 2.3) * h * layer.amp * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
  }

  // 近处的草：底部一丛丛的竖线，带轻微弯曲
  ctx.strokeStyle = p.grass;
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * w;
    const baseY = h - Math.random() * h * 0.06;
    const len = h * (0.03 + Math.random() * 0.07);
    const lean = (Math.random() - 0.5) * len * 0.5;
    ctx.lineWidth = 0.8 + Math.random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + lean * 0.4, baseY - len * 0.6, x + lean, baseY - len);
    ctx.stroke();
  }

  return c;
}

/** 一片花瓣：两段二次曲线围成的柳叶形 */
function paintPetal(
  ctx: CanvasRenderingContext2D,
  petal: Petal,
  drawX: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(drawX, petal.y);
  ctx.rotate(petal.rot);
  // 压到接近 0 再从另一侧展开时，看起来就像花瓣翻了个面
  ctx.scale(Math.max(0.12, Math.abs(petal.flatten)), 1);
  ctx.globalAlpha = Math.max(0, Math.min(1, petal.alpha));
  ctx.fillStyle = color;
  ctx.beginPath();
  const s = petal.size;
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.95, -s * 0.15, 0, s);
  ctx.quadraticCurveTo(-s * 0.95, -s * 0.15, 0, -s);
  ctx.fill();
  ctx.restore();
}

export interface NightBackground {
  /** 挂到文档里的元素 */
  el: HTMLElement;
  setSection: (name: string) => void;
  destroy: () => void;
}

/**
 * 建一个固定不动的程序化背景。
 * 星星会呼吸、花瓣会飘，所以不能只画一次，得有一个轻量的循环。
 * 但为了省电：只在可见时跑；数量、像素密度、刷新率全部听设备分级的。
 */
export function createNightBackground(): NightBackground {
  const el = document.createElement('div');
  el.className = 'nightbg';
  el.setAttribute('aria-hidden', 'true');

  const glow = document.createElement('div');
  glow.className = 'nightbg__glow';
  const label = document.createElement('div');
  label.className = 'nightbg__section';
  el.append(glow, label);

  const canvas = document.createElement('canvas');
  canvas.className = 'nightbg__canvas';
  el.append(canvas);
  const ctx = canvas.getContext('2d');

  const tier = deviceTier();
  let settings = tier.settings();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let raf = 0;
  let stars: Star[] = [];
  let petals: Petal[] = [];
  let w = 0;
  let h = 0;
  let dpr = 1;
  let running = true;
  let lastDraw = 0;
  let lastFrameAt = 0;

  function makePetal(initial: boolean, seedIndex = 0): Petal {
    const size = 4 + Math.random() * 7;
    return {
      x: Math.random() * w,
      // 初始那一批随机撒在整屏，之后新生成的一律从顶上进来
      y: initial ? Math.random() * h : -size * 2 - Math.random() * h * 0.15,
      size,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.4,
      vy: 14 + Math.random() * 26,
      swayAmp: 12 + Math.random() * 30,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.4 + Math.random() * 0.7,
      flatten: 0.35 + Math.random() * 0.65,
      flattenSpeed: 0.5 + Math.random() * 1.1,
      flattenPhase: seedIndex + Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.45,
    };
  }

  function resize(): void {
    settings = tier.settings();
    dpr = Math.min(window.devicePixelRatio || 1, settings.maxDpr);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const p = bgPalette();
    const key = `${w}x${h}x${p.dark ? 'd' : 'l'}`;
    if (key !== staticKey) {
      staticLayer = buildStatic(w, h, p);
      staticKey = key;
    }

    // 星星数量跟着面积走，但设上限，再乘设备的粒子倍率
    const starCount = Math.min(190, Math.round((w * h) / 9000));
    stars = Array.from({ length: Math.round(starCount * settings.particleScale) }, () => ({
      x: Math.random() * w,
      y: Math.random() * h * 0.72,
      r: 0.5 + Math.random() * 1.5,
      base: 0.25 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.25 + Math.random() * 0.7,
    }));

    /* 花瓣：低端设备只留个位数，别为了好看把帧率吃掉。
       数量按面积算，宽屏不会稀疏得像漏画了。 */
    const petalBase = Math.min(58, Math.round((w * h) / 26000));
    const petalCount = Math.max(6, Math.round(petalBase * settings.particleScale));
    petals = Array.from({ length: petalCount }, (_, i) => makePetal(true, i));
  }

  function draw(now: number, dtMs: number): void {
    if (!ctx) return;
    const p = bgPalette();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 天空底色
    const sky = ctx.createLinearGradient(0, 0, w * 0.2, h);
    sky.addColorStop(0, p.skyTop);
    sky.addColorStop(0.5, p.skyMid);
    sky.addColorStop(1, p.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const t = now / 1000;

    // 星星：每颗有自己的呼吸相位，而不是整体闪烁
    if (settings.starTwinkle) {
      ctx.fillStyle = p.star;
      for (const s of stars) {
        const twinkle = s.base + Math.sin(t * s.speed + s.phase) * 0.28;
        ctx.globalAlpha = Math.max(0.05, Math.min(1, twinkle)) * (p.dark ? 1 : 0.5);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 月亮（暗色）/ 晨光（亮色）
    const mx = w * 0.78;
    const my = h * 0.18;
    const halo = ctx.createRadialGradient(mx, my, 4, mx, my, Math.max(w, h) * 0.34);
    halo.addColorStop(0, p.glow);
    halo.addColorStop(0.35, withAlpha(p.glow, 0.08));
    halo.addColorStop(1, withAlpha(p.glow, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);
    if (p.dark) {
      ctx.beginPath();
      ctx.arc(mx, my, 26, 0, Math.PI * 2);
      ctx.fillStyle = p.moon;
      ctx.fill();
    }

    // 静态层（远山 + 草）
    if (staticLayer) ctx.drawImage(staticLayer, 0, 0, w, h);

    /* 樱花瓣画在最后 —— 它是离镜头最近的一层。
       尊重 reduced-motion：位置摆好但不推进，等于一张静止的插画。 */
    const advance = reduceMotion ? 0 : dtMs / 1000;
    for (const petal of petals) {
      if (advance > 0) {
        petal.y += petal.vy * advance;
        petal.rot += petal.rotSpeed * advance;
        petal.flattenPhase += petal.flattenSpeed * advance;
        // cos 在 ±1 之间来回，花瓣就一会儿宽一会儿窄
        petal.flatten = Math.cos(petal.flattenPhase);
        if (petal.y - petal.size > h) Object.assign(petal, makePetal(false));
      }
      const sway = Math.sin(t * petal.swaySpeed + petal.swayPhase) * petal.swayAmp;
      paintPetal(ctx, petal, petal.x + sway, petal.size > 7 ? p.petal : p.petalAlt);
    }
    ctx.globalAlpha = 1;
  }

  function loop(now: number): void {
    if (!running) return;
    raf = requestAnimationFrame(loop);

    // 上报真实帧间隔，让分级模块能实测降档
    if (lastFrameAt > 0) tier.sampleFrame(now - lastFrameAt);
    lastFrameAt = now;

    // 低端设备限制刷新率
    const elapsed = now - lastDraw;
    if (elapsed < 1000 / settings.visualFps) return;
    lastDraw = now;
    draw(now, elapsed);
  }

  const onResize = (): void => {
    resize();
    draw(performance.now(), 0);
  };
  const onVisibility = (): void => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(raf);
    } else if (!running) {
      running = true;
      lastFrameAt = 0;
      raf = requestAnimationFrame(loop);
    }
  };
  /* 主题是加在 <html> 上的 data-theme 属性。
     换主题后立刻按新色板重画，不用等下一帧，
     否则切主题的瞬间会看到旧色板残留一闪。 */
  const themeObserver = new MutationObserver(() => {
    staticKey = '';
    resize();
    draw(performance.now(), 0);
  });

  resize();
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  // 动效偏好：只画一帧，不做呼吸和飘落
  if (reduceMotion) {
    draw(performance.now(), 0);
  } else {
    raf = requestAnimationFrame(loop);
  }

  return {
    el,
    setSection: (name) => {
      label.textContent = name;
    },
    destroy: () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      themeObserver.disconnect();
      el.remove();
    },
  };
}
