/* ===========================================================
   quotes.ts —— 句子页的库
   ---------------------------------------------------------------
   这 23 句是屋主自己给的，原样收录。

   刻意**不做归类、不标出处** —— 这是屋主的选择，不是遗漏。
   这里记一下技术上的后果，免得以后有人以为是没做完：

     · TAGS 和 TONES 现在是空数组，所以句子页的"标签筛选"那一排
       和"几种语气"的统计都不会出现。这是对的，不是坏了。
     · Quote 上的 tags / tone 改成了可选。以前是必填，
       因为那会儿这个库是按类别组织的一个引用库。
     · counterQuote 仍然是洗牌袋（随机但不重复），没有变。

   句子长短不一，有几条明显长于一行。首页那句"今日一句"用的是
   daily-words.ts，不是这个文件，所以长句不会挤到首页上去。
   =========================================================== */

import { shuffle } from '@/core/rand';

/** 不再分类，留着类型是为了不动调用方的导入 */
export type QuoteTag = string;
export type QuoteTone = string;

export interface Quote {
  id: string;
  text: string;
  /** 出处；屋主选择不标，字段留着以便以后想标 */
  source?: string;
  /**
   * 现在一律是空数组 —— 屋主选了"不归类"。
   *
   * 之所以保留成**必填的空数组**而不是删掉字段：
   * 全站有 8 处在读 q.tags（筛选、统计、分享卡片、命令面板）。
   * 改成可选就得给 8 个调用方各加一层判空，而它们做的事本来就是
   * "把标签列出来"—— 没有标签时列出零个，是天然正确的行为。
   * 空数组让这条路径不用改一行。
   */
  tags: QuoteTag[];
  tone?: QuoteTone;
  /** 我的批注，可选 */
  note?: string;
}

/** 空数组 = 界面上不出现标签筛选。见文件头说明。 */
export const TAGS: readonly QuoteTag[] = [];
export const TONES: readonly QuoteTone[] = [];

/** 下面两个别名是为了让 modules/quotes.ts 的导入读起来更清楚（QUOTES_* 一眼知道来源） */
export const QUOTES_TONES = TONES;
export const QUOTES_TAG_LIST = TAGS;

/** 句子本身。tags 不在这儿写 —— 见下面 quotes 的组装。 */
const RAW: ReadonlyArray<{ id: string; text: string }> = [
  {
    id: 'q-001',
    text: '未白镇，意为"没有沾染上任何色彩的城镇"，是一切开始的地方。',
  },
  {
    id: 'q-002',
    text: '用喧哗表达寂寞，用彩色扮演苍白。',
  },
  {
    id: 'q-003',
    text: '我们都系着无形的线，那是束缚，也是羁绊。',
  },
  {
    id: 'q-004',
    text:
      '我的脸倒映在水面上，那也许是张充满希望的笑脸……又或是在恐惧中挣扎的、' +
      '一张忧郁而沉默的脸……你的脸在水里会是什么样。',
  },
  {
    id: 'q-005',
    text: '"你好"是"再见"的开幕，我希望可以再见面。',
  },
  {
    id: 'q-006',
    text:
      '记忆到底还是一步步远离开去了，我忘却的东西委实太多了。' +
      '说不定我体内有处昏暗的记忆堆，许多珍贵记忆慢慢堆在那里，渐渐化为一滩烂泥。',
  },
  {
    id: 'q-007',
    text: '成千上万的灯塔镶嵌在遥远的天际，总有一天我也会成为其中的一员。',
  },
  {
    id: 'q-008',
    text: '疼痛，让我们显得真实。',
  },
  {
    id: 'q-009',
    text: '苍白的喧哗，多彩的落寞。',
  },
  {
    id: 'q-010',
    text: '于人声喧哗之处，看无边梦幻泡影。',
  },
  {
    id: 'q-011',
    text: '歌未竟，东方白。',
  },
  {
    id: 'q-012',
    text: '过去从未逝去，它甚至从未过去。',
  },
  {
    id: 'q-013',
    text: '天真烂漫是吾师。',
  },
  {
    id: 'q-014',
    text: '逝去的灵魂会化作星星，守护心系之人。',
  },
  {
    id: 'q-015',
    text: '……照顾好自己，可以吗？',
  },
  {
    id: 'q-016',
    text:
      '你觉得人何时会死……？被子弹射穿心脏的时候吗？不对。' +
      '得了不治症的时候吗？不对。是喝下了剧毒蘑菇汤之时吗？都不对！！' +
      '是被世人遗忘之时。',
  },
  {
    id: 'q-017',
    text: '成为孩子，成为太阳，成为自己坚定的命运，不断斗争！这就是我认为的自由！',
  },
  {
    id: 'q-018',
    text: '生活不是你活过的样子，而是你记住的样子。',
  },
  {
    id: 'q-019',
    text: '人间不会有单纯的快乐，快乐总夹杂着烦恼和忧虑，人间也没有永远。',
  },
  {
    id: 'q-020',
    text: '不要着急，最好的总会在最不经意的时候出现。',
  },
  {
    id: 'q-021',
    text: '人不是为失败而生的，一个人可以被毁灭，但不能被打败。',
  },
  {
    id: 'q-022',
    text: '世界上只有一种真正的英雄主义，那就是认清生活的真相后，依然热爱它。',
  },
  {
    id: 'q-023',
    text: '我与我周旋久，宁作我。',
  },
];

/**
 * 对外给的是组装好的：每条都补上空的 tags。
 * 这样"不归类"这件事只在这一行表达，23 条句子保持干净。
 */
export const quotes: readonly Quote[] = RAW.map((q) => ({ ...q, tags: [] as QuoteTag[] }));

export function quoteById(id: string): Quote | undefined {
  return quotes.find((q) => q.id === id);
}

export function quotesByTag(tag: QuoteTag | null): Quote[] {
  // 现在没有标签了，筛选一律返回全部
  if (!tag) return [...quotes];
  return quotes.filter((q) => q.tags?.includes(tag) ?? false);
}

export function tagCounts(): Array<{ tag: QuoteTag; count: number }> {
  return TAGS.map((tag) => ({
    tag,
    count: quotes.filter((q) => q.tags?.includes(tag) ?? false).length,
  }));
}

/* ---------------------------------------------------------------
   洗牌袋
   --------------------------------------------------------------- */

let bag: string[] = [];

function refillBag(exceptId?: string): void {
  bag = shuffle(quotes.map((q) => q.id));
  /* 刚看过的那条如果正好洗到第一位，就把它挪到队尾。
     不然按一下"换一条"又出来同一句，看着像按坏了。 */
  if (exceptId && bag.length > 1 && bag[0] === exceptId) {
    bag.push(bag.shift() as string);
  }
}

/**
 * 拿下一句。
 *
 * 用洗牌袋而不是纯随机：23 条的池子里纯随机抽，
 * 抽到第 6 条就有过半概率撞过（生日问题），
 * 体感是"怎么又是这句"——池子显得比实际小。
 * 洗牌袋同样是随机顺序，但一整轮之内不重复。
 */
export function counterQuote(current: Quote): Quote | undefined {
  if (quotes.length <= 1) return undefined;
  if (bag.length === 0) refillBag(current.id);
  const picked = bag.shift();
  return picked ? quoteById(picked) : undefined;
}
