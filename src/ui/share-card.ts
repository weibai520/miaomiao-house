/* ===========================================================
   share-card.ts —— 把一句话做成一张宣纸卡片
   ---------------------------------------------------------------
   完全用 Canvas 画，不依赖任何图片素材：
   纸色底、纸纹噪点、手绘边框、朱文印，全是算出来的。
   这样卡片和网站是同一套视觉，而不是贴一张图上去。
   =========================================================== */

import { el } from '@/core/dom';
import { readColor } from '@/core/token';
import { toast } from '@/ui/toast';
import type { Quote } from '@/data/quotes';

const W = 1080;
const H = 1350;
const PAD = 118;

/** 从 CSS 令牌取色，保证卡片和当前主题（亮/暗）一致。
    走 readColor 而不是 getPropertyValue：
    tokens.css 用 light-dark() 表达两套主题，后者拿到的是
    "light-dark(...)" 原文，canvas 会静默拒绝并保留上一笔的颜色。 */
function token(name: string, fallback: string): string {
  return readColor(name, fallback);
}

/** 按宽度断行。中文逐字断，英文按词断——混排时两种都要顾到 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';

  // 把文本切成"可断点"：连续的拉丁字母/数字算一个整体，汉字和标点各自独立
  const tokens = text.match(/[A-Za-z0-9'’\-]+|\s+|[^\s]/g) ?? [];

  for (const token of tokens) {
    const candidate = line + token;
    if (ctx.measureText(candidate).width > maxWidth && line.length > 0) {
      lines.push(line.trimEnd());
      line = token.trimStart();
    } else {
      line = candidate;
    }
  }
  if (line.trim().length > 0) lines.push(line.trimEnd());
  return lines;
}

/** 纸纹：在整张卡上撒极淡的噪点，避免大面积纯色显得像截图 */
function paintGrain(ctx: CanvasRenderingContext2D, inkRgb: string, alpha: number): void {
  const count = 26000;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const a = Math.random() * alpha;
    ctx.fillStyle = `rgba(${inkRgb}, ${a.toFixed(3)})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }
  ctx.restore();
}

/** 朱文印：红底白字的方印，故意画歪一点 */
function paintSeal(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, seal: string, sealInk: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-4 * Math.PI) / 180);
  ctx.fillStyle = seal;
  const r = size * 0.12;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(size, 0, size, size, r);
  ctx.arcTo(size, size, 0, size, r);
  ctx.arcTo(0, size, 0, 0, r);
  ctx.arcTo(0, 0, size, 0, r);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = sealInk;
  ctx.font = `${Math.round(size * 0.62)}px "Kaiti SC", "STKaiti", "KaiTi", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('妙', size / 2, size * 0.54);
  ctx.restore();
}

export interface CardOptions {
  /** 卡片右下角的小字 */
  footer?: string;
}

