/* ===========================================================
   house-nav.ts —— 指路牌（小屋里的房间）
   ---------------------------------------------------------------
   一个真正会用的导航页。数据在 data/links.ts。

   这个房间之前一直是占位页，但占位页里已经把规格写好了，
   现在就按那个规格做：

     · 八类精选站点，每条一句具体用途（不是"很好用的网站"）
     · 模糊搜索，同时匹配名称、描述和标签；按 / 直接聚焦搜索框
     · 键盘流：↑↓ 选择、Enter 打开、Esc 清空
     · 点击热度自动学习：点得多的排到前面（存在本地）
     · 点得少不等于不好 —— 热度只是一个很小的权重，不是排序的主因

   为什么热度只是"很小的权重"：
   一个按使用频率排序的导航页会自我强化 —— 排前面的越来越靠前，
   后面的永远没人点。所以这里只用它做**同类内的微调**，
   类别顺序始终是固定的。
   =========================================================== */

import { el, clear, fuzzyScore } from '@/core/dom';
import { getHits, bumpHit } from '@/core/store';
import { links, LINK_CATEGORIES, type LinkCategory, type LinkItem } from '@/data/links';
import { clickTick } from '@/ui/audio-store';
import { navById } from '@/app/nav';
import type { RouteContext } from '@/core/router';

/** 一条链接的匹配得分。命中名称权重最高，标签最低 */
function score(item: LinkItem, query: string): number {
  if (query.length === 0) return 1;
  const byName = fuzzyScore(query, item.name);
  const byDesc = fuzzyScore(query, item.desc);
  const byTag = item.tags.reduce((best, t) => Math.max(best, fuzzyScore(query, t)), -1);
  const best = Math.max(byName * 3, byDesc, byTag * 0.8);
  return best;
}

