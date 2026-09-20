/* ===========================================================
   my-room.ts —— 我的屋（小屋里的房间）
   ---------------------------------------------------------------
   这间屋子是**别人写的** —— 魔女的魔法小木屋，作者 YIBI2333，
   MIT 协议。整个场景原样放在 public/cabin/，这里用 iframe 嵌进来。

   ---------------------------------------------------------------
   为什么先用 iframe，而不是把它的代码移植过来
   ---------------------------------------------------------------
   那份 index.html 有 9318 行（749 行 CSS + 约 9000 行内联 JS），
   依赖 three.js。妙妙屋是 48 个模块化 TS 文件、一个很小的依赖、
   strict 类型、100 多项回归测试 —— 把 9000 行无类型的内联脚本
   搬进来，要么把它当字符串塞着（等于没搬），要么整份重写。

   所以先走第一步：**嵌进来，先能走进去看看**。
   iframe 有个天然的好处 —— 它是一道边界：
     · 那 589 KB 的 three.js 只在进这间屋时才下载，不影响别的页面
     · 它的全局变量、样式、事件都不会漏到妙妙屋这边
     · 不想要了，删掉这个文件和一个路由行就干净了

   代价也要说清楚：这是个**独立世界**。妙妙屋的明暗主题切不进去，
   顶栏的静音键管不到它，站内导航在里面失效。
   值不值得把它移植成自己的模块（走第二步），进去走一圈就知道了。

   ---------------------------------------------------------------
   一处刻意的改动：声音默认关掉
   ---------------------------------------------------------------
   原代码开场就预加载 11 个 mp3。妙妙屋的设定是"零音频文件"
   （verify.mjs 有一条测试断言"没有音频请求 = 0"），
   所以在 public/cabin/index.html 里加了一层静音壳，文件不会被请求。
   细节写在那份 HTML 的注释里。
   =========================================================== */

import { asset } from '@/core/asset';
import { el } from '@/core/dom';
import { navById } from '@/app/nav';
import type { RouteContext } from '@/core/router';

/** 操作说明。原项目的表格在 README 里，这里挑最常用的几条放在页面上 */
const KEYS: ReadonlyArray<[string, string]> = [
  ['WASD / 方向键', '走动'],
  ['空格', '跳（能跳上桌椅床凳）'],
  ['E', '交互（门窗、壁炉、编辑文字）'],
  ['1 / 2', '空手 / 魔杖'],
  ['鼠标', '转视角'],
  ['Esc', '退出鼠标锁定'],
];

export function createMyRoomModule() {
  return {
    render(ctx: RouteContext): void {
      const { root } = ctx;
      const nav = navById('house-room');

      const frame = el('iframe', {
        class: 'cabin-frame',
        src: asset('/cabin/index.html'),
        title: '我的屋 · 线稿风格的小木屋',
        // 进了这间屋才下载那份 589 KB 的 three.js
        loading: 'lazy',
        // 指针锁定在 iframe 里需要在 allow 里显式放行，否则转视角会失败
        allow: 'fullscreen; pointer-lock',
      });

      /* ---------------- 指针进框就锁住外层滚动 ----------------
         那间屋子靠 Pointer Lock 转视角，但指针锁定不一定每次都成功
         （浏览器要求用户手势、iframe 需要放行、某些环境直接不支持）。
         没锁住的那一刻，鼠标移动就会被外层页面当成滚动 ——
         表现就是"边转视角页面边往下跑"。

         与其去猜它为什么没锁住，不如从外层直接断掉：
         **指针在画框里的时候，这个页面根本不许滚。** 鼠标一离开就恢复。

         为什么不用 CSS `pointer-events` 或盖一层遮罩：
         那样会连框内的交互一起挡掉，屋子就走不进去了。
         只动 overflow，框里的一切照常。 */
      const scroller = root.closest('.room-host') as HTMLElement | null;
      const lockScroll = (): void => {
        if (scroller) scroller.style.overflow = 'hidden';
      };
      const unlockScroll = (): void => {
        if (scroller) scroller.style.overflow = '';
      };
      frame.addEventListener('mouseenter', lockScroll);
      frame.addEventListener('mouseleave', unlockScroll);
      // 离开这间屋子时一定要还原，否则整个站都滚不动了
      ctx.onCleanup(unlockScroll);

      const keyList = el(
        'dl',
        { class: 'cabin-keys' },
        ...KEYS.flatMap(([k, v]) => [
          el('dt', null, el('kbd', null, k)),
          el('dd', null, v),
        ]),
      );

      const host = el(
        'div',
        { class: 'room__inner page cabin' },
        el(
          'header',
          { class: 'page__head' },
          el('div', { class: 'page__kicker' }, 'MY ROOM'),
          el('h1', { class: 'page__title' }, nav?.label ?? '我的屋'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
          el(
            'p',
            { class: 'page__count' },
            '场景来自 YIBI2333 的《魔女的魔法小木屋》，MIT 协议。声音默认关着。',
          ),
        ),
        frame,
        el('div', { class: 'cabin-legend' }, keyList),
      );
      root.append(host);
    },
  };
}
