/* ===========================================================
   moments.ts —— 动态
   ---------------------------------------------------------------
   一句话也算。不为了凑成文章才写。
   地点字段是真有用的：回头看的时候，"在哪"往往比"什么时候"更能唤回记忆。

   ---------------------------------------------------------------
   2026-09 换过一次语气
   ---------------------------------------------------------------
   原来那批是"开发日志"：把房间切换逻辑重写了、发现 CSS 动画的 fill
   会盖住 display:none —— 都是真的，但读起来像提交信息。

   现在改成**记一笔**的口气：说同样的事，但像个活人在自言自语，
   而不是在给谁写报告。技术细节留一半，感受留一半。
   =========================================================== */

export interface Moment {
  id: string;
  text: string;
  date: string;
  /** 可空。写具体一点：不是"家"，是"厨房的窗边" */
  place?: string;
  /** 心情标签，可空 */
  mood?: string;
}

export const moments: readonly Moment[] = [
  {
    id: 'm-1',
    text: '把房间切换重写了。以前切走音乐就断，现在它一直在那儿放着，回来什么都没丢。',
    date: '2026-08-26',
    place: '书桌前',
    mood: '安心',
  },
  {
    id: 'm-2',
    text: '抓到一个不报错的 bug。那种最气人——它什么都不说，只是悄悄不干活。',
    date: '2026-08-26',
    place: '书桌前',
    mood: '炸毛',
  },
  {
    id: 'm-3',
    text: '天凉下来了。晚上开窗，能听见很远的地方。',
    date: '2026-08-22',
    place: '窗边',
    mood: '安静',
  },
  {
    id: 'm-4',
    text: '给音乐厅加了"跟着时间走"：早上亮一点，深夜沉一点。写完自己开着听了一下午。',
    date: '2026-08-20',
    place: '书桌前',
    mood: '开心',
  },
  {
    id: 'm-5',
    text: '没用任何框架，把这个站一点点搭出来了。累是累，但每个像素都知道是谁放的。',
    date: '2026-08-18',
    place: '书桌前',
    mood: '上头',
  },
  {
    id: 'm-6',
    text: '换了一整套颜色。旧的收进抽屉里了，没有删——万一哪天想拿回来呢。',
    date: '2026-09-21',
    place: '书桌前',
    mood: '犯嘀咕',
  },
  {
    id: 'm-7',
    text: '发现樱花飘下来的速度太快会假。调慢之后，才有点像花瓣。',
    date: '2026-09-21',
    place: '书桌前',
    mood: '满意',
  },
];

/** 按日期倒序 */
export function momentsSorted(): Moment[] {
  return [...moments].sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** 按月份分组：2026-08 → 那一个月里的动态 */
export function momentsByMonth(): Array<{ month: string; items: Moment[] }> {
  const map = new Map<string, Moment[]>();
  for (const m of momentsSorted()) {
    const month = m.date.slice(0, 7);
    const list = map.get(month);
    if (list) list.push(m);
    else map.set(month, [m]);
  }
  return [...map.entries()].map(([month, items]) => ({ month, items }));
}

/** 动态里出现过的地点 */
export function momentPlaces(): string[] {
  return [...new Set(moments.map((m) => m.place).filter((p): p is string => Boolean(p)))];
}
