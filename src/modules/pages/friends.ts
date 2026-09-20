/* ===========================================================
   friends.ts —— 导航（原来叫友链）
   ---------------------------------------------------------------
   描述全部照对方站点自己的说法写，不猜、不编。
   没写描述的位置留空槽，而不是凑数。
   =========================================================== */

import { el } from '@/core/dom';
import { FRIEND_SLOTS, friends } from '@/data/friends';
import { navById } from '@/app/nav';
import { clickTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';
import type { RouteContext } from '@/core/router';

export function createFriendsModule() {
  return {
    render(ctx: RouteContext): void {
      const { root } = ctx;
      const nav = navById('links');

      const grid = el('div', { class: 'friend-grid' });

      for (const f of friends) {
        const card = el('article', { class: 'friend' });
        const nameButton = el(
          'a',
          { href: f.url, target: '_blank', rel: 'noopener noreferrer', class: 'friend__name' },
          f.name,
        );

        card.append(
          el(
            'div',
            { class: 'friend__top' },
            nameButton,
            f.slogan ? el('span', { class: 'friend__slogan' }, `「${f.slogan}」`) : null,
          ),
          el('p', { class: 'friend__desc' }, f.desc),
          el('div', { class: 'project__stack' }, ...f.tags.map((t) => el('span', { class: 'tag' }, t))),
        );

        card.addEventListener('mouseenter', () => {
          // 悬停时给一点点声音反馈，和站内其他入口一致
          clickTick();
        });
        grid.append(card);
      }

      // 空槽：明说这里欢迎交换链接
      for (let i = 0; i < FRIEND_SLOTS; i++) {
        const slot = el(
          'button',
          { type: 'button', class: 'friend friend--slot', title: '把你的站告诉我' },
          el('span', { class: 'house-door__name' }, '这里还空着'),
          el('span', { class: 'friend__desc' }, '位置留着。想推荐一个，在留言板说一声就行。'),
        );
        slot.addEventListener('click', () => {
          clickTick();
          toast('去留言板说一声，我看到了就收进来。');
        });
        grid.append(slot);
      }

      const inner = el(
        'div',
        { class: 'room__inner page' },
        el(
          'header',
          { class: 'page__head' },
          el('h1', { class: 'page__title' }, nav?.label ?? '导航'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
          el('div', { class: 'page__count' }, `${friends.length} 个站，还有 ${FRIEND_SLOTS} 个位置空着`),
        ),
        el(
          'p',
          { class: 'page__lede' },
          '想推荐一个也行：在留言板说一声。只要那个站有内容、你能说清什么时候会想点它，我就收进来。' +
            '我不看流量，也不要求对方挂我。',
        ),
        grid,
      );

      root.append(inner);
    },
  };
}
