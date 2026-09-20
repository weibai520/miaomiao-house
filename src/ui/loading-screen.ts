/* ===========================================================
   loading-screen.ts —— 加载页
   ---------------------------------------------------------------
   对标站的做法（从它 HTML/CSS 里挖出来的实据）：
     @keyframes loading-bar{0%{width:0}50%{width:40%;margin-left:30%}to{width:0;margin-left:100%}}
     .animate-loading-bar{animation:loading-bar 1.8s ease ...}
   也就是说那根条是**来回扫的**，不是真进度——这是一种诚实的欺骗：
   反正你不知道还剩多少，扫动的条看起来像在干活。

   我这里保留这个做法（CSS 动画，和站点其他动画一样用令牌里的缓动），
   但**另外加一圈真进度**：用 stroke-dasharray 反映三个真实里程碑
   （字体就绪 / 资源加载完 / 应用挂载完）。外层还有一圈 conic-gradient
   在转，和头像那圈的视觉一致。
   =========================================================== */

import { asset } from '@/core/asset';
import { el } from '@/core/dom';

export interface LoadingScreen {
  /** 挂到文档里的根节点。调用方负责 append。 */
  el: HTMLElement;
  /** 完成度 0~1（只涨不跌） */
  setProgress: (value: number) => void;
  /** 换一行小字 */
  setStage: (text: string) => void;
  /** 淡出并移除 */
  finish: () => Promise<void>;
  isDone: () => boolean;
}

const RING_R = 46; // 进度圈半径（viewBox 120×120 内）
const RING_C = 2 * Math.PI * RING_R;

export function createLoadingScreen(): LoadingScreen {
  /* ---------------- 头像圈 ---------------- */
  const avatar = el('img', {
    class: 'loading__avatar',
    src: asset('/avatar/weibai-512.png'),
    alt: '',
    'aria-hidden': 'true',
    draggable: 'false',
  });

  // 真进度圈：svg 画在头像外面
  const progressRing = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  progressRing.setAttribute('viewBox', '0 0 120 120');
  progressRing.setAttribute('class', 'loading__ring-svg');
  progressRing.setAttribute('aria-hidden', 'true');
  const track = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  track.setAttribute('cx', '60');
  track.setAttribute('cy', '60');
  track.setAttribute('r', String(RING_R));
  track.setAttribute('class', 'loading__ring-track');
  const bar = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  bar.setAttribute('cx', '60');
  bar.setAttribute('cy', '60');
  bar.setAttribute('r', String(RING_R));
  bar.setAttribute('class', 'loading__ring-bar');
  bar.setAttribute('stroke-dasharray', String(RING_C));
  bar.setAttribute('stroke-dashoffset', String(RING_C));
  progressRing.append(track, bar);

  // 转圈的那层光晕（conic-gradient，靠 CSS 动画转）
  const halo = el('div', { class: 'loading__halo', 'aria-hidden': 'true' });

  const avatarWrap = el('div', { class: 'loading__avatar-wrap' }, halo, avatar, progressRing);

  /* ---------------- 名字与条 ---------------- */
  const name = el('div', { class: 'loading__name' }, '未白');
  const nameSub = el('div', { class: 'loading__name-sub' }, '妙 妙 屋 · M I A O M I A O');

  const sweep = el('div', { class: 'loading__sweep', 'aria-hidden': 'true' });
  const sweepInner = el('div', { class: 'loading__sweep-bar' });
  sweep.append(sweepInner);

  const stage = el('div', { class: 'loading__stage', role: 'status', 'aria-live': 'polite' }, '正在载入…');

  const root = el(
    'div',
    { class: 'loading', role: 'dialog', 'aria-label': '正在加载' },
    el('div', { class: 'loading__inner' }, avatarWrap, name, nameSub, sweep, stage),
  );

  /* ---------------- 进度驱动 ---------------- */
  let shown = 0;
  let removed = false;

  function setProgress(value: number): void {
    // 只涨不跌：回退会让人以为出错了
    const next = Math.max(shown, Math.min(1, value));
    if (next === shown) return;
    shown = next;
    bar.setAttribute('stroke-dashoffset', String(RING_C * (1 - next)));
  }

  function setStage(text: string): void {
    if (removed) return;
    stage.textContent = text;
  }

  async function finish(): Promise<void> {
    if (removed) return;
    setProgress(1);
    setStage('好了');
    // 让最后一格进度先画出来，再淡出——不要"刚满就消失"
    await new Promise((r) => window.setTimeout(r, 260));
    root.classList.add('loading--done');
    await new Promise((r) => window.setTimeout(r, 620));
    root.remove();
    removed = true;
  }

  return {
    el: root,
    setProgress,
    setStage,
    finish,
    isDone: () => removed,
  };
}

/**
 * 把真实加载过程映射成进度：三个里程碑 + 资源计数器。
 * 这样进度不是编的；但也做了保底，避免资源数一直不落地时卡在中间。
 */
export function trackLoading(onProgress: (v: number, stage: string) => void): () => void {
  const started = performance.now();

  const step = (): void => {
    const entries = performance.getEntriesByType('resource');
    const done = entries.length;
    // 里程碑权重：资源 0.5，字体 0.2，启动 0.3
    const resPart = Math.min(0.5, done / 24 * 0.5);
    const fontPart = document.fonts?.status === 'loaded' ? 0.2 : 0;
    const elapsed = (performance.now() - started) / 1000;
    // 启动阶段按时间给一个缓慢爬升，最多到 0.28，等 app 挂载后由调用方补满
    const bootPart = Math.min(0.28, elapsed * 0.06);
    const total = Math.min(0.98, resPart + fontPart + bootPart);
    onProgress(total, done > 0 ? `正在载入…（${done} 项）` : '正在载入…');
  };

  const timer = window.setInterval(step, 120);
  step();

  return () => window.clearInterval(timer);
}