/** 画一张卡片，返回 canvas */
export function renderQuoteCard(q: Quote, opts: CardOptions = {}): HTMLCanvasElement {
  const paper = token('--paper', '#f4ede1');
  const paper2 = token('--paper-2', '#ebe1d1');
  const ink = token('--ink', '#1b1712');
  const ink3 = token('--ink-3', '#857a6a');
  const seal = token('--seal', '#c0392b');
  const sealInk = token('--seal-ink', '#fbe9e5');
  const line = token('--line-strong', 'rgba(27,23,18,0.3)');

  // 2 倍分辨率，导出后放大看也不糊
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('画不出卡片：拿不到 2D 上下文');
  ctx.scale(scale, scale);

  // 底：纸色 + 极淡的斜向渐变，模拟受光不均
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, paper2);
  grad.addColorStop(0.55, paper);
  grad.addColorStop(1, paper2);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;

  // 纸纹
  paintGrain(ctx, '27, 23, 18', 0.05);

  // 双线边框，内细外粗——像线装书的版框
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.strokeRect(PAD * 0.55, PAD * 0.55, W - PAD * 1.1, H - PAD * 1.1);
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.6;
  ctx.strokeRect(PAD * 0.72, PAD * 0.72, W - PAD * 1.44, H - PAD * 1.44);
  ctx.globalAlpha = 1;

  // 顶部小标
  ctx.fillStyle = seal;
  ctx.font = '26px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const kicker = q.tags.length > 0 ? q.tags.join(' · ').toUpperCase() : '无名';
  ctx.fillText(kicker, PAD, PAD + 22);

  // 正文：按字数选字号，短句要大，长句要能放下
  const maxWidth = W - PAD * 2;
  let fontSize = q.text.length <= 26 ? 74 : q.text.length <= 48 ? 60 : q.text.length <= 90 ? 48 : 40;
  let lines: string[] = [];
  for (;;) {
    ctx.font = `${fontSize}px "Kaiti SC", "STKaiti", "KaiTi", "Noto Serif SC", serif`;
    lines = wrapText(ctx, q.text, maxWidth);
    const lineHeight = fontSize * 1.72;
    const total = lines.length * lineHeight;
    // 上下各留 260：给标签和落款
    if (total <= H - 520 || fontSize <= 30) break;
    fontSize -= 2;
  }

  const lineHeight = fontSize * 1.72;
  const blockHeight = lines.length * lineHeight;
  let y = (H - blockHeight) / 2 + fontSize * 0.9;
  ctx.fillStyle = ink;
  ctx.font = `${fontSize}px "Kaiti SC", "STKaiti", "KaiTi", "Noto Serif SC", serif`;
  ctx.textAlign = 'left';
  for (const ln of lines) {
    ctx.fillText(ln, PAD, y);
    y += lineHeight;
  }

  // 落款
  let footY = y + 34;
  if (q.source) {
    ctx.fillStyle = ink3;
    ctx.font = '32px "Kaiti SC", "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'right';
    ctx.fillText(`—— ${q.source}`, W - PAD, footY);
    footY += 46;
  }

  // 批注（如果有）：用小字放在落款下面，和正文拉开距离
  if (q.note) {
    ctx.fillStyle = ink3;
    ctx.font = '28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    const noteLines = wrapText(ctx, q.note, maxWidth * 0.86).slice(0, 3);
    let ny = footY + 10;
    for (const ln of noteLines) {
      ctx.globalAlpha = 0.85;
      ctx.fillText(ln, PAD, ny);
      ny += 42;
    }
    ctx.globalAlpha = 1;
  }

  // 底部小字
  ctx.fillStyle = ink3;
  ctx.globalAlpha = 0.7;
  ctx.font = '24px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(opts.footer ?? '妙妙屋 · 无说教角', PAD, H - PAD * 0.72);
  ctx.globalAlpha = 1;

  // 朱文印
  paintSeal(ctx, W - PAD - 86, H - PAD * 0.5 - 86, 86, seal, sealInk);

  return canvas;
}

/** 把 canvas 变成 blob */
function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('导出图片失败'));
    }, 'image/png');
  });
}

/**
 * 生成卡片并弹出一个预览层。
 * 为什么不直接下载：用户通常想先看一眼再决定存不存，
 * 而且直接触发下载在不同浏览器里体验差别很大。
 */
export function shareQuoteCard(q: Quote): void {
  let canvas: HTMLCanvasElement;
  try {
    canvas = renderQuoteCard(q);
  } catch (err) {
    console.error(err);
    toast('卡片没画出来，看看控制台。');
    return;
  }

  canvas.className = 'share-card__image';
  const status = el('span', { class: 'quotes__source' }, '1080 × 1350 · PNG');

  const downloadButton = el('button', { type: 'button', class: 'btn btn--primary' }, '存下来');
  downloadButton.addEventListener('click', () => {
    void toBlob(canvas).then((blob) => {
      const url = URL.createObjectURL(blob);
      const a = el('a', { href: url, download: `妙妙屋-${q.id}.png` });
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast('存好了。');
    });
  });

  const copyButton = el('button', { type: 'button', class: 'btn' }, '复制图片');
  copyButton.addEventListener('click', () => {
    void (async () => {
      try {
        const blob = await toBlob(canvas);
        // ClipboardItem 不是所有浏览器都有，所以要判断
        const CI = (window as unknown as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
        if (!navigator.clipboard || !CI) {
          toast('这个浏览器不支持复制图片，用「存下来」。');
          return;
        }
        await navigator.clipboard.write([new CI({ 'image/png': blob })]);
        toast('图片在剪贴板里了。');
      } catch {
        toast('复制失败，用「存下来」吧。');
      }
    })();
  });

  const closeButton = el('button', { type: 'button', class: 'btn btn--ghost' }, '关上');
  const sheet = el(
    'div',
    { class: 'quotes__sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': '分享卡片' },
    el(
      'div',
      { class: 'share-card' },
      canvas,
      el('div', { class: 'quotes__actions' }, downloadButton, copyButton, status, closeButton),
    ),
  );

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
  };
  function close(): void {
    sheet.remove();
    document.removeEventListener('keydown', onKey);
  }
  closeButton.addEventListener('click', close);
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.append(sheet);
  downloadButton.focus({ preventScroll: true });
}
