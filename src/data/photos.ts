/* ===========================================================
   photos.ts —— 照片墙
   ---------------------------------------------------------------
   重要：这里**没有真实照片**。
   空的相册列表比假图片诚实，也更省事——真照片到时候往 public/photos/
   一放，把 src 填上就行。

   没有 src 的相册，封面用"程序化渐变"占位：
   按 id 算出一个稳定的色相，所以同一相册每次看到的颜色是一样的。
   这比放一张灰色占位图好看，也不会让人误以为那是真照片。

   ---------------------------------------------------------------
   2026-09：占位文案换过一次
   ---------------------------------------------------------------
   原来是「待填：这张是什么」—— 那是写给自己的施工标记，
   但访客看到的就是"这个站没做完"。

   现在换成**像话的占位**：它仍然明说这里空着（不骗人），
   但语气是"留着位置等以后"，而不是"TODO"。同样四个字的空间，
   一个让人觉得没做完，一个让人觉得还在长。
   =========================================================== */

export interface Photo {
  id: string;
  /** 图片地址；没有就留空，界面上会画程序化占位 */
  src?: string;
  caption: string;
  /** 拍摄日期，可空 */
  date?: string;
}

export interface Album {
  id: string;
  name: string;
  desc: string;
  date: string;
  tags: string[];
  photos: Photo[];
}

/** 空位的统一说法。改这一处，三个相册的占位全跟着变 */
const WAITING = '这个位置还空着，等一张照片。';

export const albums: readonly Album[] = [
  {
    id: 'a-daily',
    name: '日常碎片',
    desc: '随手拍的，没什么主题。',
    date: '2026-08-01',
    tags: ['日常'],
    photos: [
      { id: 'ph-1', caption: WAITING },
      { id: 'ph-2', caption: WAITING },
      { id: 'ph-3', caption: WAITING },
    ],
  },
  {
    id: 'a-nature',
    name: '自然',
    desc: '树、云、水，和没什么人的地方。',
    date: '2026-07-12',
    tags: ['自然', '风景'],
    photos: [
      { id: 'ph-4', caption: WAITING },
      { id: 'ph-5', caption: WAITING },
    ],
  },
  {
    id: 'a-illust',
    name: '插图',
    desc: '自己用 AI 生成的图，收在一起。',
    date: '2026-06-20',
    tags: ['插图', 'AI'],
    photos: [
      { id: 'ph-6', caption: WAITING },
      { id: 'ph-7', caption: WAITING },
    ],
  },
];

/**
 * 按 id 算一个稳定的色相，用于程序化封面。
 * 用哈希而不是随机：同一相册每次刷新颜色一致，用户能形成记忆。
 */
export function albumHue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

/** 相册封面的 CSS 渐变 */
export function albumGradient(id: string): string {
  const h = albumHue(id);
  // 两个相近的色相 + 一点暖色偏移，暗色主题下也不会显得脏
  return (
    `linear-gradient(135deg, hsl(${h} 34% 62%), hsl(${(h + 32) % 360} 40% 44%))`
  );
}

export function photoCount(): number {
  return albums.reduce((n, a) => n + a.photos.length, 0);
}

export function albumTags(): Array<{ tag: string; count: number }> {
  const map = new Map<string, number>();
  for (const a of albums) for (const t of a.tags) map.set(t, (map.get(t) ?? 0) + 1);
  return [...map.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
}

export function albumById(id: string): Album | undefined {
  return albums.find((a) => a.id === id);
}
