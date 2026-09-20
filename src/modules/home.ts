/* ===========================================================
   home.ts —— 首页
   ---------------------------------------------------------------
   首页要回答三件事：这是什么地方、最近在做什么、还能去哪。
   刻意没有做的：头像大卡片、技能标签墙、"欢迎光临我的小站"。
   =========================================================== */

import { asset } from '@/core/asset';
import { el } from '@/core/dom';
import { quotes } from '@/data/quotes';
import { postsSorted, readingMinutes } from '@/data/posts';
import { projects } from '@/data/projects';
import { momentsSorted } from '@/data/moments';
import { friends } from '@/data/friends';
import { dailyWords } from '@/data/daily-words';
import { ART_ENABLED, artPieces } from '@/data/art';
import { photoCount } from '@/data/photos';
import { houseNav, mainNav } from '@/app/nav';
import { routerRef } from '@/app/router-ref';
import { dayKey, seededPick } from '@/core/rand';
import { loadBool, save } from '@/core/store';
import { clickTick } from '@/ui/audio-store';
import { createSketchHero } from '@/ui/sketch-hero';
import { createTypingLine } from '@/ui/typing-line';
import type { RouteContext, RouteId } from '@/core/router';

/**
 * 见面的第一句话。
 *
 * 第一次来和"又来了一次"必须说不同的话 —— 这正是
 * 「欢迎光临」和「你回来了」的区别：前者是礼貌，后者才熟。
 * 所以这个函数要两个参数，而不是只看钟点。
 *
 * 语气是全站最软的一处。这是访客看到的第一行字，
 * 它决定人觉得"这是个网站"还是"这是谁的家"。
 */
function hello(hour: number, returning: boolean): string {
  if (!returning) {
    return 'Ciallo～(∠・ω< )⌒★ 欢迎你来到我的网站！很高兴认识你。';
  }
  // 回来了：先打一声招呼，再顺口接一句此刻的钟点。
  // 只留一句固定的话会腻，加时间尾巴之后每次回来都不一样。
  const tail =
    hour < 5
      ? '这么晚还醒着呀。'
      : hour < 11
        ? '今天也起得挺早。'
        : hour < 14
          ? '吃了没？'
          : hour < 18
            ? '下午好呀。'
            : hour < 23
              ? '今天过得怎么样？'
              : '又到深夜了。';
  return `哇~你终于回来啦！${tail}`;
}

/** 未白：天还没亮的那一段 */
function dawnLine(hour: number): string {
  if (hour >= 4 && hour < 6) return '天快亮了。';
  if (hour >= 18 || hour < 4) return '天还没亮。';
  return '天已经亮了。';
}

interface HomeDeps {
  openPalette: () => void;
}

