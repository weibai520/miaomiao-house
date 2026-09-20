/* ===========================================================
   moments.ts —— 动态
   ---------------------------------------------------------------
   按月份分组，而不是平铺一个长列表：
   "这个月我都在干嘛"比"第 37 条"有用得多。
   =========================================================== */

import { el, clear } from '@/core/dom';
import { momentPlaces, momentsSorted } from '@/data/moments';
import { navById } from '@/app/nav';
import { clickTick } from '@/ui/audio-store';
import type { RouteContext } from '@/core/router';

function monthLabel(month: string): string {
  const [y, m] = month.split('-');
  const num = Number(m);
  if (!y || Number.isNaN(num)) return month;
  return `${y} 年 ${num} 月`;
}

export function createMomentsModule() {
  return {
    render(ctx: RouteContext): void {
      const { root } = ctx;
      const nav = navById('moments');
      let placeFilter: string | null = null;
      let order: 'desc' | 'asc' = 'desc';

      const host = el('div', { class: 'room__inner page' });
      root.append(host);

      function paint(): void {
        clear(host);
        const all = momentsSorted();
        const places = momentPlaces();

        /* 筛选：地点 + 排序 */
        const placeBox = el('div', { class: 'quotes__tags' });
        const mkPlace = (p: string | null, label: string): HTMLButtonElement => {
          const b = el('button', {
            type: 'button',
            class: 'quotes__tag',
            'aria-pressed': String(placeFilter === p),
          }, label);
          b.addEventListener('click', () => {
            clickTick();
            placeFilter = placeFilter === p ? null : p;
            paint();
          });
          return b;
        };
        placeBox.append(mkPlace(null, '全部'));
        for (const p of places) placeBox.append(mkPlace(p, p));

        const orderSegment = el('div', { class: 'segment', role: 'group', 'aria-label': '排序' });
        for (const o of [
          { id: 'desc' as const, label: '最新' },
          { id: 'asc' as const, label: '最早' },
        ]) {
          const b = el('button', {
            type: 'button',
            class: 'segment__item',
            'aria-pressed': String(order === o.id),
          }, o.label);
          b.addEventListener('click', () => {
            clickTick();
            order = o.id;
            paint();
          });
          orderSegment.append(b);
        }

        const filtered = placeFilter ? all.filter((m) => m.place === placeFilter) : all;
        const sorted = order === 'desc' ? filtered : [...filtered].reverse();

        /* 按月份分组 */
        const groups = new Map<string, typeof sorted>();
        for (const m of sorted) {
          const key = m.date.slice(0, 7);
          const list = groups.get(key);
          if (list) list.push(m);
          else groups.set(key, [m]);
        }

        const listBox = el('div', { class: 'page' });
        if (sorted.length === 0) {
          listBox.append(el('div', { class: 'empty' }, '这个筛选下还没有动态。'));
        }
        for (const [month, items] of groups) {
          const group = el('section', { 'aria-label': monthLabel(month) });
          const rows = el('div', { class: 'moment-list' });
          for (const m of items) {
            rows.append(
              el(
                'article',
                { class: 'moment' },
                el('p', { class: 'moment__text' }, m.text),
                el(
                  'div',
                  { class: 'moment__meta' },
                  el('time', { datetime: m.date }, m.date),
                  m.place ? el('span', { class: 'moment__place' }, `@ ${m.place}`) : null,
                  m.mood ? el('span', { class: 'tag' }, m.mood) : null,
                ),
              ),
            );
          }
          group.append(
            el('div', { class: 'page__aside-title' }, `${monthLabel(month)} · ${items.length} 条`),
            rows,
          );
          listBox.append(group);
        }

        host.append(
          el(
            'header',
            { class: 'page__head' },
            el('h1', { class: 'page__title' }, nav?.label ?? '动态'),
            el('p', { class: 'page__lede' }, nav?.lede ?? ''),
            el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
            el('div', { class: 'page__count' }, `${momentsSorted().length} 条 · ${groups.size} 个月`),
          ),
          el(
            'div',
            { class: 'quotes__row' },
            el('span', { class: 'quotes__row-label' }, '地点'),
            placeBox,
          ),
          el('div', { class: 'quotes__row' }, el('span', { class: 'quotes__row-label' }, '顺序'), orderSegment),
          listBox,
        );
      }

      paint();
    },
  };
}
