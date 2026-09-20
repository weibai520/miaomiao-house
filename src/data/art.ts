/* ===========================================================
   art.ts —— 首页的"画"（收藏的图片）
   ---------------------------------------------------------------
   屋主想把自己喜欢的画放在站上。这里做成**一处可开关的展示**，
   不是把图片散落进各个页面——理由有两个：

     1. 想撤的时候只改这一个文件（ART_ENABLED = false 就全没了），
        不用去各处找引用。
     2. 图片有出处问题。集中在一处、并且每张下面带一句出处，
        是"我喜欢它"和"我声称它是我的"之间的那条线。
        不想要那行字就把 credit 去掉。

   图片放在 public/art/ 下，这里只写相对路径。
   =========================================================== */

import { asset } from '@/core/asset';

export interface ArtPiece {
  /** 图片路径（相对站点根目录） */
  src: string;
  /** 图中是什么，用作无障碍描述（必填，给读屏和加载失败时用） */
  alt: string;
  /** 一句话说明（可空） */
  caption?: string;
  /** 出处/作者（可空）。留空就不显示那一行 */
  credit?: string;
}

/** 总开关：改成 false 就整块消失，不用动别的地方 */
export const ART_ENABLED = true;

/** 图片下方的出处说明。每张都单独写也可以（见下面 piece.credit） */
const DEFAULT_CREDIT = '网络收藏 · 非本人作品';

export const artPieces: readonly ArtPiece[] = [
  {
    src: asset('/art/luffy-laugh.png'),
    alt: '一个戴草帽的男孩闭着眼大笑，脸上有伤',
    caption: '喜欢这种笑。',
    credit: DEFAULT_CREDIT,
  },
  {
    src: asset('/art/pixel-sunset.jpg'),
    alt: '方块风格的游戏画面：一个人坐在夕阳下的草原上',
    caption: '黄昏、草原、一个人坐着。这个画面我看了很久。',
    // 游戏截图，个人使用没有出处问题，所以不写出处
    credit: '',
  },
  {
    src: asset('/art/straw-hat-laugh.png'),
    alt: '戴草帽的男孩张开嘴大笑的插画',
    caption: '同一张脸，另一个版本。',
    credit: DEFAULT_CREDIT,
  },
  {
    src: asset('/art/crew-color.jpg'),
    alt: '一群伙伴挤在一起比着胜利手势的彩色插画',
    caption: '走到哪，哪里就开席。',
    credit: DEFAULT_CREDIT,
  },
  {
    src: asset('/art/crew-sun.jpg'),
    alt: '从下往上仰视的一群伙伴，背后是太阳',
    caption: '仰头看的时候，光是从上面来的。',
    credit: DEFAULT_CREDIT,
  },
  {
    src: asset('/art/crew-poster.jpg'),
    alt: '一群伙伴的合照海报，中间站着戴草帽的男孩',
    caption: '人齐的时候是这样。',
    credit: DEFAULT_CREDIT,
  },
  {
    src: asset('/art/duel-scene.jpg'),
    alt: '两格漫画：一个人扛着伤站着，对面是一个背影',
    caption: '扛着伤还要往前走的那种劲。',
    credit: DEFAULT_CREDIT,
  },
];
