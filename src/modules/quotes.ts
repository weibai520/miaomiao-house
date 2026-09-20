/* ===========================================================
   quotes.ts —— 无说教角
   ---------------------------------------------------------------
   为什么要有三种看法：
   同一个句子，在"被逐字打出来"、"被当作卡片翻"、"被斜贴在墙上"
   三种状态下的分量完全不同。这不是为了好看，是为了让读者
   在"读到"和"撞见"之间切换——撞见的句子才留得住。

   数据都在 @/data/quotes，加句子不用改这里的任何逻辑。
   =========================================================== */

import { el, clear, typewrite } from '@/core/dom';
import {
  quotes,
  QUOTES_TONES as TONES,
  counterQuote,
  quoteById,
  tagCounts,
  quotesByTag,
  type Quote,
  type QuoteTag,
} from '@/data/quotes';
import { dayKey, seededPick } from '@/core/rand';
import { getFavorites, toggleFavorite } from '@/core/store';
import { clickTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';
import { shareQuoteCard } from '@/ui/share-card';
import type { RouteContext } from '@/core/router';

type ViewMode = 'typewriter' | 'deck' | 'wall';

const VIEW_LABELS: Array<{ id: ViewMode; label: string; hint: string }> = [
  { id: 'typewriter', label: '打字机', hint: '一句一句打出来，标点处会多停一拍' },
  { id: 'deck', label: '词卡堆', hint: '一张一张翻，像翻别人留下的字条' },
  { id: 'wall', label: '流言墙', hint: '所有句子斜贴在墙上，鼠标扫过会浮起来' },
];

export function createQuotesModule() {
  return {
    render(ctx: RouteContext): void {
      const { root, params, onCleanup } = ctx;

      /* ---------------- 状态 ---------------- */
      let mode: ViewMode = (params.get('view') as ViewMode | null) ?? 'typewriter';
      if (!VIEW_LABELS.some((v) => v.id === mode)) mode = 'typewriter';
      let tag: QuoteTag | null = null;
      let daily: Quote | undefined = seededPick(quotes, `daily-${dayKey()}`);
      /* 两个打字机，各用各的取消句柄。
         以前这里只有一个 cancelType，被"今天的一句"和下面的句子列表共用 ——
         谁后启动谁把它抢走，另一个当场被取消。
         而 typewrite 的第一步是**同步**打出第一个字、然后才排定时器，
         所以被取消时屏幕上正好剩下一个字：
         "今天的一句"永远只显示一个字符。 */
      let cancelDailyType: (() => void) | null = null;
      let cancelMainType: (() => void) | null = null;

      const main = el('div', { class: 'quotes__main' });

      /* ---------------- 工具条 ---------------- */
      const modeSegment = el('div', { class: 'segment', role: 'group', 'aria-label': '看法' });
      const modeButtons: HTMLButtonElement[] = [];
      for (const v of VIEW_LABELS) {
        const b = el('button', {
          type: 'button',
          class: 'segment__item',
          'aria-pressed': String(mode === v.id),
          title: v.hint,
        }, v.label);
        b.addEventListener('click', () => {
          clickTick();
          mode = v.id;
          modeButtons.forEach((btn, i) => {
            btn.setAttribute('aria-pressed', String(VIEW_LABELS[i]?.id === mode));
          });
          paintMain();
        });
        modeButtons.push(b);
        modeSegment.append(b);
      }

      const tagRow = el('div', { class: 'quotes__tags', role: 'group', 'aria-label': '标签筛选' });
      const counts = tagCounts();
      const tagButtons: Array<{ tag: QuoteTag | null; el: HTMLButtonElement }> = [];

      const makeTagButton = (t: QuoteTag | null, label: string, count: number): HTMLButtonElement => {
        const b = el('button', {
          type: 'button',
          class: 'quotes__tag',
          'aria-pressed': String(tag === t),
        });
        b.append(document.createTextNode(label));
        if (t) b.append(el('span', { class: 'quotes__tag-count' }, String(count)));
        b.addEventListener('click', () => {
          clickTick();
          // 再点一次同一个标签 = 取消筛选，符合直觉
          tag = tag === t ? null : t;
          for (const item of tagButtons) item.el.setAttribute('aria-pressed', String(item.tag === tag));
          paintMain();
        });
        tagButtons.push({ tag: t, el: b });
        return b;
      };

      tagRow.append(makeTagButton(null, '全部', quotes.length));
      for (const c of counts) tagRow.append(makeTagButton(c.tag, c.tag, c.count));

      const toolbar = el(
        'div',
        { class: 'quotes__toolbar' },
        el('div', { class: 'quotes__row' }, el('span', { class: 'quotes__row-label' }, '看法'), modeSegment),
        el('div', { class: 'quotes__row' }, el('span', { class: 'quotes__row-label' }, '标签'), tagRow),
      );

      /* ---------------- 今日一句 ---------------- */
      const dailyText = el('p', { class: 'quotes__daily-text' });
      const dailyMeta = el('div', { class: 'quotes__meta' });
      const dailyNote = el('p', { class: 'quotes__note' });
      const dailyActions = el('div', { class: 'quotes__actions' });

      function paintDaily(q: Quote | undefined, animate = false): void {
        if (!q) return;
        cancelDailyType?.();
        cancelDailyType = null;
        if (animate) {
          /* 换一句的时候，让旧文字先淡掉再出新字——不要硬切。

             这里有个必须记住的坑：淡出动画带了 fill: 'forwards'，
             它会把 opacity **永久钉在 0**。淡入动画没有 fill，
             它一结束效果就撤销 —— 前一个的 forwards 立刻重新生效，
             于是文字照常一个字一个字打出来，却从头到尾看不见。
             控制台干干净净，没有任何报错。

             所以淡入之前必须先把淡出**取消掉**（cancel 会一并撤销
             forwards 填充）。不取消的话，"打完却看不见"会一直存在。 */
          const fadeOut = dailyText.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 140,
            fill: 'forwards',
          });
          fadeOut.finished
            .then(() => {
              fadeOut.cancel();
              dailyText.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
            })
            .catch(() => {
              /* 动画被中途取消（比如连点两下）不是错误，忽略即可 */
            });
        }
        cancelDailyType = typewrite(dailyText, q.text, 34);
        dailyMeta.replaceChildren();
        if (q.source) dailyMeta.append(el('span', { class: 'quotes__source' }, `—— ${q.source}`));
        dailyMeta.append(el('span', { class: 'tag' }, q.tone));
        for (const t of q.tags) dailyMeta.append(el('span', { class: 'tag' }, t));
        if (q.note) {
          dailyNote.textContent = q.note;
          dailyNote.hidden = false;
        } else {
          dailyNote.hidden = true;
        }
        paintDailyActions(q);
      }

      function paintDailyActions(q: Quote): void {
        clear(dailyActions);

        const favButton = el('button', {
          type: 'button',
          class: 'btn quotes__star',
          'aria-pressed': String(getFavorites().includes(q.id)),
          title: '存在这台机器上，不需要登录',
        }, getFavorites().includes(q.id) ? '★ 收着了' : '☆ 收下');
        favButton.addEventListener('click', () => {
          clickTick();
          const on = toggleFavorite(q.id);
          favButton.setAttribute('aria-pressed', String(on));
          favButton.textContent = on ? '★ 收着了' : '☆ 收下';
          toast(on ? '收下了。存在你自己的浏览器里。' : '放回去了。');
        });

        const shareButton = el('button', { type: 'button', class: 'btn' }, '做成卡片');
        shareButton.addEventListener('click', () => {
          clickTick();
          shareQuoteCard(q);
        });

        const opposeButton = el('button', {
          type: 'button',
          class: 'btn',
          title: '换一句接着看',
        }, '换一句');
        opposeButton.addEventListener('click', () => {
          clickTick();
          const next = counterQuote(q);
          if (!next) {
            toast('这里没有能反驳它的句子。');
            return;
          }
          daily = next;
          paintDaily(next, true);
          toast('那就听听另一头怎么说。');
        });

        const copyButton = el('button', { type: 'button', class: 'btn btn--ghost' }, '复制');
        copyButton.addEventListener('click', () => {
          clickTick();
          const text = q.source ? `${q.text}\n—— ${q.source}` : q.text;
          void navigator.clipboard
            ?.writeText(text)
            .then(() => toast('复制好了。'))
            .catch(() => toast('这台浏览器不让复制，手动选一下吧。'));
        });

        dailyActions.append(favButton, shareButton, opposeButton, copyButton);
      }

      const dailyBlock = el(
        'section',
        { class: 'quotes__daily', 'aria-label': '今天的一句' },
        el('div', { class: 'quotes__daily-label' }, '今天的一句'),
        dailyText,
        dailyMeta,
        dailyNote,
        dailyActions,
      );

      /* ---------------- 主视图 ---------------- */
      function currentPool(): Quote[] {
        const favIds = getFavorites();
        const pool = quotesByTag(tag);
        if (params.get('only') === 'favorites') return pool.filter((q) => favIds.includes(q.id));
        return pool;
      }

      function paintMain(): void {
        cancelMainType?.();
        cancelMainType = null;
        clear(main);
        const pool = currentPool();
        if (pool.length === 0) {
          main.append(
            el('div', { class: 'stub' }, el('span', { class: 'stub__label' }, '空的'),
              el('p', null, '这个筛选下没有句子。换个标签，或者点「全部」。')),
          );
          return;
        }
        if (mode === 'typewriter') buildTypewriter(main, pool);
        else if (mode === 'deck') buildDeck(main, pool);
        else buildWall(main, pool);
      }

      /* ---------------- 视图一：打字机 ---------------- */
      function buildTypewriter(host: HTMLElement, pool: Quote[]): void {
        const stage = el('div', { class: 'quotes__daily' });
        const label = el('div', { class: 'quotes__daily-label' }, `逐字 · 共 ${pool.length} 句`);
        const text = el('p', { class: 'quotes__daily-text' });
        const meta = el('div', { class: 'quotes__meta' });
        const actions = el('div', { class: 'quotes__actions' });
        stage.append(label, text, meta, actions);

        const index = { i: 0 };
        let timer = 0;

        const show = (i: number): void => {
          const q = pool[((i % pool.length) + pool.length) % pool.length];
          if (!q) return;
          index.i = i;
          cancelMainType?.();
          cancelMainType = typewrite(text, q.text, 30);
          meta.replaceChildren(el('span', { class: 'tag' }, q.tone));
          if (q.source) meta.prepend(el('span', { class: 'quotes__source' }, `—— ${q.source}`));
          for (const t of q.tags) meta.append(el('span', { class: 'tag' }, t));
          clear(actions);
          const star = el('button', {
            type: 'button',
            class: 'btn quotes__star',
            'aria-pressed': String(getFavorites().includes(q.id)),
          }, getFavorites().includes(q.id) ? '★' : '☆');
          star.addEventListener('click', () => {
            const on = toggleFavorite(q.id);
            star.setAttribute('aria-pressed', String(on));
            star.textContent = on ? '★' : '☆';
          });
          const prev = el('button', { type: 'button', class: 'btn' }, '上一句');
          prev.addEventListener('click', () => {
            clickTick();
            show(index.i - 1);
          });
          const next = el('button', { type: 'button', class: 'btn' }, '下一句');
          next.addEventListener('click', () => {
            clickTick();
            show(index.i + 1);
          });
          const share = el('button', { type: 'button', class: 'btn btn--ghost' }, '做成卡片');
          share.addEventListener('click', () => shareQuoteCard(q));
          actions.append(star, prev, next, share);
          // 自动前进：读完多一点时间再换，别抢在读者前面
          window.clearTimeout(timer);
          if (!params.has('manual')) {
            timer = window.setTimeout(() => show(index.i + 1), 4200 + q.text.length * 46);
          }
        };

        show(0);
        onCleanup(() => window.clearTimeout(timer));
        host.append(
          stage,
          el('p', { class: 'quotes__note' }, '自动往下走。想停住的话，切到词卡堆自己翻。'),
        );
      }

      /* ---------------- 视图二：词卡堆 ---------------- */
      function buildDeck(host: HTMLElement, pool: Quote[]): void {
        const stage = el('div', { class: 'quotes__deck-stage' });
        const wrap = el('div', { class: 'quotes__deck' }, stage);
        let i = 0;

        const paint = (dir: 1 | -1): void => {
          const q = pool[((i % pool.length) + pool.length) % pool.length];
          if (!q) return;
          const card = el('div', { class: 'quotes__card' });
          card.append(
            el('p', { class: 'quotes__card-text' }, q.text),
            el(
              'div',
              { class: 'quotes__card-foot' },
              q.source ? el('span', { class: 'quotes__source' }, `—— ${q.source}`) : null,
              el('span', { class: 'tag' }, q.tone),
              ...q.tags.map((t) => el('span', { class: 'tag' }, t)),
            ),
            el('div', { class: 'quotes__card-foot' },
              q.note ? el('span', { class: 'quotes__source' }, q.note) : null),
          );
          clear(stage);
          stage.append(card);
          // 从进入方向滑进来，像真的在翻一叠卡
          card.animate(
            [
              { transform: `translateX(${dir * 60}px) rotate(${dir * 3}deg)`, opacity: 0 },
              { transform: 'none', opacity: 1 },
            ],
            { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
          );
        };

        const prev = el('button', { type: 'button', class: 'btn' }, '← 往前翻');
        const next = el('button', { type: 'button', class: 'btn btn--primary' }, '往后翻 →');
        const star = el('button', { type: 'button', class: 'btn' }, '收下这一张');
        const share = el('button', { type: 'button', class: 'btn btn--ghost' }, '做成卡片');
        const counter = el('span', { class: 'quotes__row-label' });

        const syncStar = (): void => {
          const q = pool[((i % pool.length) + pool.length) % pool.length];
          if (!q) return;
          star.setAttribute('aria-pressed', String(getFavorites().includes(q.id)));
          counter.textContent = `${((i % pool.length) + pool.length) % pool.length + 1} / ${pool.length}`;
        };

        prev.addEventListener('click', () => {
          clickTick();
          i--;
          paint(-1);
          syncStar();
        });
        next.addEventListener('click', () => {
          clickTick();
          i++;
          paint(1);
          syncStar();
        });
        star.addEventListener('click', () => {
          clickTick();
          const q = pool[((i % pool.length) + pool.length) % pool.length];
          if (!q) return;
          const on = toggleFavorite(q.id);
          syncStar();
          toast(on ? '收下了。' : '放回去了。');
        });
        share.addEventListener('click', () => {
          clickTick();
          const q = pool[((i % pool.length) + pool.length) % pool.length];
          if (q) shareQuoteCard(q);
        });

        wrap.append(el('div', { class: 'quotes__actions' }, prev, next, star, share, counter));
        paint(1);
        syncStar();
        host.append(wrap);
      }

      /* ---------------- 视图三：流言墙 ---------------- */
      function buildWall(host: HTMLElement, pool: Quote[]): void {
        const wall = el('div', { class: 'quotes__wall', 'aria-label': '流言墙' });
        // 用固定种子排布，保证每次进来位置一致——随机位置会让人找不到刚看过的那句
        let seed = 20260826;
        const rnd = (): number => {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          return seed / 0x7fffffff;
        };

        const shown = pool.slice(0, 40);
        for (const q of shown) {
          const slip = el('button', {
            type: 'button',
            class: 'quotes__slip',
            'data-quote-id': q.id,
            title: q.source ? `${q.source}` : '无名',
          });
          slip.append(
            document.createTextNode(q.text.length > 64 ? `${q.text.slice(0, 64)}…` : q.text),
            el('span', { class: 'quotes__slip-tone' }, q.tone),
          );
          // 位置用百分比，窄屏也不会叠成一坨
          slip.style.left = `${4 + rnd() * 74}%`;
          slip.style.top = `${3 + rnd() * 78}%`;
          slip.style.rotate = `${(rnd() - 0.5) * 10}deg`;
          slip.style.zIndex = String(Math.floor(rnd() * 4));
          slip.addEventListener('click', () => {
            clickTick();
            openSheet(q);
          });
          wall.append(slip);
        }

        const hint = el(
          'p',
          { class: 'quotes__note' },
          `墙上贴了 ${shown.length} 句（共 ${pool.length} 句）。鼠标扫过去会浮起来，点开看全文。`,
        );
        host.append(wall, hint);
      }

      /* ---------------- 句子详情弹层 ---------------- */
      function openSheet(q: Quote): void {
        const card = el(
          'div',
          { class: 'quotes__sheet-card' },
          el('p', { class: 'quotes__card-text' }, q.text),
          el(
            'div',
            { class: 'quotes__meta' },
            q.source ? el('span', { class: 'quotes__source' }, `—— ${q.source}`) : null,
            el('span', { class: 'tag' }, q.tone),
            ...q.tags.map((t) => el('span', { class: 'tag' }, t)),
          ),
          q.note ? el('p', { class: 'quotes__note' }, q.note) : null,
          el(
            'div',
            { class: 'quotes__actions' },
            (() => {
              const b = el('button', {
                type: 'button',
                class: 'btn quotes__star',
                'aria-pressed': String(getFavorites().includes(q.id)),
              }, getFavorites().includes(q.id) ? '★ 收着了' : '☆ 收下');
              b.addEventListener('click', () => {
                const on = toggleFavorite(q.id);
                b.setAttribute('aria-pressed', String(on));
                b.textContent = on ? '★ 收着了' : '☆ 收下';
              });
              return b;
            })(),
            (() => {
              const b = el('button', { type: 'button', class: 'btn' }, '做成卡片');
              b.addEventListener('click', () => shareQuoteCard(q));
              return b;
            })(),
            (() => {
              const b = el('button', { type: 'button', class: 'btn btn--ghost' }, '关上');
              b.addEventListener('click', () => close());
              return b;
            })(),
          ),
        );

        const sheet = el('div', { class: 'quotes__sheet', role: 'dialog', 'aria-modal': 'true' }, card);
        const onKey = (e: KeyboardEvent): void => {
          if (e.key === 'Escape') close();
        };
        function close(): void {
          sheet.remove();
          document.removeEventListener('keydown', onKey);
        }
        sheet.addEventListener('click', (e) => {
          if (e.target === sheet) close();
        });
        document.addEventListener('keydown', onKey);
        onCleanup(() => document.removeEventListener('keydown', onKey));
        document.body.append(sheet);
        onCleanup(() => sheet.remove());
      }

      /* ---------------- 头部统计 ---------------- */
      const favCount = getFavorites().length;
      const stats = [
        `${quotes.length} 句`,
        // 语气和标签只在**真的有值**时才出现。
        // 数据层把 TAGS / TONES 清空之后（屋主选了不归类），
        // 原来会显示成「0 种语气 · 0 类标签」——
        // 那看起来像功能坏了，而不像"刻意没有"。
        // 没有的东西不显示，比显示一个 0 诚实。
        TONES.length > 0 ? `${TONES.length} 种语气` : '',
        counts.length > 0 ? `${counts.length} 类标签` : '',
        favCount > 0 ? `你收下了 ${favCount} 句` : '还没收下过哪句',
      ].filter((s) => s.length > 0);

      const inner = el(
        'div',
        { class: 'room__inner quotes' },
        el(
          'header',
          { class: 'room__head' },
          el('div', { class: 'room__kicker' }, 'NO PREACHING'),
          // 板块名用现实主义的「句子」，页内保留「无说教角」这个味道
          el('h1', { class: 'room__title' }, '句子'),
          el('span', { class: 'page__whisper' }, '收着的话，翻到哪句算哪句。'),
          el('p', { class: 'room__lede' },
            '这里放着我收着的句子。有的记了很多年，有的是某一刻突然想起来的。' +
              '它们不负责教育你，只负责让你停一下。'),
          el('div', { class: 'quotes__tags' }, ...stats.map((s) => el('span', { class: 'tag' }, s))),
        ),
        dailyBlock,
        toolbar,
        main,
      );

      root.append(inner);
      paintDaily(daily);

      onCleanup(() => {
        cancelDailyType?.();
        cancelDailyType = null;
        cancelMainType?.();
        cancelMainType = null;
      });

      // 支持从别处跳进来直接定位某一句（命令面板会用到）
      const focusId = params.get('q');
      if (focusId) {
        const q = quoteById(focusId);
        if (q) {
          daily = q;
          paintDaily(q);
          window.setTimeout(() => {
            const target = root.querySelector(`[data-quote-id="${focusId}"]`);
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 400);
        }
      }
      paintMain();
    },
  };
}
