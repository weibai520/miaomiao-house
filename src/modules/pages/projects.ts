/* ===========================================================
   projects.ts —— 项目
   =========================================================== */

import { el } from '@/core/dom';
import { projectStats, projects } from '@/data/projects';
import { navById } from '@/app/nav';
import { clickTick } from '@/ui/audio-store';
import type { RouteContext } from '@/core/router';

export function createProjectsModule() {
  return {
    render(ctx: RouteContext): void {
      const { root } = ctx;
      const nav = navById('projects');

      const grid = el('div', { class: 'project-list' });

      for (const p of projects) {
        const card = el('article', { class: 'project' });

        card.append(
          el(
            'div',
            { class: 'project__top' },
            el('h2', { class: 'project__name' }, p.name),
            el('span', { class: 'project__status' }, p.status),
          ),
          // 为什么做，放在最前面：这是这个列表里最值得看的一栏
          el('p', { class: 'project__why' }, p.why),
          el('p', { class: 'project__what' }, p.what),
          el('div', { class: 'project__stack' }, ...p.stack.map((s) => el('span', { class: 'tag' }, s))),
        );

        if (p.links && p.links.length > 0) {
          const links = el('div', { class: 'project__links' });
          for (const l of p.links) {
            const isHash = l.url.startsWith('#/');
            const a = el(
              'a',
              {
                href: l.url,
                class: 'btn',
                ...(isHash ? {} : { target: '_blank', rel: 'noopener noreferrer' }),
              },
              l.label,
            );
            a.addEventListener('click', () => clickTick());
            links.append(a);
          }
          card.append(links);
        }

        grid.append(card);
      }

      const stats = projectStats();
      const inner = el(
        'div',
        { class: 'room__inner page' },
        el(
          'header',
          { class: 'page__head' },
          el('h1', { class: 'page__title' }, nav?.label ?? '项目'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
          el(
            'div',
            { class: 'quotes__tags' },
            ...stats.map((s) => el('span', { class: 'tag' }, `${s.status} ${s.count}`)),
          ),
        ),
        el(
          'p',
          { class: 'page__lede' },
          '每个项目都写了两栏：它是什么，以及为什么做。第二栏写不出来的，说明它只是个技术演示，那我就直接标成"只是个实验"。',
        ),
        grid,
      );

      root.append(inner);
    },
  };
}
