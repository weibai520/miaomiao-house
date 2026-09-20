/* ===========================================================
   mini-player.ts —— 顶栏的常驻播放条
   ---------------------------------------------------------------
   音乐厅那间的声音本来就是常驻的：切走房间也照样在演奏
   （router 把房间留在 DOM 里，player 不销毁）。
   但它**看不见也摸不着** —— 你必须在音乐厅里才能停。

   参考站的音乐控制是全局常驻的：走到哪一页都能看到在放什么、都能按停。
   这个组件补的就是这一段：让"正在响的东西"始终有一个可见的把手。

   三条设计约束：
     1. 它必须**安静**。顶栏已经有一个静音键，这里不再重复音量，
        只留"是什么 + 播/停"。
     2. 没在放东西时不能占地方 —— 否则顶栏会一直挂着一个死的控件。
     3. 秒数用 1 秒一跳的定时器，而且只在播放时跑。
        用 rAF 去刷一个秒数显示是纯浪费。
   =========================================================== */

import { el } from '@/core/dom';
import { playerIfReady } from '@/ui/audio-store';
import type { PlayerStatus } from '@/core/audio/generative';

export interface MiniPlayer {
  el: HTMLElement;
  destroy: () => void;
}

/** 秒 → m:ss */
function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createMiniPlayer(): MiniPlayer {
  const glyph = el('span', { class: 'miniplayer__glyph', 'aria-hidden': 'true' }, '♫');
  const name = el('span', { class: 'miniplayer__name' }, '音乐厅');
  const time = el('span', { class: 'miniplayer__time', 'aria-hidden': 'true' }, '0:00');

  const toggle = el(
    'button',
    { type: 'button', class: 'miniplayer__toggle', 'aria-label': '播放或暂停' },
    el('span', { class: 'miniplayer__icon miniplayer__icon--play', 'aria-hidden': 'true' }, '▶'),
    el('span', { class: 'miniplayer__icon miniplayer__icon--pause', 'aria-hidden': 'true' }, '❚❚'),
  );

  const root = el(
    'div',
    { class: 'miniplayer', 'data-state': 'idle', hidden: 'true' },
    toggle,
    el(
      'a',
      { class: 'miniplayer__meta', href: '#/house-music', 'aria-label': '去音乐厅' },
      name,
      time,
    ),
    glyph,
  );

  const maybePlayer = playerIfReady();
  if (!maybePlayer) {
    // 没有播放器（浏览器不支持 Web Audio）就整体不出现，不留一个死控件
    return { el: root, destroy: () => root.remove() };
  }
  /* 起一个非空别名：上面那次判断的收窄在下面的闭包里会失效
     （TS 对闭包里的变量不做控制流收窄），换成 const 就稳了。 */
  const player = maybePlayer;

  let ticker = 0;
  let lastStatus: PlayerStatus = player.status;

  function paint(status: PlayerStatus): void {
    lastStatus = status;
    const loaded = status.track !== null;

    /* idle 且从没选过曲子 = 这个控件没有意义，收起来。
       注意判断的是 track 而不是 state：暂停时也要看得见，
       否则"我刚才放的那首怎么没了"。 */
    const shouldShow = loaded;
    root.hidden = !shouldShow;
    if (!shouldShow) return;

    root.dataset.state = status.state;
    name.textContent = status.track?.name ?? '音乐厅';
    time.textContent = clock(status.elapsed);
    toggle.setAttribute(
      'aria-label',
      status.state === 'playing' ? '暂停' : '播放',
    );
  }

  function syncTicker(): void {
    const playing = lastStatus.state === 'playing';
    if (playing && ticker === 0) {
      // 只在播放时跳秒。暂停了还每秒钟改一次 DOM 是白烧电。
      ticker = window.setInterval(() => paint(player.status), 1000);
    } else if (!playing && ticker !== 0) {
      window.clearInterval(ticker);
      ticker = 0;
    }
  }

  const off = player.onStatus((status) => {
    paint(status);
    syncTicker();
  });

  toggle.addEventListener('click', () => {
    // 这里刻意不调用 clickTick()：顶栏那几个键都不出声，
    // 只有音乐厅内部的按钮才给自己一点反馈，保持一套一致的手感。
    if (lastStatus.state === 'playing') player.pause();
    else void player.play();
  });

  paint(player.status);
  syncTicker();

  return {
    el: root,
    destroy: () => {
      off();
      if (ticker !== 0) window.clearInterval(ticker);
      root.remove();
    },
  };
}
