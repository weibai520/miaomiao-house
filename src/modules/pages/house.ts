/* ===========================================================
   house.ts —— 小屋入口
   ---------------------------------------------------------------
   小屋不占顶部导航。这里是一扇门牌：说明小屋是什么、
   现在能进哪几间、哪几间还在长。
   =========================================================== */

import { el } from '@/core/dom';
import { houseNav, navById } from '@/app/nav';
import { routerRef } from '@/app/router-ref';
import { clickTick } from '@/ui/audio-store';
import type { RouteContext } from '@/core/router';

/** 已经建好的房间 vs 还在长的 */
const READY = new Set(['house-music']);

const PLANS: Record<string, string> = {
  'house-toys': '计划：涟漪、墨迹、风铃、文字粒子。都没有关卡和分数。',
  'house-games': '计划：生命游戏变体、鸟群、呼吸节律、像素沙盒。全部自己写，不引游戏引擎。',
  'house-nav': '计划：精选外链导航，带模糊搜索、键盘操作、点击热度排序。',
  'house-toolbox': '计划：JSON、Base64、时间戳、颜色、正则等本地小工具，数据不出本机。',
  'house-room': '计划：用 Canvas 2D 画等轴测房间，台灯、唱片机、猫都会联动。',
};

export function createHouseModule() {
  return {
    render(ctx: RouteContext): void {
      const { root } = ctx;
      const nav = navById('house');
      const doors = houseNav.filter((h) => h.id !== 'house');

      const grid = el('div', { class: 'house-grid' });
      for (const h of doors) {
        const ready = READY.has(h.id);
        const door = el('button', {
          type: 'button',
          class: 'house-door',
          'data-room': h.id,
          title: h.desc,
        });
        door.append(
          el('span', { class: 'house-door__glyph', 'aria-hidden': 'true' }, h.glyph),
          el('span', { class: 'house-door__name' }, h.label),
          el('span', { class: 'house-door__desc' }, h.desc),
          ready
            ? el('span', { class: 'house-door__tag', style: 'color:var(--seal);border-style:solid;border-color:var(--seal-line)' }, '现在能进')
            : el('span', { class: 'house-door__tag' }, '还在长'),
        );
        // append 不吃 null，所以要分开判断再加
        if (!ready) door.append(el('span', { class: 'house-door__desc' }, PLANS[h.id] ?? ''));
        door.addEventListener('click', () => {
          clickTick();
          routerRef.current?.go(h.id);
        });
        grid.append(door);
      }

      const inner = el(
        'div',
        { class: 'room__inner page' },
        el(
          'header',
          { class: 'page__head' },
          el('h1', { class: 'page__title' }, nav?.label ?? '小屋'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
        ),
        el(
          'p',
          { class: 'page__lede' },
          '小屋和文章、照片那些主体板块是分开的。主体是"这个站有什么"，小屋是"这里能干什么"——' +
            '它不占顶部导航，也不着急做完。有一间已经完全能用了，剩下几间标着还在长。',
        ),
        grid,
      );

      root.append(inner);
    },
  };
}
