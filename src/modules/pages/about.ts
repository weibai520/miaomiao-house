/* ===========================================================
   about.ts —— 关于
   ---------------------------------------------------------------
   这一页不是自我介绍模板。它要回答两个真问题：
   1. 这站为什么长这样（技术取舍）
   2. 哪些东西是我故意不做的

   第二点比第一点重要：一个站点的性格，主要体现在它拒绝做什么。
   =========================================================== */

import { el } from '@/core/dom';
import { navById } from '@/app/nav';
import { posts } from '@/data/posts';
import { projects } from '@/data/projects';
import { albums, photoCount } from '@/data/photos';
import { moments } from '@/data/moments';
import { quotes } from '@/data/quotes';
import { friends } from '@/data/friends';
import { tracks } from '@/data/tracks';
import { links } from '@/data/links';
import { tools } from '@/data/tools';
import { routerRef } from '@/app/router-ref';
import { clickTick } from '@/ui/audio-store';
import type { RouteContext } from '@/core/router';

/** 一条"取舍"：做了什么，以及为什么 */
interface Decision {
  what: string;
  why: string;
  /** 代价是什么 —— 不写代价的取舍说明都是自夸 */
  cost: string;
}

const DECISIONS: Decision[] = [
  {
    what: '不用 UI 框架（无 React / Vue / Tailwind）',
    why: '这个站的交互几乎都是自定义的：环形菜单的位置要算、Canvas 要逐帧画、音频要精确排程。框架能帮的部分很小，但它会带来一层要理解的抽象和一份要跟的版本。',
    cost: '所有状态管理和 DOM 更新都要自己写。列表刷新、事件清理、内存控制，一个都不能偷懒——这也是为什么这里有回归测试。',
  },
  {
    what: '零音频文件，声音全部实时合成',
    why: '一个三分钟的 mp3 要几 MB，还有授权问题，而且听到第五遍就是噪音。合成的声音零体积、零版权，而且每次都不一样。',
    cost: 'CPU 占用比播放文件高；你没法要求它演一段指定的旋律，它只会即兴；做不了人声。',
  },
  {
    what: '零图片素材，封面和图标都是程序化生成',
    why: '来路不同的素材永远凑不成一套视觉。而"只用圆、弧、线和四种颜色"反而能保证风格统一，还省掉了授权核对。',
    cost: '能表达的东西有限。真需要照片的地方（照片墙）还是得放真照片——所以那里现在诚实留着空位。',
  },
  {
    what: '文章用自写的 Markdown 子集，不引解析库',
    why: '只需要五种语法。引一个库要多出体积和配置面，而自写可以用 createElement 构造 DOM，全程没有 innerHTML，顺带把标题锚点和目录一起做了。',
    cost: '语法支持有限（没有脚注、没有嵌套列表、没有 HTML 直写）。真需要复杂排版时得回头改解析器。',
  },
  {
    what: '房间常驻 DOM，只切显示状态',
    why: '切走再回来不该丢状态。音乐不该被打断，滚动位置不该重置，界面不该重建。',
    cost: '内存里同时留着几个页面。所以设了上限，超过就淘汰最久没进的那个。',
  },
];

/** 故意不做的事 */
const NOT_DOING: Array<{ what: string; why: string }> = [
  {
    what: '首屏塞满东西',
    why: '打开就知道这是什么站，比打开就看到所有功能重要。',
  },
  {
    what: '用 emoji 当图标',
    why: '不同系统渲染出来的样子不一样，而且会立刻让页面显得像随手拼的。图标都是手写的 SVG。',
  },
  {
    what: '"欢迎来到我的小站"这种文案',
    why: '写不出具体信息量的话，就不如不写。',
  },
  {
    what: '弹窗、自动播放声音、订阅提醒',
    why: '声音必须由用户点开；没有任何东西会自己跳出来挡住内容。',
  },
  {
    what: '假装留言板已经能用',
    why: '现在它确实只存在你自己浏览器里，所以界面上就明说这一点。',
  },
];