export function createHouseNavModule() {
  return {
    render(ctx: RouteContext): void {
      const { root } = ctx;
      const nav = navById('house-nav');

      /* ---------------- 状态 ---------------- */
      let query = '';
      let category: LinkCategory | null = null;

      const input = el('input', {
        type: 'search',
        class: 'navlink__search',
        placeholder: '搜名字、用途、标签…（按 / 聚焦）',
        'aria-label': '搜索站点',
        autocomplete: 'off',
      }) as HTMLInputElement;

      const chipRow = el('div', { class: 'navlink__chips', role: 'group', 'aria-label': '按类别筛选' });
      const listEl = el('div', { class: 'navlink__list' });
      const countEl = el('div', { class: 'page__count' });

      /* ---------------- 筛选 ---------------- */
      function currentPool(): LinkItem[] {
        const hits = getHits();
        const matched = links
          .map((item) => ({ item, s: score(item, query) }))
          .filter((x) => x.s > 0)
          .filter((x) => category === null || x.item.category === category);

        /* 排序：先按类别（类别顺序固定），再按热度微调。
           热度只影响同类内部的先后 —— 见文件头说明。 */
        return matched
          .sort((a, b) => {
            const ca = LINK_CATEGORIES.indexOf(a.item.category);
            const cb = LINK_CATEGORIES.indexOf(b.item.category);
            if (ca !== cb) return ca - cb;
            const ha = hits[a.item.id] ?? 0;
            const hb = hits[b.item.id] ?? 0;
            if (ha !== hb) return hb - ha;
            return b.s - a.s;
          })
          .map((x) => x.item);
      }

      /* ---------------- 渲染 ---------------- */
      let rows: HTMLAnchorElement[] = [];
      let cursor = -1;

      function setCursor(next: number): void {
        if (rows.length === 0) return;
        cursor = (next + rows.length) % rows.length;
        rows.forEach((r, i) => r.classList.toggle('is-cursor', i === cursor));
        rows[cursor]?.scrollIntoView({ block: 'nearest' });
      }

      function paintChips(): void {
        clear(chipRow);
        const all = el(
          'button',
          { type: 'button', class: 'quotes__tag', 'aria-pressed': String(category === null) },
          '全部',
          el('span', { class: 'quotes__tag-count' }, String(links.length)),
        );
        all.addEventListener('click', () => {
          clickTick();
          category = null;
          paintChips();
          paintList();
        });
        chipRow.append(all);

        for (const c of LINK_CATEGORIES) {
          const n = links.filter((l) => l.category === c).length;
          if (n === 0) continue;
          const b = el(
            'button',
            { type: 'button', class: 'quotes__tag', 'aria-pressed': String(category === c) },
            c,
            el('span', { class: 'quotes__tag-count' }, String(n)),
          );
          b.addEventListener('click', () => {
            clickTick();
            category = category === c ? null : c;
            paintChips();
            paintList();
          });
          chipRow.append(b);
        }
      }

      function paintList(): void {
        clear(listEl);
        rows = [];
        cursor = -1;
        const pool = currentPool();
        countEl.textContent = `${pool.length} 个站点${query ? `（搜「${query}」）` : ''}`;

        if (pool.length === 0) {
          listEl.append(el('div', { class: 'empty' }, '没找到。换个词，或者点「全部」。'));
          return;
        }

        /* 按类别分组铺开。类别标题用发丝线拉到右边 ——
           和首页那块「全部板块」是同一套语言。 */
        let lastCat: LinkCategory | null = null;
        for (const item of pool) {
          if (item.category !== lastCat) {
            lastCat = item.category;
            listEl.append(
              el(
                'div',
                { class: 'section-head' },
                el('span', { class: 'section-head__title' }, item.category),
                el('span', { class: 'section-head__rule' }),
              ),
            );
          }
          const a = el('a', {
            class: 'navlink',
            href: item.url,
            target: '_blank',
            rel: 'noopener noreferrer',
            // Enter 键要用它记热度，所以 id 必须挂在元素上
            'data-id': item.id,
          }) as HTMLAnchorElement;
          a.append(
            el('span', { class: 'navlink__glyph', 'aria-hidden': 'true' }, item.glyph ?? item.name.slice(0, 1)),
            el(
              'span',
              { class: 'navlink__text' },
              el('span', { class: 'navlink__name' }, item.name),
              el('span', { class: 'navlink__desc' }, item.desc),
            ),
            el('span', { class: 'navlink__tags' }, ...item.tags.map((t) => el('span', { class: 'tag' }, t))),
            el('span', { class: 'navlink__go', 'aria-hidden': 'true' }, '↗'),
          );
          a.addEventListener('click', () => {
            clickTick();
            bumpHit(item.id);
          });
          rows.push(a);
          listEl.append(a);
        }
      }

      /* ---------------- 搜索与键盘 ---------------- */
      input.addEventListener('input', () => {
        query = input.value.trim();
        paintList();
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setCursor(cursor + 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setCursor(cursor - 1);
        } else if (e.key === 'Enter') {
          const target = rows[cursor] ?? rows[0];
          if (target) {
            e.preventDefault();
            bumpHit(target.dataset.id ?? '');
            target.click();
          }
        } else if (e.key === 'Escape') {
          input.value = '';
          query = '';
          paintList();
        }
      });

      /* 按 / 直接聚焦搜索框 —— 和命令面板一个习惯。
         输入框里已经打字时不抢，否则打不出斜杠。 */
      const onKey = (e: KeyboardEvent): void => {
        const t = e.target as HTMLElement | null;
        const typing = t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA';
        if (e.key === '/' && !typing) {
          e.preventDefault();
          input.focus();
        }
      };
      document.addEventListener('keydown', onKey);
      ctx.onCleanup(() => document.removeEventListener('keydown', onKey));

      /* ---------------- 组装 ---------------- */
      const host = el(
        'div',
        { class: 'room__inner page' },
        el(
          'header',
          { class: 'page__head' },
          el('div', { class: 'page__kicker' }, 'DIRECTORY'),
          el('h1', { class: 'page__title' }, nav?.label ?? '指路牌'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
          countEl,
        ),
        el('div', { class: 'navlink__bar' }, input),
        chipRow,
        listEl,
      );
      root.append(host);

      paintChips();
      paintList();
    },
  };
}
