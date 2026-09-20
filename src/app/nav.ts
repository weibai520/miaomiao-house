/* ===========================================================
   nav.ts —— 导航配置
   ---------------------------------------------------------------
   全站导航的唯一事实来源：顶部导航、底部站点地图、
   印章环形菜单、命令面板、首页目录，全部从这里读。

   两层结构：
   - 主体（main）：一个正常个人站该有的板块，全部平铺在顶部导航
   - 小屋（house）：以后慢慢长出来的可互动房间，不占顶部导航
   =========================================================== */

import type { RouteId } from '@/core/router';

export interface NavEntry {
  id: RouteId;
  /** 导航上显示的名字。用现实主义的词，别让人猜 */
  label: string;
  /** 一句话说明，用于首页目录与命令面板 */
  desc: string;
  /** 印章菜单里的单字 */
  glyph: string;
  /** 标题下面那句带个人味道的小字 */
  whisper: string;
  /** 正文里的一句话导语 */
  lede: string;
  group: 'main' | 'house';
}

export const NAV: readonly NavEntry[] = [
  /* ---------------- 主体：一个正常个人站该有的 ---------------- */
  {
    id: 'home',
    label: '首页',
    desc: '从这进',
    glyph: '门',
    whisper: '门开着，灯也亮着。进来坐呀。',
    lede: '',
    group: 'main',
  },
  {
    id: 'posts',
    label: '文章',
    desc: '写下来的东西，长短不一',
    glyph: '文',
    whisper: '想到哪写到哪，写完就发。你随便翻。',
    lede: '这里放真正写下来的东西：踩过的坑、想明白的事、没想明白的也放。',
    group: 'main',
  },
  {
    id: 'projects',
    label: '项目',
    desc: '在做的和做过的',
    glyph: '作',
    whisper: '有的好好跑着，有的只跑通过一次——但我都留着。',
    lede: '做过的和正在做的。每个都写清"为什么做"，而不是只放一张截图。',
    group: 'main',
  },
  {
    id: 'photos',
    label: '照片墙',
    desc: '按相册收着',
    glyph: '影',
    whisper: '拍的时候没想那么多，翻的时候全想起来了。',
    lede: '不是作品集，就是一些当时的画面。',
    group: 'main',
  },
  {
    id: 'quotes',
    label: '句子',
    desc: '收着的话，可以不同意',
    glyph: '句',
    whisper: '不同意也没关系呀，但别急着下结论。',
    lede: '一个放句子的地方。它不负责教育你，只负责让你停一下。不同意就点「我不同意」，它会换一条接着聊。',
    group: 'main',
  },
  {
    id: 'moments',
    label: '动态',
    desc: '一句话的近况',
    glyph: '动',
    whisper: '想到什么就记一句，攒不成大文章也没关系。',
    lede: '碎的东西。一句话也算，不为了凑成文章才写。',
    group: 'main',
  },
  {
    id: 'guestbook',
    label: '留言板',
    desc: '来的人说两句',
    glyph: '言',
    whisper: '想说什么就说什么吧，不用客气的。',
    lede: '欢迎留句话。现在还没接后端，你的留言先只存在你自己的浏览器里。',
    group: 'main',
  },
  {
    id: 'links',
    label: '导航',
    desc: '我常去的地方',
    glyph: '航',
    whisper: '都是我常去的、真心觉得值得去的地方。',
    lede: '收录我常去、且觉得值得去的地方。每个都写清了为什么收它。',
    group: 'main',
  },
  {
    id: 'about',
    label: '关于',
    desc: '我是谁，这站怎么做的',
    glyph: '我',
    whisper: '包括技术选型，还有为什么这么选——讲给你听。',
    lede: '关于我，关于这个站。技术上的取舍也写在这——包括哪些是我故意不做的。',
    group: 'main',
  },

  /* ---------------- 小屋：以后慢慢长 ---------------- */
  {
    id: 'house',
    label: '小屋',
    desc: '可互动的那些东西的入口',
    glyph: '屋',
    whisper: '这里的东西不着急，慢慢做就好。',
    lede: '小屋是一间可以进去待着的屋子。它还在长，现在能进的房间都列在下面。',
    group: 'house',
  },
  {
    id: 'house-music',
    label: '音乐厅',
    desc: '会自己作曲，没有两遍一样',
    glyph: '音',
    whisper: '声音是现场算出来的哦，不是提前录好的。',
    lede: '一间会自己作曲的屋子。按下播放，它就开始现场演一段。',
    group: 'house',
  },
  {
    id: 'house-toys',
    label: '把玩间',
    desc: '没有进度、没有关卡的小交互',
    glyph: '玩',
    whisper: '不记分、不通关，玩两下就走也可以。',
    lede: '随手可玩的小东西。没有进度压力，也没有分数。',
    group: 'house',
  },
  {
    id: 'house-games',
    label: '游戏厅',
    desc: '自己写的游戏',
    glyph: '游',
    whisper: '五分钟就能上手，五十分钟也舍不得放下。',
    lede: '自己写的游戏。不用游戏引擎，Esc 随时出来。',
    group: 'house',
  },
  {
    id: 'house-nav',
    label: '指路牌',
    desc: '精选外链，按你的习惯排序',
    glyph: '路',
    whisper: '精选三十个，比收藏三百个管用得多。',
    lede: '一个真正会用的导航页。重点是每个站都写清了"什么时候会想点它"。',
    group: 'house',
  },
  {
    id: 'house-toolbox',
    label: '工具箱',
    desc: '本地小工具，数据不出本机',
    glyph: '器',
    whisper: '计算都在你自己的浏览器里跑，数据不离开你。',
    lede: '纯前端小工具。没有后端，没有上传，你的数据不离开这台机器。',
    group: 'house',
  },
  {
    id: 'house-room',
    label: '我的屋',
    desc: '一间可以走进去的房间',
    glyph: '我',
    whisper: '台灯、唱片机、猫，都会动的。',
    lede: '这间屋子是拿来住的，不是拿来看的。',
    group: 'house',
  },
];

/** 顶部导航显示的条目（只有主体） */
export const mainNav: readonly NavEntry[] = NAV.filter((n) => n.group === 'main');

/** 小屋里的房间 */
export const houseNav: readonly NavEntry[] = NAV.filter((n) => n.group === 'house');

export function navById(id: RouteId): NavEntry | undefined {
  return NAV.find((n) => n.id === id);
}

export function navLabel(id: RouteId): string {
  return navById(id)?.label ?? id;
}