export function createAboutModule() {
  return {
    render(ctx: RouteContext): void {
      const { root } = ctx;
      const nav = navById('about');

      /* 谁在看这个站 —— 用真实数字，不用形容词 */
      const facts: Array<{ k: string; v: string }> = [
        { k: '文章', v: `${posts.length} 篇，都是真的写下来的` },
        { k: '项目', v: `${projects.length} 个，每个都写了"为什么做"` },
        { k: '照片', v: `${albums.length} 个相册，${photoCount()} 个位置——目前全是空的` },
        { k: '动态', v: `${moments.length} 条` },
        { k: '句子', v: `${quotes.length} 句，收在无说教角` },
        { k: '导航', v: `${friends.length} 个站`, },
        { k: '小屋', v: `${tracks.length} 首实时合成的曲子、${links.length} 个精选外链、${tools.length} 个本地工具` },
      ];

      const factList = el('div', { class: 'fact-list' });
      for (const f of facts) {
        factList.append(
          el('div', { class: 'fact' }, el('span', { class: 'fact__k' }, f.k), el('p', { class: 'fact__v' }, f.v)),
        );
      }

      /* 技术取舍 */
      const decisionList = el('div', { class: 'fact-list' });
      for (const d of DECISIONS) {
        decisionList.append(
          el(
            'div',
            { class: 'fact' },
            el('span', { class: 'fact__k' }, '取舍'),
            el(
              'div',
              null,
              el('p', { class: 'fact__v' }, el('strong', null, d.what)),
              el('p', { class: 'fact__v' }, d.why),
              el('p', { class: 'fact__v', style: 'color:var(--ink-3)' }, `代价：${d.cost}`),
            ),
          ),
        );
      }

      /* 不做的事 */
      const notList = el('div', { class: 'fact-list' });
      for (const n of NOT_DOING) {
        notList.append(
          el(
            'div',
            { class: 'fact' },
            el('span', { class: 'fact__k' }, '不做'),
            el(
              'div',
              null,
              el('p', { class: 'fact__v' }, el('strong', null, n.what)),
              el('p', { class: 'fact__v', style: 'color:var(--ink-3)' }, n.why),
            ),
          ),
        );
      }

      /* 关于我 —— 只写确定的事实，不编经历 */
      const aboutBlock = el(
        'section',
        { class: 'about__block' },
        el('h2', null, '关于我'),
        el(
          'p',
          null,
          '这部分还没写完。写自我介绍最难的地方是要么写成简历、要么写成空话，我暂时没想好怎么写才不像这两样。',
        ),
        el(
          'p',
          null,
          '能确定的几件事：喜欢做东西，喜欢搞清楚一件事为什么这样，不喜欢把没做完的东西说成做完了。' +
            '这个站里所有"还没做"的地方都标着"还没做"。',
        ),
        el('div', { class: 'about__tags' },
          el('span', { class: 'tag' }, '待填：常用称呼'),
          el('span', { class: 'tag' }, '待填：联系邮箱'),
          el('span', { class: 'tag' }, '待填：其他平台'),
        ),
      );

      /* 这一页本身怎么维护 */
      const maintainBlock = el(
        'section',
        { class: 'about__block' },
        el('h2', null, '这站怎么加东西'),
        el('p', null, '所有内容都在 src/data/ 下，和逻辑分开。加内容不用改任何界面代码：'),
        el(
          'div',
          { class: 'fact-list' },
          ...[
            { file: 'data/posts.ts', what: '加一篇文章。正文直接写在里面，支持标题/列表/引用/代码块/表格。' },
            { file: 'data/projects.ts', what: '加一个项目。必须填 what 和 why 两栏。' },
            { file: 'data/photos.ts', what: '加一个相册或照片。填上 src 就显示真图。' },
            { file: 'data/moments.ts', what: '加一条动态，一句话也行。' },
            { file: 'data/friends.ts', what: '加一个导航条目。描述写不出具体用途的就先别放。' },
            { file: 'data/quotes.ts', what: '加一句句子，带语气和标签。' },
            { file: 'data/tracks.ts', what: '加一首曲子——只是一组参数，不是音频文件。' },
            { file: 'data/links.ts', what: '加一个指路牌外链，必须写"什么时候会想点它"。' },
          ].map((x) =>
            el(
              'div',
              { class: 'fact' },
              el('code', { class: 'fact__k' }, x.file),
              el('p', { class: 'fact__v' }, x.what),
            ),
          ),
        ),
      );

      /* 小屋入口 */
      const houseButton = el('button', { type: 'button', class: 'btn btn--primary' }, '去小屋看看');
      houseButton.addEventListener('click', () => {
        clickTick();
        routerRef.current?.go('house');
      });

      const inner = el(
        'div',
        { class: 'room__inner page' },
        el(
          'header',
          { class: 'page__head' },
          el('h1', { class: 'page__title' }, nav?.label ?? '关于'),
          el('p', { class: 'page__lede' }, nav?.lede ?? ''),
          el('span', { class: 'page__whisper' }, nav?.whisper ?? ''),
        ),
        el('div', { class: 'about' },
          aboutBlock,
          el(
            'section',
            { class: 'about__block' },
            el('h2', null, '这个站有什么'),
            el('p', null, '数字是真的，会随着内容增加变化：'),
            factList,
          ),
          el(
            'section',
            { class: 'about__block' },
            el('h2', null, '几个技术取舍'),
            el('p', null, '每条都写了代价。不写代价的取舍说明都是自夸。'),
            decisionList,
          ),
          el(
            'section',
            { class: 'about__block' },
            el('h2', null, '故意不做的'),
            el('p', null, '一个站点的性格，主要体现在它拒绝做什么。'),
            notList,
          ),
          maintainBlock,
          el(
            'section',
            { class: 'about__block' },
            el('h2', null, '小屋'),
            el('p', null,
              '小屋是一间可以进去待着的屋子，和主体板块分开——它不占导航，也不着急做完。' +
              '现在音乐厅是完整的，其他房间会慢慢长出来。'),
            houseButton,
          ),
        ),
      );

      root.append(inner);
    },
  };
}
