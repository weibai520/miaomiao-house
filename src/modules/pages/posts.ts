/* ===========================================================
   posts.ts —— 文章（列表 + 详情）
   ---------------------------------------------------------------
   路由约定：
     #/posts            文章列表
     #/posts/<slug>     某一篇

   房间是常驻的（切走不销毁），所以这里必须监听 hashchange
   自己做子路由，而不能只在 view() 里渲染一次。
   =========================================================== */

import { el, clear } from '@/core/dom';
import { loadRemotePosts, postBySlug, postTags, postsSorted, readingMinutes, type Post } from '@/data/posts';
import { getAuth } from '@/core/auth';
import { fetchCommentTree, submitComment, type CommentNode } from '@/core/article-api';
import { mountLoginBox } from '@/ui/login-box';
import { mountWriteBox } from '@/ui/write-box';
import { navById } from '@/app/nav';
import { routerRef } from '@/app/router-ref';
import { renderMarkdown } from '@/ui/markdown';
import { clickTick } from '@/ui/audio-store';
import { toast } from '@/ui/toast';
import type { RouteContext } from '@/core/router';

/** 从当前 hash 里取文章 slug：#/posts/xxx → 'xxx' */
function slugFromHash(): string | null {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const parts = raw.split('?')[0]?.split('/') ?? [];
  if (parts[0] !== 'posts') return null;
  const slug = parts[1];
  return slug && slug.length > 0 ? decodeURIComponent(slug) : null;
}

