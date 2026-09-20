/* ===========================================================
   rooms.ts —— 路由表
   ---------------------------------------------------------------
   两层结构：
   主体（posts / projects / photos / moments / guestbook / links / about）
   小屋（house 及里面的房间）
   =========================================================== */

import { navById } from '@/app/nav';
import { routerRef } from '@/app/router-ref';
import { createHomeModule } from '@/modules/home';
import { createMusicModule } from '@/modules/music';
import { createAboutModule } from '@/modules/pages/about';
import { createFriendsModule } from '@/modules/pages/friends';
import { createHouseNavModule } from '@/modules/pages/house-nav';
import { createMyRoomModule } from '@/modules/pages/my-room';
import { createGuestbookModule } from '@/modules/pages/guestbook';
import { createHouseModule } from '@/modules/pages/house';
import { createMomentsModule } from '@/modules/pages/moments';
import { createPhotosModule } from '@/modules/pages/photos';
import { createPostsModule } from '@/modules/pages/posts';
import { createProjectsModule } from '@/modules/pages/projects';
import { createQuotesModule } from '@/modules/quotes';
import { makeStubRoom } from '@/modules/stub';
import { audio, player } from '@/ui/audio-store';
import type { RouteContext, RoomDefinition, RouteId } from '@/core/router';

/** 从 nav.ts 取元信息，避免两处写重复的名字和描述 */
function meta(id: RouteId): { glyph: string; name: string; desc: string; whisper: string } {
  const n = navById(id);
  return {
    glyph: n?.glyph ?? '·',
    name: n?.label ?? id,
    desc: n?.desc ?? '',
    whisper: n?.whisper ?? '',
  };
}