export function createHomeModule(deps: HomeDeps) {
  return {
    render(ctx: RouteContext): void {
      const { root, onCleanup } = ctx;

      /* 是不是"又来了一次"。
         读一次之后立刻写掉：这样刷新页面算"又来了"，
         但同一次访问里不会因为重渲染而把第一句话吃掉。
         首页这个房间只会渲染一次，所以放在这里安全。 */
      const returning = loadBool('been-here', false);
      save('been-here', true);

      /* 钟点只算一次。分开算的话，跨过整点的一瞬间
         招呼语和下面的"天还没亮"可能来自不同的小时。 */
      const hour = new Date().getHours();

      // 手绘装饰画布：滚到可见区域时自己画出来
      const sketch = createSketchHero(440, 250);
      onCleanup(() => sketch.destroy());

      /* ---------------- 终端打字副标题 ----------------
         参考站首页那行会自己打出来的副标题，让静态的自我介绍有了活气。
         句子用站点自己的说法，不写成"欢迎来到我的小站"那种客套话 ——
         打字机效果会把一句话放大，写虚了会很显眼。 */
      const typing = createTypingLine(
        [
          '没有 UI 框架，没有后端，没有音频文件。',
          '所有图形都是代码画的，一张图都没引。',
          '按 Ctrl / ⌘ + K，能搜到文章、项目、照片和句子。',
          '改内容只改 src/data/，界面一行都不用碰。',
          '这里的东西还在长，慢，但每一处都知道为什么。',
        ],
        { typeMs: 58, holdMs: 2400 },
      );
      onCleanup(() => typing.destroy());

      /* ---------------- Tag Rain ----------------
         慢慢飘下来的标签片。纯 CSS 动画，不占主线程。
         标签取自站点自己的词汇 —— 装饰一旦和内容无关就只是噪音。 */
      const rainTags = [
        '没有框架',
        '没有后端',
        '零音频文件',
        'Ctrl+K 搜东西',
        '小屋',
        '音乐厅',
        '句子',
        '照片墙',
        '动态',
        '朋友',
      ];

      function buildTagRain(): HTMLElement {
        const box = el('div', { class: 'hero-rain', 'aria-hidden': 'true' });
        rainTags.forEach((label, i) => {
          const tag = el('span', { class: 'hero-rain__tag' }, label);
          /* 时长、相位、横向位置各不相同的三个理由：
             一样长 → 看得出是一批一起掉的；
             正的 delay → 刚进页面时会空等几秒；
             横向撞车 → 几个标签叠在一起像 bug。
             负 delay 让动画"从中间开始"，所以一进来就已经在下了。 */
          tag.style.animationDuration = `${9 + (i % 5) * 1.9}s`;
          tag.style.animationDelay = `${-(i * 1.35).toFixed(2)}s`;
          tag.style.left = `${4 + ((i * 37) % 86)}%`;
          box.append(tag);
        });
        return box;
      }

      const go = (id: RouteId): void => {
        clickTick();
        routerRef.current?.go(id);
      };

      /* ---------------- 今天的一句 ----------------
         句库在 data/daily-words.ts：收的是**气质接近的一类话**
         （水里看见自己、幸福令人畏惧、用喧哗遮寂寞、无形的线、未白）。

         两个刻意的决定：
           1. **不署名**。这一类话的力量在于它像凭空出现的一句，
              挂上作者就把它变成了"引用"。
           2. **不显示语气标签**。标签是"句子库"用来分类引文的，
              这里的话不需要被解释。
       */
      const wordPool = dailyWords.map((w) => w.text);

      // 按日期固定：同一天刷新多少次都是同一句
      let daily = seededPick(wordPool, `word-${dayKey()}`) ?? wordPool[0] ?? '（句库是空的）';

      const quoteText = el('p', { class: 'home__quote-text' });
      // 这里保留一个空的 meta 容器：不显示任何标签或署名，
      // 但留着它，以后想加"这一天"之类的信息不用改结构。
      const quoteMeta = el('div', { class: 'quotes__meta', hidden: 'true' });

      const paintQuote = (): void => {
        quoteText.textContent = daily;
      };

      const anotherQuote = el('button', { type: 'button', class: 'btn btn--ghost' }, '换一条');
      anotherQuote.addEventListener('click', () => {
        clickTick();
        const pool = wordPool.filter((t) => t !== daily);
        const picked = pool[Math.floor(Math.random() * pool.length)];
        if (picked) {
          daily = picked;
          paintQuote();
        }
      });

      const openQuotes = el(
        'button',
        { type: 'button', class: 'btn btn--ghost' },
        `去句子那看看（共 ${quotes.length} 句）`,
      );
      openQuotes.addEventListener('click', () => {
        clickTick();
        go('quotes');
      });

      // 今日一句的来源说明：自己写的就标"未白"，抽到名言就显示出处
      const quoteLabel = el('div', { class: 'page__aside-title' }, '今天的一句');
      const quoteBlock = el(
        'section',
        { class: 'home__quote', 'aria-label': '今天的一句' },
        quoteLabel,
        quoteText,
        quoteMeta,
        el('div', { class: 'quotes__actions' }, anotherQuote, openQuotes),
      );
      paintQuote();

      /* ---------------- 搜索入口 ---------------- */
      const searchButton = el(
        'button',
        { type: 'button', class: 'home__search' },
        el('span', { class: 'home__search-glyph', 'aria-hidden': 'true' }, '妙'),
        el('span', { class: 'home__search-text' }, '找文章、项目、照片、动态、导航…'),
        el('span', { class: 'home__search-key' }, '⌘K'),
      );
      searchButton.addEventListener('click', () => {
        clickTick();
        deps.openPalette();
      });

      /* ---------------- 最近 ---------------- */
      const latestPosts = el('div', { class: 'post-list' });
      for (const p of postsSorted().slice(0, 3)) {
        const item = el('button', { type: 'button', class: 'post-item' });
        item.append(
          el('span', { class: 'post-item__title' }, p.title),
          el('p', { class: 'post-item__summary' }, p.summary),
          el(
            'span',
            { class: 'post-item__meta' },
            el('time', { datetime: p.date }, p.date),
            document.createTextNode('·'),
            document.createTextNode(`${readingMinutes(p)} 分钟`),
          ),
        );
        item.addEventListener('click', () => {
          clickTick();
          window.location.hash = `#/posts/${encodeURIComponent(p.slug)}`;
        });
        latestPosts.append(item);
      }

      const latestMoments = el('div', { class: 'moment-list' });
      for (const m of momentsSorted().slice(0, 4)) {
        latestMoments.append(
          el(
            'article',
            { class: 'moment' },
            el('p', { class: 'moment__text' }, m.text),
            el(
              'div',
              { class: 'moment__meta' },
              el('time', { datetime: m.date }, m.date),
              m.place ? el('span', { class: 'moment__place' }, `@ ${m.place}`) : null,
            ),
          ),
        );
      }

      const morePosts = el('button', { type: 'button', class: 'toc__item' }, '全部文章 →');
      morePosts.addEventListener('click', () => go('posts'));
      const moreMoments = el('button', { type: 'button', class: 'toc__item' }, '全部动态 →');
      moreMoments.addEventListener('click', () => go('moments'));

      /* ---------------- 小屋 ---------------- */
      const houseDoors = houseNav.filter((h) => h.id !== 'house');
      const houseList = el('div', { class: 'quotes__tags' });
      for (const h of houseDoors) {
        const b = el('button', { type: 'button', class: 'quotes__tag', title: h.desc }, h.label);
        b.addEventListener('click', () => go(h.id));
        houseList.append(b);
      }
      const houseButton = el('button', { type: 'button', class: 'btn btn--primary' }, '进小屋');
      houseButton.addEventListener('click', () => go('house'));

      const houseCard = el(
        'section',
        { class: 'home__quote' },
        el('div', { class: 'page__aside-title' }, '小屋'),
        el(
          'p',
          { class: 'home__quote-text', style: 'font-size:var(--fs-base)' },
          '小屋和上面那些板块是分开的：主体是"这个站有什么"，小屋是"这里能干什么"。' +
            '它不占导航，也不着急做完——音乐厅已经完全能用了，其他房间还在长。',
        ),
        houseList,
        el('div', { class: 'quotes__actions' }, houseButton),
      );

      /* ---------------- 全部板块：编号磁贴 ----------------
         从"一列链接"改成"一套有编号的入口"。

         为什么要编号：编号本身不提供任何信息，但它做了两件事 ——
         让人知道"一共有几个、我看了几个"，以及让八个格子看起来
         是**一套东西**，而不是八张各自为政的卡片。
         参考站的入口全是这个做法（01 HOME / 02 BLOG / …）。

         样式在 style/manga.css，格子的边框、网点、箭头都在那边；
         这里只负责数据。 */
      const sectionCounts: Record<string, string> = {
        posts: `${postsSorted().length} 篇`,
        projects: `${projects.length} 个`,
        photos: `${photoCount()} 个位置`,
        quotes: `${quotes.length} 句`,
        moments: `${momentsSorted().length} 条`,
        guestbook: '存在本地',
        links: `${friends.length} 个`,
        about: '取舍也写在这',
      };

      const tileGrid = el('nav', { class: 'tile-grid', 'aria-label': '全部板块' });
      // 首页不列进来：你已经在首页了，给你一个"去首页"的入口没有意义
      const tileEntries = mainNav.filter((entry) => entry.id !== 'home');
      tileEntries.forEach((entry, i) => {
        const tile = el('a', { class: 'tile', href: `#/${entry.id}` });
        tile.append(
          el(
            'span',
            { class: 'tile__head' },
            el('span', { class: 'tile__num' }, String(i + 1).padStart(2, '0')),
            el('span', { class: 'tile__glyph', 'aria-hidden': 'true' }, entry.glyph),
          ),
          el(
            'span',
            null,
            el('span', { class: 'tile__name' }, entry.label),
            el('span', { class: 'tile__desc' }, entry.desc),
          ),
          el(
            'span',
            { class: 'tile__foot' },
            el('span', { class: 'tile__count' }, sectionCounts[entry.id] ?? ''),
            el('span', { class: 'tile__arrow', 'aria-hidden': 'true' }, '↗'),
          ),
        );
        tile.addEventListener('click', (e) => {
          // 交给路由处理，但给一声轻响：这是"进门"，值得有反馈
          e.preventDefault();
          go(entry.id);
        });
        tileGrid.append(tile);
      });

      const allSections = el(
        'section',
        { 'aria-label': '全部板块' },
        el(
          'div',
          { class: 'section-head' },
          el('span', { class: 'section-head__num' }, `${String(tileEntries.length).padStart(2, '0')} 个板块`),
          el('span', { class: 'section-head__title' }, '全部板块'),
          el('span', { class: 'section-head__rule' }),
        ),
        tileGrid,
      );

      /* ---------------- 统计 ---------------- */
      const stats = [
        `${postsSorted().length} 篇文章`,
        `${projects.length} 个项目`,
        `${photoCount()} 个照片位（还空着）`,
        `${momentsSorted().length} 条动态`,
        `${friends.length} 个站`,
        '零音频文件',
      ];

      /* ---------------- 喜欢的画 ----------------
         数据与总开关在 data/art.ts：把 ART_ENABLED 改成 false 就整块消失。
         每张图下面带一句出处——这是"我喜欢它"和"我声称它是我的"之间的那条线。 */
      const artBlock = !ART_ENABLED || artPieces.length === 0
        ? el('span', { hidden: 'true' })
        : el(
            'section',
            { class: 'art', 'aria-label': '喜欢的画' },
            ...artPieces.map((piece) =>
              el(
                'figure',
                { class: 'art__piece' },
                el('img', {
                  class: 'art__image',
                  src: piece.src,
                  alt: piece.alt,
                  loading: 'lazy',
                  draggable: 'false',
                }),
                (piece.caption || piece.credit) &&
                  el(
                    'figcaption',
                    { class: 'art__caption' },
                    piece.caption && el('span', { class: 'art__note' }, piece.caption),
                    piece.credit && el('span', { class: 'art__credit' }, piece.credit),
                  ),
              ),
            ),
          );

      const inner = el(
        'div',
        { class: 'room__inner home' },
        el(
          'header',
          { class: 'home__head' },
          // 屋主卡：头像 + 名字。加载页那个圈在这里以小一号重现，形成呼应
          el(
            'div',
            { class: 'owner' },
            el(
              'div',
              { class: 'owner__avatar-wrap' },
              el('div', { class: 'owner__halo', 'aria-hidden': 'true' }),
              el('img', {
                class: 'owner__avatar',
                src: asset('/avatar/weibai-192.png'),
                alt: '未白的头像',
                draggable: 'false',
              }),
            ),
            el(
              'div',
              { class: 'owner__text' },
              el('h1', { class: 'owner__name' }, '未白の妙妙屋'),
              // 招呼语单独占一行：它是"见面那一刻"，值得有自己的位置，
              // 而且「Ciallo～(∠・ω< )⌒★」这种带颜文字的句子
              // 挤在长句中间会显得局促。
              el('p', { class: 'owner__hello' }, hello(hour, returning)),
              el(
                'p',
                { class: 'owner__tag' },
                '这里是',
                el('em', null, '未白'),
                '的地方，',
                dawnLine(hour),
                '但已经在做了。',
              ),
            ),
          ),
          el(
            'p',
            { class: 'home__intro' },
            '没有 UI 框架，没有后端，没有音频文件，也没有一张不是自己生成的图。' +
              '写得慢，但每一处都知道为什么是这样。',
          ),
          el('div', { class: 'quotes__tags' }, ...stats.map((s) => el('span', { class: 'tag' }, s))),
        ),

        /* 标签雨：绝对定位的装饰层，落在正文栏右边的空白处。
           必须放在 header **外面** —— 在里层的话最远只能到 72ch，
           根本够不到右边那片空地，标签就只好和简介挤在一起。 */
        buildTagRain(),

        // 终端式打字副标题：首页从"静止的排版"变成"有人在敲字的那一页"
        typing.el,

        // 手绘装饰：草帽 + 月亮 + 几笔涂鸦，滚到可见时"自己画完"。
        // 效果思路来自参考项目的 paint reveal，但形状是用代码画的，不引任何图片。
        sketch.el,

        // 喜欢的画（数据在 data/art.ts，总开关也在那）
        artBlock,

        searchButton,

        // 全部板块：编号磁贴
        allSections,

        el('div', { class: 'home__row' }, quoteBlock, houseCard),

        el(
          'section',
          { 'aria-label': '最近' },
          el(
            'div',
            { class: 'home__row' },
            el(
              'div',
              null,
              el('div', { class: 'page__aside-title' }, '最近写的'),
              latestPosts,
              morePosts,
            ),
            el(
              'div',
              null,
              el('div', { class: 'page__aside-title' }, '最近在干嘛'),
              latestMoments,
              moreMoments,
            ),
          ),
        ),
      );

      root.append(inner);


    },
  };
}