export function createPostsModule() {
  return {
    render(ctx: RouteContext): void {
      const { root, onCleanup } = ctx;
      const host = el('div', { class: 'room__inner page' });
      root.append(host);

      let tagFilter: string | null = null;

      /* ---------------- 列表 ---------------- */
      function paintList(): void {
        clear(host);

        const sorted = postsSorted();
        const list = tagFilter ? sorted.filter((p) => p.tags.includes(tagFilter as string)) : sorted;
        const tags = postTags();
        const nav = navById('posts');

        // 支持 #/posts?q=slug 直接定位到某一篇：
        // 测试和"从别处跳进来"都用这条，比"点第 N 个"稳定——
        // 内容一增加，下标就变了。
        const focusSlug = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('q');

        const head = el(
          'header',
          { class: 'page__head' },
          el('h1', { class: 'page__title' }, nav?.label ?? '文章'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
          el('div', { class: 'page__count' }, `共 ${postsSorted().length} 篇 · 按时间倒序`),
        );

        const user = getAuth();
        if (user?.role === 1) {
          const writeBtn = el('button', { type: 'button', class: 'btn btn--primary' }, '写一篇');
          writeBtn.addEventListener('click', () => {
            clickTick();
            mountWriteBox(() => {
              void loadRemotePosts().then(() => paintList());
            });
          });
          head.append(writeBtn);
        }

        /* 标签筛选 */
        const tagBox = el('div', { class: 'quotes__tags', role: 'group', 'aria-label': '按标签筛选' });
        const allButton = el('button', {
          type: 'button',
          class: 'quotes__tag',
          'aria-pressed': String(tagFilter === null),
        }, '全部');
        allButton.addEventListener('click', () => {
          clickTick();
          tagFilter = null;
          paintList();
        });
        tagBox.append(allButton);
        for (const t of tags) {
          const b = el('button', {
            type: 'button',
            class: 'quotes__tag',
            'aria-pressed': String(tagFilter === t.tag),
          });
          b.append(document.createTextNode(t.tag), el('span', { class: 'quotes__tag-count' }, String(t.count)));
          b.addEventListener('click', () => {
            clickTick();
            tagFilter = tagFilter === t.tag ? null : t.tag;
            paintList();
          });
          tagBox.append(b);
        }

        /* 文章列表 —— 时间线归档
           参考站的 Blog 是时间线式的：左边一条竖轴，每个年份一个节点。
           它比一摞等重的卡片多告诉人一件事 —— **这些东西是什么时候写的**。
           对个人站点这一条尤其重要：它显示的正是"这里一直在写"。

           实现上只在年份变化时插一个标记，其余全交给 CSS。
           不额外建数据结构，所以按标签筛选之后剩下的文章依然会正确分组。 */
        const listEl = el('div', { class: 'post-list' });
        if (list.length === 0) {
          listEl.append(el('div', { class: 'empty' }, '这个标签下还没有文章。'));
        }
        let lastYear = '';
        for (const p of list) {
          // 日期形如 2026-04-28，前四位就是年份
          const year = p.date.slice(0, 4);
          if (year !== lastYear) {
            lastYear = year;
            /* 年份标记标成装饰性的：每篇下面那行 <time> 已经带了完整日期，
               读屏软件不会因此少拿到任何信息，但能少听一遍重复的年份。 */
            listEl.append(
              el(
                'div',
                { class: 'post-list__year', 'aria-hidden': 'true' },
                el('span', { class: 'post-list__year-num' }, year),
                el('span', { class: 'post-list__year-line' }),
              ),
            );
          }
          const item = el('button', {
            type: 'button',
            class: 'post-item',
            'data-slug': p.slug,
            'data-year': year,
          });
          item.append(
            el('span', { class: 'post-item__title' }, p.title),
            el('p', { class: 'post-item__summary' }, p.summary),
            el(
              'span',
              { class: 'post-item__meta' },
              el('time', { datetime: p.date }, p.date),
              document.createTextNode('·'),
              document.createTextNode(`${readingMinutes(p)} 分钟`),
              ...p.tags.map((t) => el('span', { class: 'tag' }, t)),
            ),
          );
          item.addEventListener('click', () => {
            clickTick();
            window.location.hash = `#/posts/${encodeURIComponent(p.slug)}`;
          });
          listEl.append(item);
        }

        host.append(
          head,
          el(
            'div',
            { class: 'page__split' },
            el(
              'aside',
              { class: 'page__aside' },
              el('div', { class: 'page__aside-title' }, '按标签'),
              tagBox,
              el(
                'div',
                { class: 'page__aside-title', style: 'margin-top:var(--sp-4)' },
                '小屋',
              ),
              el(
                'button',
                { type: 'button', class: 'toc__item' },
                '去小屋里坐坐 →',
              ),
            ),
            listEl,
          ),
        );

        // 「去小屋」按钮最后挂事件，避免上面构造时重复代码
        const hutButton = host.querySelector<HTMLButtonElement>('.page__aside .toc__item');
        hutButton?.addEventListener('click', () => {
          clickTick();
          routerRef.current?.go('house');
        });

        // 带 q 参数时，定位到目标文章并高亮它
        if (focusSlug) {
          const target = listEl.querySelector<HTMLElement>(`[data-slug="${CSS.escape(focusSlug)}"]`);
          if (target) {
            target.scrollIntoView({ block: 'center' });
            target.animate(
              [{ background: 'var(--seal-soft)' }, { background: 'transparent' }],
              { duration: 1800, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            );
          }
        }
      }

      function paintCommentTree(nodes: CommentNode[], depth: number, container: HTMLElement): void {
        for (const n of nodes) {
          const row = el('article', { class: 'comment', style: `margin-left:${Math.min(depth, 4) * 18}px` });
          row.append(
            el('div', { class: 'comment__head' }, el('span', { class: 'comment__name' }, n.name), el('time', { class: 'comment__time' }, new Date(Number(n.createTime)).toLocaleString())),
            el('p', { class: 'comment__text' }, n.description),
          );
          container.append(row);
          if (n.children?.length) paintCommentTree(n.children, depth + 1, container);
        }
      }

      function buildComments(articleId: number): HTMLElement {
        const box = el('section', { class: 'comments' });
        box.append(el('h2', { class: 'comments__title' }, '评论'));
        const list = el('div', { class: 'comments__list' });
        const form = el('div', { class: 'comments__form' });
        box.append(list, form);

        async function refreshComments(): Promise<void> {
          try {
            const tree = await fetchCommentTree(articleId);
            clear(list);
            if (tree.length === 0) list.append(el('p', { class: 'comments__empty' }, '还没有评论，来当第一个。'));
            else paintCommentTree(tree, 0, list);
          } catch {
            clear(list);
            list.append(el('p', { class: 'comments__empty' }, '评论加载失败。'));
          }
        }

        function paintForm(): void {
          clear(form);
          const user = getAuth();
          if (!user) {
            const b = el('button', { type: 'button', class: 'btn' }, '登录后评论');
            b.addEventListener('click', () => { clickTick(); mountLoginBox(() => paintForm()); });
            form.append(b);
            return;
          }
          const area = el('textarea', { class: 'login-field write-field--area', maxlength: '1000', placeholder: '说点什么' });
          const send = el('button', { type: 'button', class: 'btn btn--primary' }, '发出去');
          const hint = el('p', { class: 'login-hint' });
          send.addEventListener('click', () => {
            clickTick();
            const text = area.value.trim();
            if (!text) { hint.textContent = '还没写内容。'; return; }
            send.disabled = true;
            send.textContent = '发送中';
            void submitComment(articleId, text, null)
              .then(() => {
                area.value = '';
                hint.textContent = '已提交，审核通过后会显示出来。';
                void refreshComments();
              })
              .catch((err: unknown) => { hint.textContent = err instanceof Error ? err.message : '评论失败'; })
              .finally(() => { send.disabled = false; send.textContent = '发出去'; });
          });
          form.append(area, send, hint);
        }

        paintForm();
        void refreshComments();
        return box;
      }

      /* ---------------- 详情 ---------------- */
      function paintArticle(post: Post): void {
        clear(host);
        const { body, headings } = renderMarkdown(post.body);
        const sorted = postsSorted();
        const idx = sorted.findIndex((p) => p.slug === post.slug);
        const prev = idx > 0 ? sorted[idx - 1] : undefined; // 更新的一篇
        const next = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : undefined; // 更早的一篇

        /* 目录：点章节标题跳过去 */
        const toc = el('div', { class: 'toc' });
        for (const h of headings) {
          const b = el('button', {
            type: 'button',
            class: 'toc__item',
            'data-level': String(h.level),
          }, h.text);
          b.addEventListener('click', () => {
            const target = host.querySelector(`#${CSS.escape(h.id)}`);
            target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
          toc.append(b);
        }

        const backButton = el('button', { type: 'button', class: 'toc__item' }, '← 回到文章列表');
        backButton.addEventListener('click', () => {
          clickTick();
          window.location.hash = '#/posts';
        });

        const copyLink = el('button', { type: 'button', class: 'btn btn--ghost' }, '复制链接');
        copyLink.addEventListener('click', () => {
          void navigator.clipboard
            ?.writeText(window.location.href)
            .then(() => toast('链接复制好了。'))
            .catch(() => toast('复制失败。'));
        });

        const article = el('article', { class: 'article' });
        article.append(
          el('h1', { class: 'article__title' }, post.title),
          el(
            'div',
            { class: 'article__meta' },
            el('time', { datetime: post.date }, post.date),
            document.createTextNode('·'),
            document.createTextNode(`${readingMinutes(post)} 分钟读完`),
            ...post.tags.map((t) => el('span', { class: 'tag' }, t)),
            copyLink,
          ),
          body,
        );

        /* 上一篇 / 下一篇 */
        const pager = el('div', { class: 'quotes__actions' });
        if (prev) {
          const b = el('button', { type: 'button', class: 'btn' }, `← 更新的一篇：${prev.title}`);
          b.addEventListener('click', () => {
            window.location.hash = `#/posts/${encodeURIComponent(prev.slug)}`;
          });
          pager.append(b);
        }
        if (next) {
          const b = el('button', { type: 'button', class: 'btn' }, `更早的一篇：${next.title} →`);
          b.addEventListener('click', () => {
            window.location.hash = `#/posts/${encodeURIComponent(next.slug)}`;
          });
          pager.append(b);
        }

        const rightCol = el('div', null);
        rightCol.append(article);
        if (post.remoteId != null) {
          rightCol.append(buildComments(post.remoteId));
        }
        rightCol.append(pager);

        host.append(
          el(
            'div',
            { class: 'page__split' },
            el('aside', { class: 'page__aside' }, backButton, toc),
            rightCol,
          ),
        );

        // 进文章默认从顶部开始读，而不是保留上次的滚动位置
        root.scrollTo({ top: 0 });
      }

      function paint(): void {
        const slug = slugFromHash();
        if (!slug) {
          paintList();
          return;
        }
        const post = postBySlug(slug);
        if (!post) {
          paintList();
          toast('没找到这篇文章，先给你看列表。');
          return;
        }
        paintArticle(post);
      }

      paint();

      // 本地文章先渲染，后端已发布文章异步合入后自动刷新列表
      void loadRemotePosts().then((added) => {
        if (added > 0) paint();
      });

      // 房间常驻，子路由要自己监听
      const onHash = (): void => {
        if (!window.location.hash.startsWith('#/posts')) return;
        paint();
      };
      window.addEventListener('hashchange', onHash);
      onCleanup(() => window.removeEventListener('hashchange', onHash));
    },
  };
}