/** 已经建好的房间定义；其余用占位 */
export async function createRooms(): Promise<RoomDefinition[]> {
  const p = await player();
  const engine = await audio();

  /** 关闭当前页面前先跳到别处，避免"占位页里点不动" */
  const room = (
    id: RouteId,
    view: (ctx: RouteContext) => void,
  ): RoomDefinition => ({ id, ...meta(id), view });

  const home = room('home', (ctx) =>
    createHomeModule({ openPalette: () => (paletteOpener ?? (() => undefined))() }).render(ctx),
  );

  const posts = room('posts', (ctx) => createPostsModule().render(ctx));
  const projects = room('projects', (ctx) => createProjectsModule().render(ctx));
  const photos = room('photos', (ctx) => createPhotosModule().render(ctx));
  const quotes = room('quotes', (ctx) => createQuotesModule().render(ctx));
  const moments = room('moments', (ctx) => createMomentsModule().render(ctx));
  const guestbook = room('guestbook', (ctx) => createGuestbookModule().render(ctx));
  const links = room('links', (ctx) => createFriendsModule().render(ctx));
  const about = room('about', (ctx) => createAboutModule().render(ctx));

  const house = room('house', (ctx) => createHouseModule().render(ctx));
  const houseMusic = room('house-music', (ctx) => createMusicModule(p, engine).render(ctx));

  const houseToys = makeStubRoom(
    { id: 'house-toys', ...meta('house-toys') },
    {
      kicker: 'TOYS',
      title: '把玩间',
      lede: '四个随手可玩的小东西。没有进度压力，也没有分数（除非好玩）。',
      plans: [
        '涟漪 —— 点击水面产生有物理衰减的波，多个波相遇会叠加，配流水声',
        '墨迹 —— 一笔下去墨在纸上扩散（噪声扰动 + 不规则边缘），有飞白，可一键洗净',
        '风铃 —— 质点-弹簧做的弹性绳，可拖拽摆锤，带风力与重力滑块，铃舌碰到真的会响',
        '文字粒子 —— 输入任意一句话，字被打散成粒子，鼠标可以吹散，松手缓慢重聚',
      ],
      why: '这是"交互感"最直接的来源：用户第一次点下去，就知道这个网站是有反应的。',
    },
  );

  const houseGames = makeStubRoom(
    { id: 'house-games', ...meta('house-games') },
    {
      kicker: 'ARCADE',
      title: '游戏厅',
      lede: '自己写的游戏。不用游戏引擎，不引框架，Esc 随时出来。',
      plans: [
        '《尘世》—— 生命游戏变体：不是方格而是浮点浓度，死掉的细胞留下淡红沉积层',
        '《群》—— 鸟群：分离/对齐/聚合三规则，鼠标是鹰，靠近会驱散鸟群',
        '《一息》—— 跟着一朵花呼吸，连对了显示「入定 N 息」，不是竞技游戏',
        '《沙》—— 像素沙盒：沙、水、石、火、植物、酸六种元素的元胞规则',
        '每个游戏把最高记录存在本地；移动端触摸可玩，命中区不小于 44px',
      ],
      why: '外链别人的游戏，那一页等于没有。自己的哪怕小，也是真的。',
    },
  );

  /* 指路牌：从占位页变成真的了。
     原来那个 makeStubRoom 里写的 plans 就是这个模块的规格 ——
     分类、模糊搜索、键盘流、点击热度，现在都实现了。
     （「可以自己加站、删站、导出 JSON」那一条没做：
       加站要改 data/links.ts 重新部署，做成了本地存储反而更麻烦。） */
  const houseNavRoom = room('house-nav', (ctx) => createHouseNavModule().render(ctx));

  const houseToolbox = makeStubRoom(
    { id: 'house-toolbox', ...meta('house-toolbox') },
    {
      kicker: 'TOOLBOX',
      title: '工具箱',
      lede: '纯前端小工具。没有后端，没有上传，你的数据不离开这台机器。',
      plans: [
        'JSON 格式化与压缩 —— 接口返回一大坨压缩 JSON 时用',
        'Base64 编解码 —— 要把一小段文字塞进 URL 或配置里时用',
        'URL 编解码 —— 链接里的中文变成 %E4%B8%AD 时，看回原文',
        '时间戳转换 —— 日志里只有 1724659200，想知道那是几号几点',
        '颜色转换 —— 设计稿给 #c0392b，代码里要 rgb() 或 hsl()',
        '文本统计 / 正则测试 / 随机密码 / 文本哈希',
      ],
      why: '每个工具都配一句"什么时候用得上"。写不出这句话的工具，就不该待在这个列表里。',
    },
  );

  /* 我的屋：从占位页变成能进的房间了。
     用的是别人的场景（MIT），整份放在 public/cabin/，这里 iframe 嵌进来。

     注意这里和原占位页写的方案不一样。占位页原本写的是
     "用 Canvas 2D 做等轴测投影，不引入 3D 库" —— 那个方案是刻意
     避开 3D 的（走廊那次教训）。现在走的路是：**3D 留着，但隔离在
     iframe 里**，那份 589 KB 的 three.js 只在进这间屋时才下载，
     不会碰到其他任何页面。想彻底回到原方案的话，删掉这个房间的
     view 换回下面注释里那份 makeStubRoom 就行。 */
  const houseRoom = room('house-room', (ctx) => createMyRoomModule().render(ctx));

  const list: RoomDefinition[] = [
    home,
    posts,
    projects,
    photos,
    quotes,
    moments,
    guestbook,
    links,
    about,
    house,
    houseMusic,
    houseToys,
    houseGames,
    houseNavRoom,
    houseToolbox,
    houseRoom,
  ];

  roomsSnapshot = list;
  // 让首页/其它页面能跳到指定板块
  void routerRef;
  return list;
}

let roomsSnapshot: readonly RoomDefinition[] = [];

/** 命令面板的打开函数由 main 注入，避免循环引用 */
export let paletteOpener: (() => void) | null = null;

export function setPaletteOpener(fn: () => void): void {
  paletteOpener = fn;
}

export function allRooms(): readonly RoomDefinition[] {
  return roomsSnapshot;
}
